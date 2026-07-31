// สถิติจากประวัติการทบทวน — pure function ทดสอบได้
// ใช้ฝั่ง client (Dashboard) กับ ReviewLog[] ที่ server ส่งมา + การ์ดสำหรับ maturity
// ไม่ผูกกับ lib/db/queries โดยตรง — รับแค่ field ที่ใช้ (structural type)

import type { SrsFields } from "@/lib/types"
import { toSrsSnapshot, maturity } from "@/lib/srs"

// รูปร่างที่ใช้ในการคำนวณ — ReviewLog ของ queries.ts สอดคล้องอยู่แล้ว
export type ReviewStatEntry = { ts: string; grade: string | null }

const DAY = 86_400_000

// ยืนยันวันเป็น 'YYYY-MM-DD' (UTC) — key สำหรับกลุ่มรายวัน
function dayKey(iso: string): string {
  return iso.slice(0, 10)
}

// จำนวนวันติดต่อกันที่มีการทบทวน (นับถอยหลังจาก "วันนี้" หรือ "เมื่อวาน" ถ้าวันนี้ยังไม่ได้ทำ)
// → streak ยังไม่ขาดถ้ายังอยู่ในวันเดียวกับรอบล่าสุด
export function streak(logs: ReviewStatEntry[], now = Date.now()): number {
  const days = new Set(logs.map((l) => dayKey(l.ts)))
  const d = new Date(now)
  d.setUTCHours(0, 0, 0, 0)
  // ถ้าวันนี้ยังไม่มี review → ยืด grace ไปเมื่อวา (ยังไม่ถือว่าขาดจนกว่าจะผ่านวันไป)
  if (!days.has(d.toISOString().slice(0, 10))) {
    d.setUTCDate(d.getUTCDate() - 1)
  }
  let count = 0
  while (days.has(d.toISOString().slice(0, 10))) {
    count++
    d.setUTCDate(d.getUTCDate() - 1)
  }
  return count
}

// จำนวนการทบทวนรายวัน ย้อนหลัง `days` วัน (รวมวันที่ 0 เพื่อวาดกราฟต่อเนื่อง)
export function reviewsPerDay(logs: ReviewStatEntry[], days = 14, now = Date.now()): { day: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const l of logs) {
    const k = dayKey(l.ts)
    counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  const out: { day: string; count: number }[] = []
  const today = new Date(now)
  today.setUTCHours(0, 0, 0, 0)
  for (let i = days - 1; i >= 0; i--) {
    const dd = new Date(today.getTime() - i * DAY)
    const k = dd.toISOString().slice(0, 10)
    out.push({ day: k, count: counts.get(k) ?? 0 })
  }
  return out
}

// อัตราความแม่น — สัดส่วนรอบที่ผ่าน (grade !== 'again') ต่อรอบที่มีการเกรด; null ถ้ายังไม่มีเกรด
export function accuracy(logs: ReviewStatEntry[]): number | null {
  const graded = logs.filter((l) => l.grade)
  if (graded.length === 0) return null
  const pass = graded.filter((l) => l.grade && l.grade !== "again").length
  return pass / graded.length
}

// แจกแจงการ์ดตามระดับความแก่กล้า (new/learning/mature)
export function maturityCounts(cards: SrsFields[]): { new: number; learning: number; mature: number } {
  const out = { new: 0, learning: 0, mature: 0 }
  for (const c of cards) {
    const m = maturity(toSrsSnapshot(c))
    if (m === "new") out.new++
    else if (m === "learning") out.learning++
    else out.mature++
  }
  return out
}
