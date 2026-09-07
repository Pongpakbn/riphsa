import { describe, it, expect } from 'vitest'
import { computeStreak } from '@/lib/streak'

// วันที่ทดสอบ — ข้ามเดือน (ก.ค.→มิ.ย.) เช็คว่าเดิน UTC ไม่เพี้ยน
const T = '2026-07-02'
const day = (d: string) => d // อ่านง่ายขึ้นตอนเรียงวันที่ติดๆ กัน

describe('computeStreak', () => {
  it('ไม่มีข้อมูลเลย = streak 0, วันนี้ 0, ยังไม่ครบเป้า', () => {
    const s = computeStreak([], T, 10)
    expect(s).toEqual({ streak: 0, todayCount: 0, goalMet: false })
  })

  it('ทำวันนี้วันเดียว = streak 1 + todayCount รวมทุกภาษา (วันเดียวหลายแถว)', () => {
    const logs = [
      { date: T, reviewCount: 6 }, // ภาษา en
      { date: T, reviewCount: 4 }, // ภาษา ja — PK (lang, date) ให้แถวคนละภาษาวันเดียวกัน
    ]
    const s = computeStreak(logs, T, 10)
    expect(s.streak).toBe(1)
    expect(s.todayCount).toBe(10)
    expect(s.goalMet).toBe(true) // พอดีเป้า = ครบ
  })

  it('นับติดกันข้ามเดือน (30 มิ.ย. → 1 → 2 ก.ค. = 3 วัน)', () => {
    const logs = [
      { date: day('2026-06-30'), reviewCount: 3 },
      { date: day('2026-07-01'), reviewCount: 3 },
      { date: T, reviewCount: 3 },
    ]
    expect(computeStreak(logs, T, 20).streak).toBe(3)
  })

  it('มีช่องว่างวันเดียว = ตัดตรงนั้น', () => {
    const logs = [
      { date: day('2026-06-29'), reviewCount: 3 },
      { date: day('2026-06-30'), reviewCount: 3 },
      // 2026-07-01 ว่าง
      { date: T, reviewCount: 3 },
    ]
    expect(computeStreak(logs, T, 20).streak).toBe(1)
  })

  it('วันนี้ยังไม่ได้ทำ = นับถอยจากเมื่อวาน (ไม่ตัด streak ที่ยังมีเวลาทำต่อ)', () => {
    const logs = [
      { date: day('2026-06-30'), reviewCount: 3 },
      { date: day('2026-07-01'), reviewCount: 3 },
    ]
    const s = computeStreak(logs, T, 10)
    expect(s.streak).toBe(2)
    expect(s.todayCount).toBe(0)
    expect(s.goalMet).toBe(false)
  })

  it('เมื่อวานก็ไม่ได้ทำ = streak 0 แม้เมื่อสามวันก่อนจะทำ', () => {
    const logs = [{ date: day('2026-06-30'), reviewCount: 3 }]
    expect(computeStreak(logs, T, 10).streak).toBe(0)
  })

  it('reviewCount ติดลบ/ศูนย์ = วันนั้นไม่นับเป็นกิจกรรม', () => {
    const logs = [
      { date: day('2026-07-01'), reviewCount: 0 },
      { date: T, reviewCount: -5 },
    ]
    const s = computeStreak(logs, T, 1)
    expect(s.streak).toBe(0)
    expect(s.todayCount).toBe(0) // ติดลบโดน clamp เป็น 0 ไม่หักกลับ
  })

  it('ข้อมูลเก่า (log ก่อนหน้า) นับยาวติดกันได้', () => {
    const logs = Array.from({ length: 30 }, (_, i) => ({
      date: new Date(new Date(`${T}T00:00:00Z`).getTime() - i * 86_400_000).toISOString().slice(0, 10),
      reviewCount: 2,
    }))
    expect(computeStreak(logs, T, 50).streak).toBe(30)
  })
})
