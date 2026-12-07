import { describe, expect, it } from 'vitest'
import { estimatedMinutes, recordAttempt, statsForDay } from './speaking-stats'

describe('statsForDay', () => {
  it('ไม่มีข้อมูล ข้อมูลเสีย หรือข้อมูลของวันอื่น เริ่มที่ศูนย์', () => {
    for (const stored of [null, 'x', { date: '2026-12-06', attempts: 5, passed: ['a'] }]) {
      expect(statsForDay(stored, '2026-12-07')).toEqual({ date: '2026-12-07', attempts: 0, passed: [] })
    }
  })
})

describe('recordAttempt', () => {
  it('นับครั้งทุกครั้ง นับผ่านเมื่อคะแนน 80 ขึ้นไป และไม่นับประโยคเดิมซ้ำ', () => {
    let s = recordAttempt(null, 'd1', { target: 'Hello', score: 79 })
    s = recordAttempt(s, 'd1', { target: 'Hello', score: 80 })
    s = recordAttempt(s, 'd1', { target: ' hello ', score: 100 })
    s = recordAttempt(s, 'd1')
    expect(s.attempts).toBe(4)
    expect(s.passed).toEqual(['hello'])
  })

  it('ข้ามวันแล้วเริ่มนับใหม่', () => {
    const s = recordAttempt({ date: 'd1', attempts: 9, passed: ['a'] }, 'd2')
    expect(s).toEqual({ date: 'd2', attempts: 1, passed: [] })
  })
})

describe('estimatedMinutes', () => {
  it('ยังไม่พูดเป็น 0 พูดแล้วอย่างน้อย 1 นาที', () => {
    expect(estimatedMinutes(0)).toBe(0)
    expect(estimatedMinutes(1)).toBe(1)
    expect(estimatedMinutes(12)).toBe(4)
  })
})
