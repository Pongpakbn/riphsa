import { describe, it, expect } from 'vitest'
import { streak, reviewsPerDay, accuracy, maturityCounts } from '@/lib/stats'
import type { SrsFields } from '@/lib/types'

// ตอนปัจจุบันคงที่ = 2026-07-15T12:00:00Z; ago(d) = ISO เที่ยงของ d วันก่อน
const NOW = Date.UTC(2026, 6, 15, 12, 0, 0)
const ago = (d: number) => new Date(NOW - d * 86_400_000).toISOString()

describe('streak', () => {
  it('นับวันติดต่อกันย้อนจากวันนี้', () => {
    const logs = [{ ts: ago(0), grade: 'good' }, { ts: ago(1), grade: 'good' }, { ts: ago(2), grade: 'again' }]
    expect(streak(logs, NOW)).toBe(3)
  })

  it('ขาดวันคั่น → ตัดที่ช่องว่าง', () => {
    const logs = [{ ts: ago(0), grade: 'good' }, { ts: ago(2), grade: 'good' }] // ขาดเมื่อวา
    expect(streak(logs, NOW)).toBe(1)
  })

  it('วันนี้ยังไม่ได้ทำ แต่เมื่อวา+มะรืนมี → grace ยังนับ', () => {
    const logs = [{ ts: ago(1), grade: 'good' }, { ts: ago(2), grade: 'good' }]
    expect(streak(logs, NOW)).toBe(2)
  })

  it('ไม่มีเลย → 0', () => {
    expect(streak([], NOW)).toBe(0)
  })
})

describe('reviewsPerDay', () => {
  it('บักเก็ตรายวัน + รวมวันที่ 0 ให้ครบจำนวน', () => {
    const logs = [{ ts: ago(0), grade: 'good' }, { ts: ago(0), grade: 'good' }, { ts: ago(2), grade: 'good' }]
    const r = reviewsPerDay(logs, 5, NOW)
    expect(r).toHaveLength(5)
    expect(r[4].count).toBe(2) // วันนี้ (ตัวสุดท้าย)
    expect(r[2].count).toBe(1) // 2 วันก่อน
    expect(r[3].count).toBe(0) // เมื่อวา ไม่มี
  })
})

describe('accuracy', () => {
  it('pass / (pass + fail)', () => {
    const logs = [{ ts: ago(0), grade: 'good' }, { ts: ago(0), grade: 'again' }, { ts: ago(0), grade: 'easy' }]
    expect(accuracy(logs)).toBeCloseTo(2 / 3)
  })

  it('ไม่มีเกรด → null', () => {
    expect(accuracy([{ ts: ago(0), grade: null }])).toBeNull()
  })
})

describe('maturityCounts', () => {
  it('แจกแจง new / learning / mature', () => {
    const cards: SrsFields[] = [
      {}, // new
      { srsState: 1 }, // learning
      { srsState: 2, srsInterval: 5 }, // learning (< 21 วัน)
      { srsState: 2, srsInterval: 30 }, // mature
    ]
    expect(maturityCounts(cards)).toEqual({ new: 1, learning: 2, mature: 1 })
  })
})
