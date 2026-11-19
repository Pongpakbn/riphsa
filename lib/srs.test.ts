import { describe, it, expect } from 'vitest'
import { EASE_MAX, EASE_MIN, EASE_START, INTERVAL_MAX_DAYS, gradeSrs, isDue, isStaleReview, dueReviewCount, splitByDue, nextReviewInMs, intervalUnit } from '@/lib/srs'
import type { LangData, SrsState } from '@/lib/types'

// เวลาอ้างอิงคงที่ — ทุก test ใช้ T เดียวกัน ผล dueAt จึงเทียบเป็น absolute ได้
const T = new Date('2026-09-05T10:00:00.000Z')
const DAY = 86_400_000
// ทบทวนตรงเวลานัดพอดี — ไล่คะแนนต่อกันหลายรอบแบบผู้เรียนจริง (ไม่ใช่กดซ้ำในวินาทีเดียว = ทบทวนก่อนกำหนด)
const dueOf = (s: SrsState) => new Date(s.dueAt)

// สถานะตั้งต้นแบบการ์ดที่ทบทวนมาแล้ว 3 รอบ (interval 7 วัน ease 2.5)
const mid: SrsState = {
  intervalDays: 7,
  ease: 2.5,
  dueAt: '2026-09-01T00:00:00.000Z',
  lapses: 0,
  lastReviewedAt: '2026-08-25T00:00:00.000Z',
}

describe('gradeSrs — การ์ดใหม่', () => {
  it('อีกครั้ง → interval ~10 นาที ไม่นับ lapse (ยังไม่มีประวัติให้พัง)', () => {
    const s = gradeSrs(undefined, 1, T)
    expect(s.intervalDays).toBeCloseTo(10 / (24 * 60), 6)
    expect(s.lapses).toBe(0)
    expect(s.dueAt).toBe(new Date(T.getTime() + 10 * 60_000).toISOString())
  })

  it('ยาก → 1 วัน และ ease ลด 0.15', () => {
    const s = gradeSrs(undefined, 2, T)
    expect(s.intervalDays).toBe(1)
    expect(s.ease).toBeCloseTo(EASE_START - 0.15, 2)
  })

  it('ได้ → 1 วัน ease คงเดิม', () => {
    const s = gradeSrs(undefined, 3, T)
    expect(s.intervalDays).toBe(1)
    expect(s.ease).toBeCloseTo(EASE_START, 2)
  })

  it('ง่าย → 4 วัน และ ease บวก 0.15', () => {
    const s = gradeSrs(undefined, 4, T)
    expect(s.intervalDays).toBe(4)
    expect(s.ease).toBeCloseTo(EASE_START + 0.15, 2)
  })

  it('dueAt = now + interval และ lastReviewedAt = now', () => {
    const s = gradeSrs(undefined, 3, T)
    expect(s.dueAt).toBe(new Date(T.getTime() + DAY).toISOString())
    expect(s.lastReviewedAt).toBe(T.toISOString())
  })
})

describe('gradeSrs — การ์ดที่มีประวัติ', () => {
  it('อีกครั้ง → interval กลับไป ~10 นาที + lapse +1 + ease ลด 0.20', () => {
    const s = gradeSrs(mid, 1, T)
    expect(s.intervalDays).toBeCloseTo(10 / (24 * 60), 6)
    expect(s.lapses).toBe(1)
    expect(s.ease).toBeCloseTo(2.3, 2)
  })

  it('ยาก → interval × 1.2 (floor 1 วัน)', () => {
    const s = gradeSrs(mid, 2, T)
    expect(s.intervalDays).toBeCloseTo(7 * 1.2, 2)
    expect(s.ease).toBeCloseTo(2.35, 2)
  })

  it('ได้ → interval × ease เดิม (คูณด้วย ease ก่อนปรับครั้งนี้)', () => {
    const s = gradeSrs(mid, 3, T)
    expect(s.intervalDays).toBeCloseTo(7 * 2.5, 1)
    expect(s.ease).toBeCloseTo(2.5, 2)
  })

  it('ง่าย → interval × ease × 1.3 + ease บวก 0.15', () => {
    const s = gradeSrs(mid, 4, T)
    expect(s.intervalDays).toBeCloseTo(7 * 2.5 * 1.3, 1)
    expect(s.ease).toBeCloseTo(2.65, 2)
  })

  it('ตอบ "ได้" ต่อจาก "อีกครั้ง" → interval ไม่ต่ำกว่า 1 วัน (กันค้างเป็นวงจร 10 นาที)', () => {
    const afterAgain = gradeSrs(mid, 1, T)
    const recovered = gradeSrs(afterAgain, 3, dueOf(afterAgain))
    expect(recovered.intervalDays).toBeGreaterThanOrEqual(1)
  })
})

describe('gradeSrs — ทบทวนก่อนถึงกำหนด (โหมดฝึก)', () => {
  // การ์ดที่นัดไว้อีก 3 วันข้างหน้า
  const notDue: SrsState = { ...mid, dueAt: new Date(T.getTime() + 3 * DAY).toISOString() }

  it('จำได้ (ยาก/ได้/ง่าย) → interval/ease/dueAt/lapses คงเดิม อัปเดตแค่ lastReviewedAt', () => {
    for (const r of [2, 3, 4] as const) {
      const s = gradeSrs(notDue, r, T)
      expect(s).toEqual({ ...notDue, lastReviewedAt: T.toISOString() })
    }
  })

  it('ฝึกซ้ำหลายรอบในวันเดียว → interval ไม่พอง (เดิม 1 วันพองเป็น ~98 วัน)', () => {
    let s = gradeSrs(undefined, 3, T) // การ์ดใหม่ → 1 วัน
    for (let i = 1; i <= 5; i++) s = gradeSrs(s, 3, new Date(T.getTime() + i * 3_600_000))
    expect(s.intervalDays).toBe(1)
  })

  it('อีกครั้ง → นับเต็ม (ลืมจริงแม้ยังไม่ถึงกำหนด) + lapse +1', () => {
    const s = gradeSrs(notDue, 1, T)
    expect(s.intervalDays).toBeCloseTo(10 / (24 * 60), 6)
    expect(s.lapses).toBe(1)
  })
})

describe('gradeSrs — clamp', () => {
  it('ease ไม่ทะลุขอบ [1.3, 3.0] แม้กดอีกครั้งหลายรอบติด', () => {
    let s: SrsState | undefined
    for (let i = 0; i < 10; i++) s = gradeSrs(s, 1, s ? dueOf(s) : T)
    expect(s!.ease).toBe(EASE_MIN)
  })

  it('ease ไม่เกิน 3.0 แม้กดง่ายหลายรอบติด', () => {
    let s: SrsState | undefined
    for (let i = 0; i < 10; i++) s = gradeSrs(s, 4, s ? dueOf(s) : T)
    expect(s!.ease).toBe(EASE_MAX)
  })

  it('interval สูงสุด 365 วัน (การ์ดง่ายมากก็ไม่หายไปเกินปี)', () => {
    let s: SrsState | undefined
    for (let i = 0; i < 40; i++) s = gradeSrs(s, 4, s ? dueOf(s) : T)
    expect(s!.intervalDays).toBeLessThanOrEqual(INTERVAL_MAX_DAYS)
  })
})

describe('isDue / dueReviewCount', () => {
  const data: LangData = {
    sentences: [
      { id: 'due', sentence: 'a', thai: 'ก', note: '', category: 'x', srs: { ...mid } }, // dueAt แล้วผ่าน
      { id: 'future', sentence: 'b', thai: 'ข', note: '', category: 'x', srs: { ...mid, dueAt: new Date(T.getTime() + DAY).toISOString() } },
      { id: 'fresh', sentence: 'c', thai: 'ค', note: '', category: 'x' }, // การ์ดใหม่ — ไม่นับ
    ],
    vocab: [{ id: 'vdue', word: 'w', pos: 'n.', thai: 'ง', example: 'e', srs: { ...mid } }],
  }

  it('due = มีสถานะและ dueAt ผ่านมาแล้วเท่านั้น', () => {
    expect(isDue(data.sentences[0], T)).toBe(true)
    expect(isDue(data.sentences[1], T)).toBe(false)
    expect(isDue(data.sentences[2], T)).toBe(false) // การ์ดใหม่ไม่ใช่ due
  })

  it('นับเฉพาะ due ข้ามทั้งประโยคและศัพท์ (ที่นี่ 2)', () => {
    expect(dueReviewCount(data, T)).toBe(2)
  })

  it('dueAt ตรงเวลา now พอดี = due (ใช้ <=)', () => {
    expect(isDue({ srs: { ...mid, dueAt: T.toISOString() } }, T)).toBe(true)
  })
})

describe('splitByDue', () => {
  it('แยกคลังเป็น due/new ครบทั้งสองกองไม่ตกแถวไหน', () => {
    const data: LangData = {
      sentences: [
        { id: 'due', sentence: 'a', thai: 'ก', note: '', category: 'x', srs: { ...mid } },
        { id: 'new', sentence: 'b', thai: 'ข', note: '', category: 'x' },
      ],
      vocab: [
        { id: 'vdue', word: 'w', pos: 'n.', thai: 'ง', example: 'e', srs: { ...mid } },
        { id: 'vnew', word: 'x', pos: 'n.', thai: 'จ', example: 'e' },
      ],
    }
    const split = splitByDue(data, T)
    expect(split.dueSentences.map((s) => s.id)).toEqual(['due'])
    expect(split.dueVocab.map((v) => v.id)).toEqual(['vdue'])
    expect(split.newSentences.map((s) => s.id)).toEqual(['new'])
    expect(split.newVocab.map((v) => v.id)).toEqual(['vnew'])
  })
})

describe('isStaleReview — replay จากคิวออฟไลน์', () => {
  it('การ์ดใหม่ (ไม่มีสถานะ) → ไม่ stale เสมอ', () => {
    expect(isStaleReview(undefined, T)).toBe(false)
  })

  it('มีการทบทวนใหม่กว่าเวลาของ replay → stale (ห้ามเอาของเก่าทับ)', () => {
    expect(isStaleReview({ ...mid, lastReviewedAt: '2026-09-05T11:00:00.000Z' }, T)).toBe(true)
  })

  it('ส่งซ้ำ session เดิม (เวลาเท่ากันพอดี) → stale = ไม่นับซ้ำ', () => {
    const once = gradeSrs(mid, 3, T)
    expect(isStaleReview(once, T)).toBe(true)
  })

  it('replay ที่ใหม่กว่าสถานะ → ไม่ stale', () => {
    expect(isStaleReview(mid, T)).toBe(false) // mid ทบทวนล่าสุด 2026-08-25
  })
})

describe('nextReviewInMs + intervalUnit (พรีวิวบนปุ่มให้คะแนน)', () => {
  it('การ์ดใหม่: ลืม 10 นาที · ยาก/ได้ 1 วัน · ง่าย 4 วัน', () => {
    expect(intervalUnit(nextReviewInMs(undefined, 1, T))).toEqual({ value: 10, unit: 'minute' })
    expect(intervalUnit(nextReviewInMs(undefined, 2, T))).toEqual({ value: 1, unit: 'day' })
    expect(intervalUnit(nextReviewInMs(undefined, 3, T))).toEqual({ value: 1, unit: 'day' })
    expect(intervalUnit(nextReviewInMs(undefined, 4, T))).toEqual({ value: 4, unit: 'day' })
  })

  it('ทบทวนก่อนกำหนดแล้วจำได้ → บอกระยะถึงนัดเดิม ไม่ใช่ interval ใหม่', () => {
    const early: SrsState = { ...mid, dueAt: new Date(T.getTime() + 2 * DAY).toISOString() }
    expect(intervalUnit(nextReviewInMs(early, 3, T))).toEqual({ value: 2, unit: 'day' })
  })

  it('ปัดหน่วยตามสเกล', () => {
    expect(intervalUnit(30_000)).toEqual({ value: 1, unit: 'minute' })
    expect(intervalUnit(5 * 3_600_000)).toEqual({ value: 5, unit: 'hour' })
    expect(intervalUnit(23 * 3_600_000)).toEqual({ value: 1, unit: 'day' })
    expect(intervalUnit(60 * DAY)).toEqual({ value: 2, unit: 'month' })
    expect(intervalUnit(365 * DAY)).toEqual({ value: 1, unit: 'year' })
  })
})
