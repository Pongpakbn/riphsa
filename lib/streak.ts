// streak + เป้าหมายประจำวันของโหมดทบทวน — logic ล้วนแยกไฟล์ให้เทสต์ได้ (แบบเดียวกับ lib/level.ts)
// ข้อมูลมาจากตาราง review_log (PK lang+date → วันเดียวมีได้หลายแถว ภาษาละแถว) —
// ฟังก์ชันนี้รวมทุกภาษาเป็น "วันที่ทำแล้ว" ชุดเดียว (เกณฑ์: มีการทบทวน ≥ 1 ครั้ง)

export type ReviewLogEntry = {
  date: string // "YYYY-MM-DD" เวลา Asia/Bangkok (เส้นแบ่งวันเดียวกับ todayBangkok ใน lib/article.ts)
  reviewCount: number
}

export type StreakInfo = {
  streak: number // วันติดกันที่มีการทบทวน ≥ 1 ครั้ง — วันนี้ยังไม่ได้ทำไม่ตัด (นับถอยจากเมื่อวาน)
  todayCount: number // จำนวนทบทวนของวันนี้ (รวมทุกภาษา)
  goalMet: boolean // ครบเป้าหมายของวันนี้แล้วหรือยัง
}

// เดินวันที่แบบ UTC บน "YYYY-MM-DD" — deterministic ไม่ dependent timezone เครื่อง (แบบเดียวกับ lib/article.ts)
const shiftDay = (d: string, days: number) =>
  new Date(new Date(`${d}T00:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10)

export function computeStreak(logs: ReviewLogEntry[], today: string, goal: number): StreakInfo {
  // รวมจำนวนต่อวัน (วันเดียวหลายแถว — ภาษาละแถว) — count ติดลบ/ศูนย์ถือว่าไม่มีกิจกรรม
  const byDate = new Map<string, number>()
  for (const l of logs) {
    byDate.set(l.date, (byDate.get(l.date) ?? 0) + Math.max(0, l.reviewCount))
  }
  const todayCount = byDate.get(today) ?? 0
  const active = (d: string) => (byDate.get(d) ?? 0) > 0

  // วันนี้ยังไม่ได้ทำ ≠ streak หาย — เริ่มนับจากเมื่อวาน (วันนี้ยังมีเวลาทำได้ทั้งวัน)
  let cursor = active(today) ? today : shiftDay(today, -1)
  let streak = 0
  while (active(cursor)) {
    streak++
    cursor = shiftDay(cursor, -1)
  }
  return { streak, todayCount, goalMet: todayCount >= goal }
}
