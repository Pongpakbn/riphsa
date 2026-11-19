import { describe, it, expect } from 'vitest'
import {
  KNOWN_INTERVAL_DAYS,
  dayPartBangkok,
  estimateMinutes,
  memoryCounts,
  memoryStatus,
  phraseOfDay,
  situations,
  todayQueueCount,
} from '@/lib/today'
import type { Sentence, SrsState, Vocab } from '@/lib/types'

const T = new Date('2026-11-13T10:00:00.000Z')
const srs = (intervalDays: number, dueAt: string): SrsState => ({ intervalDays, ease: 2.5, dueAt, lapses: 0, lastReviewedAt: '2026-11-01T00:00:00.000Z' })
const sen = (id: string, category: string, s?: SrsState): Sentence =>
  ({ id, sentence: `s${id}`, thai: `t${id}`, category, note: '', tags: [], srs: s }) as Sentence
const voc = (id: string, s?: SrsState): Vocab => ({ id, word: `w${id}`, thai: '', pos: '', example: '', tags: [], srs: s }) as Vocab

const past = '2026-11-12T00:00:00.000Z'
const future = '2026-12-30T00:00:00.000Z'

describe('memoryStatus / memoryCounts', () => {
  it('ไม่มี srs = ใหม่ · interval < 21 = กำลังจำ · ≥ 21 = จำได้แล้ว', () => {
    expect(memoryStatus({})).toBe('new')
    expect(memoryStatus({ srs: srs(KNOWN_INTERVAL_DAYS - 1, future) })).toBe('learning')
    expect(memoryStatus({ srs: srs(KNOWN_INTERVAL_DAYS, future) })).toBe('known')
  })

  it('นับรวมประโยคและคำศัพท์', () => {
    const data = { sentences: [sen('1', 'a'), sen('2', 'a', srs(3, future))], vocab: [voc('1', srs(30, future))] }
    expect(memoryCounts(data)).toEqual({ new: 1, learning: 1, known: 1 })
  })
})

describe('todayQueueCount / estimateMinutes', () => {
  it('ถึงกำหนด + การ์ดใหม่ไม่เกิน cap', () => {
    const data = { sentences: [sen('1', 'a', srs(3, past)), sen('2', 'a'), sen('3', 'a')], vocab: [voc('1'), voc('2', srs(3, future))] }
    expect(todayQueueCount(data, 2, T)).toBe(3) // due 1 + ใหม่ 2 (จาก 3)
    expect(todayQueueCount(data, 0, T)).toBe(1)
  })

  it('ประมาณนาที: 0 ใบ = 0 · น้อยมาก = อย่างน้อย 1 นาที', () => {
    expect(estimateMinutes(0)).toBe(0)
    expect(estimateMinutes(1)).toBe(1)
    expect(estimateMinutes(18)).toBe(6)
  })
})

describe('situations', () => {
  it('จัดกลุ่มตาม category เรียงมาก→น้อย นับที่จำได้แล้ว ข้ามประโยคไม่มีหมวด', () => {
    const list = [sen('1', 'restaurant', srs(30, future)), sen('2', 'restaurant'), sen('3', 'hotel'), sen('4', '')]
    expect(situations(list)).toEqual([
      { id: 'restaurant', count: 2, known: 1 },
      { id: 'hotel', count: 1, known: 0 },
    ])
  })
})

describe('phraseOfDay', () => {
  const list = [sen('b', 'x'), sen('a', 'x'), sen('c', 'x', srs(40, future))]

  it('วันเดียวกันได้ประโยคเดิมเสมอ ไม่ขึ้นกับลำดับ input', () => {
    expect(phraseOfDay(list, '2026-11-13')).toEqual(phraseOfDay([...list].reverse(), '2026-11-13'))
  })

  it('เลือกจากที่ยังไม่จำได้ก่อน / คลังว่าง = undefined', () => {
    for (const d of ['2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16']) expect(phraseOfDay(list, d)?.id).not.toBe('c')
    expect(phraseOfDay([], '2026-11-13')).toBeUndefined()
    expect(phraseOfDay([sen('c', 'x', srs(40, future))], '2026-11-13')?.id).toBe('c')
  })
})

describe('dayPartBangkok', () => {
  it('ตามเวลาไทย UTC+7', () => {
    expect(dayPartBangkok(new Date('2026-11-13T01:00:00Z'))).toBe('morning') // 08:00
    expect(dayPartBangkok(new Date('2026-11-13T07:00:00Z'))).toBe('afternoon') // 14:00
    expect(dayPartBangkok(new Date('2026-11-13T13:00:00Z'))).toBe('evening') // 20:00
  })
})

describe('คำยาก (leech)', () => {
  it('ลืมตั้งแต่ LEECH_LAPSES ครั้ง = คำยาก · นับรวมประโยคกับคำศัพท์', async () => {
    const { LEECH_LAPSES, isLeech, leechCount } = await import('@/lib/today')
    const hard = { ...srs(1, future), lapses: LEECH_LAPSES }
    expect(isLeech({})).toBe(false)
    expect(isLeech({ srs: { ...hard, lapses: LEECH_LAPSES - 1 } })).toBe(false)
    expect(isLeech({ srs: hard })).toBe(true)
    expect(leechCount({ sentences: [sen('1', 'a', hard), sen('2', 'a')], vocab: [voc('1', hard)] })).toBe(2)
  })
})
