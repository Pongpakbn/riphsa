// ระบบทบทวนตามระยะห่าง (Spaced Repetition) — SM-2 แบบย่อ
// pure function ไม่มี 'use server' / DB / React → ทดสอบได้ง่าย (vitest) เหมือน lib/data.ts
//
// state ของการ์ด: null=new (ยังไม่เคยเรียน) / 1=learning / 2=review / 3=relearning
// เมื่อทบทวน (schedule) จะคำนวณ snapshot ใหม่ (due/interval/ease/reps/lapses/state)
// ส่วน "history" แยกไปเก็ยในตาราง reviews (ดู lib/db) สำหรับ dashboard/streak

import type { SrsFields } from "@/lib/types"

export type Grade = "again" | "hard" | "good" | "easy"
export type SrsState = 1 | 2 | 3 | null // learning | review | relearning | new
export type Maturity = "new" | "learning" | "mature"

// snapshot ปัจจุบันของการ์ด (state ภายในของ SRS) — due เป็น epoch ms
export type SrsSnapshot = {
  due: number | null // null = ยังไม่เข้าสู่รอบทบทวน
  interval: number // วัน
  ease: number // SM-2 ease factor (เริ่ม 2.5, ขั้นต่ำ 1.3)
  reps: number // จำนวนครั้งติดต่อกันที่ผ่าน
  lapses: number // จำนวนครั้งที่ลืม
  state: SrsState
}

// field ที่ฝังอยู่บน Sentence/Vocab (optional) — ใช้แปลงสองทางกับ SrsSnapshot
// นิยามอยู่ใน lib/types.ts (source of truth) → import มาใช้เพื่อไม่ซ้ำ

// ---- ค่าคงที่ที่ปรับได้ ----
export const DAY = 86_400_000
export const MIN = 60_000
const EASE_INIT = 2.5
const EASE_FLOOR = 1.3
const MATURE_INTERVAL = 21 // วัน — interval ที่ถือว่า "จำขึ้น" แล้ว
const LAPSE_EASE_PENALTY = 0.2 // โดนลด ease ตอนลืม (review state → again)
const LAPSE_INTERVAL_SHRINK = 0.3 // หลัง relearning จบ ใช้ interval เดิม × ค่านี้

// grade → SM-2 quality q
const QUALITY: Record<Grade, number> = { again: 0, hard: 3, good: 4, easy: 5 }

// SM-2 delta ของ ease ตาม quality
function easeDelta(q: number): number {
  return 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)
}
const clampEase = (e: number): number => Math.max(EASE_FLOOR, e)
const round1 = (x: number): number => Math.round(x * 10) / 10
const round2 = (x: number): number => Math.round(x * 100) / 100

// coerce ค่าจาก DB/export ให้เป็น SrsState ที่ถูกต้อง
function validState(x: unknown): SrsState {
  return x === 1 || x === 2 || x === 3 ? x : null
}

// แปลง field บนการ์ด → snapshot ภายใน (ใช้ตอนเช็ค due / คำนวณ schedule)
export function toSrsSnapshot(c: SrsFields): SrsSnapshot {
  return {
    due: c.srsDue ? Date.parse(c.srsDue) : null,
    interval: c.srsInterval ?? 0,
    ease: c.srsEase ?? 0,
    reps: c.srsReps ?? 0,
    lapses: c.srsLapses ?? 0,
    state: validState(c.srsState),
  }
}

// แปลง snapshot → field บนการ์ด (เก็ย DB / กระจาย optimistic)
export function snapshotToFields(s: SrsSnapshot): SrsFields {
  return {
    srsDue: s.due === null ? "" : new Date(s.due).toISOString(),
    srsInterval: round1(s.interval),
    srsEase: round2(s.ease),
    srsReps: s.reps,
    srsLapses: s.lapses,
    srsState: s.state,
  }
}

// คำนวณ snapshot ใหม่หลังทบทวนด้วย grade — now ส่งเข้ามาเพื่อทดสอบได้ (default = ปัจจุบัน)
export function schedule(prev: SrsSnapshot | null, grade: Grade, now = Date.now()): SrsSnapshot {
  const wasNew = !prev || prev.state === null
  const state: SrsState = wasNew ? 1 : (prev!.state as SrsState)
  const interval = wasNew ? 0 : prev!.interval
  const ease = wasNew || !prev!.ease ? EASE_INIT : prev!.ease
  const reps = wasNew ? 0 : prev!.reps
  const lapses = wasNew ? 0 : prev!.lapses
  const learning = state === 1 || state === 3

  // ---- learning / relearning: sub-day steps ----
  if (learning) {
    if (grade === "again") return { due: now + 1 * MIN, interval, ease, reps, lapses, state }
    if (grade === "hard") return { due: now + 5 * MIN, interval, ease, reps, lapses, state }
    // good/easy → จบเป็น review
    let gradInterval: number
    if (state === 3) {
      // จบ relearning: interval เล็กลง (× shrink) เพราะเพิ่งลืม
      gradInterval = Math.max(1, round1(interval * LAPSE_INTERVAL_SHRINK))
      if (grade === "easy") gradInterval = Math.max(1, round1(gradInterval * 1.3))
    } else {
      gradInterval = grade === "easy" ? 4 : 1
    }
    return { due: now + gradInterval * DAY, interval: gradInterval, ease, reps: 1, lapses, state: 2 }
  }

  // ---- review state (state === 2) ----
  if (grade === "again") {
    // lapse: กลับไป relearning, ลด ease, รีเซ็ต reps
    return {
      due: now + 1 * MIN,
      interval,
      ease: round2(clampEase(ease - LAPSE_EASE_PENALTY)),
      reps: 0,
      lapses: lapses + 1,
      state: 3,
    }
  }

  // ผ่าน (hard/good/easy): ปรับ ease + ขยาย interval
  const q = QUALITY[grade]
  const newEase = round2(clampEase(ease + easeDelta(q)))
  const factor = grade === "hard" ? 1.2 : grade === "easy" ? newEase * 1.3 : newEase
  const newInterval = round1(interval * factor)
  return { due: now + newInterval * DAY, interval: newInterval, ease: newEase, reps: reps + 1, lapses, state: 2 }
}

// การ์ดนี้ถึงเวลาทบทวนหรือยัง — เฉพาะการ์ดที่อยู่ในรอบ (state !== null) และ due ผ่านแล้ว
// (การ์ดใหม่ state=null ไม่นับ "due" แต่คิวฝึกจะดึงเข้ามาแบบจำกัดจำนวนต่างหาก)
export function isDue(s: SrsSnapshot | null, now = Date.now()): boolean {
  return !!s && s.state !== null && s.due !== null && s.due <= now
}

// ระดับความแก่กล้าของการ์ด — new/learning/mature (สำหรับ dashboard)
export function maturity(s: SrsSnapshot | null): Maturity {
  if (!s || s.state === null) return "new"
  if (s.state === 2 && s.interval >= MATURE_INTERVAL) return "mature"
  return "learning"
}
