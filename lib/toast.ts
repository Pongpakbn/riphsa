// Toast store เล็กๆ สไตล์ sonner — ไม่พึ่ง dependency
// เก็บรายการ toast ใน module-level state แล้วแจ้ง subscribers (Toaster) เมื่อเปลี่ยน
//
// getSnapshot คืน reference เดิมถ้าไม่มีการเปลี่ยนแปลง (อัปเดตแบบ immutable) →
// ใช้กับ useSyncExternalStore ได้ปลอดภัย ไม่เกิด tearing / วน render

"use client"

export type ToastTone = "success" | "error"
export type ToastItem = { id: number; message: string; tone: ToastTone }

let items: ToastItem[] = []
const listeners = new Set<() => void>()
let nextId = 1

function emit() {
  for (const l of listeners) l()
}

// default duration ตาม tone — error ค้างนานกว่าเพราะสำคัญ ต้องทันอ่าน
// ใส่ durationMs: 0 ได้เพื่อให้ค้างจนกว่าจะกดปิดเอง
const DEFAULT_DURATION: Record<ToastTone, number> = { success: 2600, error: 6000 }
const MAX_ITEMS = 4

function push(message: string, tone: ToastTone, durationMs: number) {
  const id = nextId++
  let next = [...items, { id, message, tone }]
  if (next.length > MAX_ITEMS) next = next.slice(next.length - MAX_ITEMS) // ทิ้งเก่าสุด กันกองทับกัน
  items = next
  emit()
  if (durationMs > 0) setTimeout(() => dismiss(id), durationMs)
  return id
}

// ปิด toast ด้วย id — เรียกจากปุ่ม × หรือหลังหมดเวลา (auto-dismiss)
export function dismiss(id: number) {
  if (!items.some((t) => t.id === id)) return
  items = items.filter((t) => t.id !== id)
  emit()
}

// API หลัก — เรียกจาก event handler ฝั่ง client เช่น toast("บันทึกแล้ว")
export function toast(message: string, opts?: { tone?: ToastTone; durationMs?: number }) {
  const tone = opts?.tone ?? "success"
  return push(message, tone, opts?.durationMs ?? DEFAULT_DURATION[tone])
}

// ---- hooks สำหรับ useSyncExternalStore ใน Toaster ----
export const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

export const getSnapshot = () => items
