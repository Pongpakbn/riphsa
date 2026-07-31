import { describe, it, expect } from 'vitest'
import { schedule, isDue, maturity, toSrsSnapshot, snapshotToFields, DAY, MIN } from '@/lib/srs'
import type { SrsSnapshot } from '@/lib/srs'

const NOW = 1_700_000_000_000
const snap = (over: Partial<SrsSnapshot> = {}): SrsSnapshot => ({
  due: 0, interval: 0, ease: 2.5, reps: 0, lapses: 0, state: 2, ...over,
})

describe('schedule — การ์ดใหม่ (prev = null)', () => {
  it('again → อยู่ใน learning, due ในอีก 1 นาที', () => {
    const s = schedule(null, 'again', NOW)
    expect(s.state).toBe(1)
    expect(s.due).toBe(NOW + MIN)
    expect(s.reps).toBe(0)
  })

  it('good → จบเป็น review, interval 1 วัน', () => {
    const s = schedule(null, 'good', NOW)
    expect(s.state).toBe(2)
    expect(s.interval).toBe(1)
    expect(s.due).toBe(NOW + DAY)
    expect(s.reps).toBe(1)
  })

  it('easy → จบเป็น review, interval 4 วัน', () => {
    const s = schedule(null, 'easy', NOW)
    expect(s.state).toBe(2)
    expect(s.interval).toBe(4)
    expect(s.due).toBe(NOW + 4 * DAY)
  })
})

describe('schedule — review state: การปรับ ease', () => {
  const base = snap({ interval: 10, ease: 2.5, reps: 3 })

  it('hard ลด ease 0.14 → 2.36', () => {
    expect(schedule(base, 'hard', NOW).ease).toBe(2.36)
  })
  it('good คง ease ที่ 2.5', () => {
    expect(schedule(base, 'good', NOW).ease).toBe(2.5)
  })
  it('easy เพิ่ม ease 0.10 → 2.6', () => {
    expect(schedule(base, 'easy', NOW).ease).toBe(2.6)
  })
  it('good เพิ่ม reps', () => {
    expect(schedule(base, 'good', NOW).reps).toBe(4)
  })
})

describe('schedule — ease floor 1.3', () => {
  it('ไม่ต่ำกว่า 1.3 หลัง lapse', () => {
    const s = schedule(snap({ interval: 10, ease: 1.35, reps: 1 }), 'again', NOW)
    expect(s.ease).toBe(1.3) // 1.35 - 0.20 = 1.15 → clamp 1.3
  })
})

describe('schedule — lapse (review → again)', () => {
  it('again ใน review → state 3, lapses+1, reps=0', () => {
    const s = schedule(snap({ interval: 10, reps: 3, lapses: 1 }), 'again', NOW)
    expect(s.state).toBe(3)
    expect(s.lapses).toBe(2)
    expect(s.reps).toBe(0)
  })

  it('relearning (state 3) จบด้วย good → กลับ review, interval หดลง', () => {
    const s = schedule(snap({ interval: 10, reps: 0, lapses: 1, state: 3 }), 'good', NOW)
    expect(s.state).toBe(2)
    expect(s.interval).toBe(3) // max(1, round(10 × 0.3))
  })
})

describe('schedule — interval โต monotonic เมื่อ good ต่อเนื่อง', () => {
  it('good ซ้ำใน review ขยาย interval ทีละขั้น', () => {
    let s = schedule(null, 'good', NOW) // interval 1
    expect(s.interval).toBe(1)
    s = schedule(s, 'good', NOW) // 1 × ease 2.5 = 2.5
    expect(s.interval).toBe(2.5)
    const prev = s.interval
    s = schedule(s, 'good', NOW)
    expect(s.interval).toBeGreaterThan(prev)
  })
})

describe('isDue', () => {
  it('null → false', () => {
    expect(isDue(null, NOW)).toBe(false)
  })
  it('state null (new) → false', () => {
    expect(isDue(snap({ state: null }), NOW)).toBe(false)
  })
  it('due ผ่านแล้ว → true', () => {
    expect(isDue(snap({ due: NOW - 1000 }), NOW)).toBe(true)
  })
  it('due ยังไม่ถึง → false', () => {
    expect(isDue(snap({ due: NOW + 1000 }), NOW)).toBe(false)
  })
})

describe('maturity', () => {
  it('null/new → new', () => {
    expect(maturity(null)).toBe('new')
    expect(maturity(snap({ state: null }))).toBe('new')
  })
  it('state 1 → learning', () => {
    expect(maturity(snap({ interval: 1, state: 1 }))).toBe('learning')
  })
  it('state 2 interval < 21 → learning', () => {
    expect(maturity(snap({ interval: 5, state: 2 }))).toBe('learning')
  })
  it('state 2 interval >= 21 → mature', () => {
    expect(maturity(snap({ interval: 21, state: 2 }))).toBe('mature')
  })
})

describe('toSrsSnapshot / snapshotToFields round-trip', () => {
  it('แปลงกลับได้ครบ (field ↔ snapshot)', () => {
    const original = snap({ due: NOW + DAY, interval: 2.5, ease: 2.5, reps: 1, lapses: 0, state: 2 })
    expect(toSrsSnapshot(snapshotToFields(original))).toEqual(original)
  })

  it('field ว่าง → snapshot state null + due null (new)', () => {
    const s = toSrsSnapshot({})
    expect(s.state).toBe(null)
    expect(s.due).toBe(null)
  })
})
