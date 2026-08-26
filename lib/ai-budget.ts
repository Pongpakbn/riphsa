"use client"

// ป้องกันเผาโควต้า Gemini โดยไม่ได้ตั้งใจ — จำกัดเรทฝั่ง client (soft cap)
// ไม่ใช่ security แท้จริง (quota จริงยังอยู่ที่ Google) — แค่กันกดรัว/ลูป/ลืมปิด
// ทำงานฝั่ง browser (อ่าน/เขียน localStorage) — เรียกก่อนการเรียก Gemini ทุกครั้ง

const KEY = 'riphsa:ai-calls'
const WINDOW_MS = 60_000 // หน้าต่าง 1 นาที
const MAX_PER_WINDOW = 20 // สูงสุด 20 ครั้ง/นาที (กันกดรัว)
const DAY_MS = 86_400_000
const MAX_PER_DAY = 300 // สูงสุด 300 ครั้ง/วัน (กันลูป)

type Outcome = { ok: true } | { ok: false; message: string }

function readTimes(): number[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(KEY)
    const arr = raw ? (JSON.parse(raw) as number[]) : []
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}

function writeTimes(ts: number[]) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(KEY, JSON.stringify(ts))
  } catch {
    /* ไม่สำคัญ — ล้มเงียบๆ */
  }
}

// เช็คว่าเรียก Gemini ได้อีกไหม — {ok:true} หรือ {ok:false, message}
export function checkAiBudget(): Outcome {
  if (typeof window === 'undefined') return { ok: true }
  const now = Date.now()
  const all = readTimes().filter((t) => now - t < DAY_MS)
  const inWindow = all.filter((t) => now - t < WINDOW_MS)
  if (inWindow.length >= MAX_PER_WINDOW) {
    const wait = Math.ceil((WINDOW_MS - (now - inWindow[0])) / 1000)
    return { ok: false, message: `ใช้เร็วเกินไป — พักประมาณ ${wait} วินาทีแล้วลองใหม่` }
  }
  if (all.length >= MAX_PER_DAY) {
    return { ok: false, message: 'วันนี้ใช้งานเยอะมากแล้ว — ลองใหม่พรุ่งนี้ หรือใช้คลังที่มีอยู่' }
  }
  return { ok: true }
}

// บันทึกว่าเรียก Gemini ไป 1 ครั้ง — เรียกหลังผ่าน checkAiBudget แล้ว (ก่อน/หลัง fetch ก็ได้)
export function recordAiCall() {
  if (typeof window === 'undefined') return
  const now = Date.now()
  const all = readTimes().filter((t) => now - t < DAY_MS)
  all.push(now)
  writeTimes(all)
}
