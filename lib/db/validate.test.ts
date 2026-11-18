import { describe, it, expect } from 'vitest'
import {
  LIMIT,
  SRS_LIMIT,
  cleanStr,
  assertKey,
  cleanTags,
  cleanReviewGrades,
  REVIEWED_AT_MAX_AGE_MS,
  resolveReviewedAt,
  safeToDate,
  sanitizeSrs,
  sanitizeSentence,
  sanitizeVocab,
} from '@/lib/db/validate'
import type { Sentence, SrsState, Vocab } from '@/lib/types'

const baseSentence: Sentence = {
  id: '1',
  sentence: 'Hello',
  thai: 'สวัสดี',
  note: '',
  category: 'daily',
}

const baseVocab: Vocab = {
  id: '1',
  word: 'Hi',
  pos: 'intj.',
  thai: 'สวัสดี',
  example: 'Hi there',
}

describe('assertKey', () => {
  it('รับ key ที่เป็น alnum/dash/underscore', () => {
    expect(() => assertKey('lang', 'en')).not.toThrow()
    expect(() => assertKey('id', 'a-b_C1')).not.toThrow()
  })

  it('ปฏิเสธค่าว่างและอักขระพิเศษ', () => {
    expect(() => assertKey('lang', '')).toThrow()
    expect(() => assertKey('id', 'a b')).toThrow() // เว้นวรรค
    expect(() => assertKey('id', 'a/b')).toThrow() // path traversal
    expect(() => assertKey('id', '../x')).toThrow()
    expect(() => assertKey('id', 'a.b')).toThrow()
  })
})

describe('cleanStr', () => {
  it('null/undefined → สตริงว่าง', () => {
    expect(cleanStr(null, 10)).toBe('')
    expect(cleanStr(undefined, 10)).toBe('')
  })

  it('coerce ค่าไม่ใช่ string ด้วย String()', () => {
    expect(cleanStr(123, 10)).toBe('123')
  })

  it('clamp ความยาวตาม max', () => {
    expect(cleanStr('abcdef', 3)).toBe('abc')
  })
})

describe('cleanTags', () => {
  it('ไม่ใช่ array → []', () => {
    expect(cleanTags(undefined)).toEqual([])
    expect(cleanTags('not-array')).toEqual([])
    expect(cleanTags(null)).toEqual([])
  })

  it('trim + ตัดตัวว่าง', () => {
    expect(cleanTags([' a ', '', 'b', '   '])).toEqual(['a', 'b'])
  })

  it('จำกัดจำนวนตาม maxTags', () => {
    const many = Array.from({ length: LIMIT.maxTags + 10 }, (_, i) => `t${i}`)
    expect(cleanTags(many)).toHaveLength(LIMIT.maxTags)
  })
})

describe('safeToDate', () => {
  it('ว่าง → เวลาปัจจุบัน', () => {
    const before = Date.now()
    const d = safeToDate(undefined).getTime()
    expect(d).toBeGreaterThanOrEqual(before - 1000)
    expect(d).toBeLessThanOrEqual(Date.now() + 1000)
  })

  it('ISO ที่พัง → เวลาปัจจุบัน', () => {
    const d = safeToDate('not-a-date')
    expect(Number.isNaN(d.getTime())).toBe(false)
  })

  it('ISO ที่ถูกต้อง → คงค่าเดิม', () => {
    expect(safeToDate('2024-06-01T00:00:00.000Z').toISOString()).toBe('2024-06-01T00:00:00.000Z')
  })
})

describe('sanitizeSentence', () => {
  it('category ว่าง → default "daily"', () => {
    const out = sanitizeSentence({ ...baseSentence, category: '' })
    expect(out.category).toBe('daily')
  })

  it('coerce favorite/toReview เป็น boolean', () => {
    const out = sanitizeSentence({ ...baseSentence, favorite: 1 as unknown as boolean, toReview: undefined })
    expect(out.favorite).toBe(true)
    expect(out.toReview).toBe(false)
  })

  it('id รูปแบบไม่ถูกต้อง → throw', () => {
    expect(() => sanitizeSentence({ ...baseSentence, id: 'a b' })).toThrow()
    expect(() => sanitizeSentence({ ...baseSentence, id: '' })).toThrow()
  })

  it('clamp field ที่ยาวเกิน limit', () => {
    const long = 'x'.repeat(LIMIT.sentence + 10)
    expect(sanitizeSentence({ ...baseSentence, sentence: long }).sentence).toHaveLength(LIMIT.sentence)
  })

  it('คำแปลไทยว่าง/เว้นวรรคล้วน → throw (คำแปลคือสิ่งที่ผู้ใช้ตามหา)', () => {
    expect(() => sanitizeSentence({ ...baseSentence, thai: '' })).toThrow()
    expect(() => sanitizeSentence({ ...baseSentence, thai: '   ' })).toThrow()
  })
})

describe('sanitizeVocab', () => {
  it('coerce boolean + tags สะอาด', () => {
    const out = sanitizeVocab({ ...baseVocab, tags: [' a ', ''], favorite: 0 as unknown as boolean })
    expect(out.tags).toEqual(['a'])
    expect(out.favorite).toBe(false)
  })

  it('exampleThai ถูก clamp ตาม limit และหายไปได้ (optional)', () => {
    expect(sanitizeVocab({ ...baseVocab }).exampleThai).toBe('')
    const long = 'ท'.repeat(LIMIT.exampleThai + 10)
    expect(sanitizeVocab({ ...baseVocab, exampleThai: long }).exampleThai).toHaveLength(LIMIT.exampleThai)
  })

  it('id รูปแบบไม่ถูกต้อง → throw', () => {
    expect(() => sanitizeVocab({ ...baseVocab, id: '../x' })).toThrow()
  })

  it('คำแปลไทยว่าง → throw', () => {
    expect(() => sanitizeVocab({ ...baseVocab, thai: '  ' })).toThrow()
  })
})

// SrsState ที่สมบูรณ์ ใช้เป็นตัวตั้งต้นของกลุ่ม sanitizeSrs
const goodSrs: SrsState = {
  intervalDays: 7,
  ease: 2.5,
  dueAt: '2026-09-01T00:00:00.000Z',
  lapses: 2,
  lastReviewedAt: '2026-08-25T00:00:00.000Z',
}

describe('sanitizeSrs', () => {
  it('สถานะครบและอยู่ในขอบ → คงค่าเดิม', () => {
    expect(sanitizeSrs(goodSrs)).toEqual(goodSrs)
  })

  it('ข้อมูลไม่ใช่ object / ไม่ครบชุด / วันที่พัง → undefined (ถือเป็นการ์ดใหม่)', () => {
    expect(sanitizeSrs(undefined)).toBeUndefined()
    expect(sanitizeSrs('x')).toBeUndefined()
    expect(sanitizeSrs(null)).toBeUndefined()
    expect(sanitizeSrs({ ...goodSrs, dueAt: 'not-a-date' })).toBeUndefined()
    expect(sanitizeSrs({ intervalDays: 1, ease: 2.5 })).toBeUndefined() // ขาด dueAt/lastReviewedAt
  })

  it('clamp ease เข้า [1.3, 3.0] และ interval ไม่เกิน 365 วัน', () => {
    expect(sanitizeSrs({ ...goodSrs, ease: 99 })!.ease).toBe(SRS_LIMIT.easeMax)
    expect(sanitizeSrs({ ...goodSrs, ease: 0.1 })!.ease).toBe(SRS_LIMIT.easeMin)
    expect(sanitizeSrs({ ...goodSrs, intervalDays: 9999 })!.intervalDays).toBe(SRS_LIMIT.intervalMaxDays)
    expect(sanitizeSrs({ ...goodSrs, intervalDays: -5 })!.intervalDays).toBe(0)
  })

  it('lapses ทศนิยม/ค่าเสีย → จำนวนเต็มและไม่ติดลบ', () => {
    expect(sanitizeSrs({ ...goodSrs, lapses: 2.9 })!.lapses).toBe(2)
    expect(sanitizeSrs({ ...goodSrs, lapses: 'x' as unknown as number })!.lapses).toBe(0)
    expect(sanitizeSrs({ ...goodSrs, lapses: -3 })!.lapses).toBe(0)
  })

  it('เชื่อมกับ sanitizeSentence/sanitizeVocab — ผ่านเข้าไปเป็นชุดเดียวกัน', () => {
    expect(sanitizeSentence({ ...baseSentence, srs: goodSrs }).srs).toEqual(goodSrs)
    expect(sanitizeSentence({ ...baseSentence, srs: { broken: true } as unknown as SrsState }).srs).toBeUndefined()
    expect(sanitizeVocab({ ...baseVocab, srs: goodSrs }).srs).toEqual(goodSrs)
  })
})

describe('cleanReviewGrades', () => {
  it('แถวครบรูป → ผ่านทั้งหมด', () => {
    const out = cleanReviewGrades([
      { kind: 'sentence', id: '1', rating: 1 },
      { kind: 'vocab', id: 'a-b_2', rating: 4 },
    ])
    expect(out).toHaveLength(2)
  })

  it('แถวเสีย (kind/rating/id ผิดรูป) → ตัดทิ้งเฉพาะแถวนั้น ไม่ throw ทั้งชุด', () => {
    const out = cleanReviewGrades([
      { kind: 'sentence', id: '1', rating: 3 },
      { kind: 'flashcard', id: '2', rating: 3 }, // kind ไม่รู้จัก
      { kind: 'vocab', id: '3', rating: 5 }, // rating เกิน 1–4
      { kind: 'vocab', id: '4', rating: 'x' as unknown as number }, // rating ไม่ใช่เลข
      { kind: 'vocab', id: 'a b', rating: 2 }, // id ผิดรูป
      { kind: 'vocab', id: '', rating: 2 }, // id ว่าง
      'nonsense',
      null,
    ])
    expect(out).toHaveLength(1)
    expect(out[0]).toEqual({ kind: 'sentence', id: '1', rating: 3 })
  })

  it('(kind, id) ซ้ำ → เอาคะแนนล่าสุด (ผู้เรียนย้อนกลับมาเกรดใหม่)', () => {
    const out = cleanReviewGrades([
      { kind: 'sentence', id: '1', rating: 1 },
      { kind: 'sentence', id: '1', rating: 4 },
    ])
    expect(out).toEqual([{ kind: 'sentence', id: '1', rating: 4 }])
  })

  it('input ไม่ใช่ array → []', () => {
    expect(cleanReviewGrades(undefined)).toEqual([])
    expect(cleanReviewGrades('x')).toEqual([])
  })
})

describe('resolveReviewedAt — เวลาทบทวนจริงจาก session ที่คิวไว้', () => {
  const now = new Date('2026-09-05T10:00:00.000Z')

  it('ไม่ส่ง/ไม่ใช่สตริง/พัง → now', () => {
    for (const raw of [undefined, null, '', 123, {}, 'not-a-date']) {
      expect(resolveReviewedAt(raw, now)).toEqual(now)
    }
  })

  it('เวลาในอดีตที่สมเหตุสมผล (เมื่อวาน) → ใช้ตามนั้น', () => {
    expect(resolveReviewedAt('2026-09-04T22:00:00.000Z', now).toISOString()).toBe('2026-09-04T22:00:00.000Z')
  })

  it('เก่าเกิน 30 วัน → now (ไม่เชื่อค่าจาก client ไกลเกิน)', () => {
    const old = new Date(now.getTime() - REVIEWED_AT_MAX_AGE_MS - 1).toISOString()
    expect(resolveReviewedAt(old, now)).toEqual(now)
  })

  it('อนาคตเล็กน้อย (นาฬิกาเครื่องเร็ว ≤ 5 นาที) → ตัดเหลือ now / อนาคตไกล → now', () => {
    expect(resolveReviewedAt('2026-09-05T10:03:00.000Z', now)).toEqual(now)
    expect(resolveReviewedAt('2026-09-06T10:00:00.000Z', now)).toEqual(now)
  })
})
