// toast() ของแอป — ตัวเรียกเดิม (toast("บันทึกแล้ว", { tone })) ยังใช้ได้ทุกที่
// แต่ UI/จังหวะ/a11y มาจาก Toast ของ @pongpakbn/ui (mount <Toaster /> ใน components/shared/Toaster.tsx)

"use client"

import { toast as wdsToast, dismissToast } from "@pongpakbn/ui"

export type ToastTone = "success" | "error"

// default duration ตาม tone — error ค้างนานกว่าเพราะสำคัญ ต้องทันอ่าน
// durationMs: 0 = ค้างจนกว่าจะกดปิดเอง
const DEFAULT_DURATION: Record<ToastTone, number> = { success: 2600, error: 6000 }

export function toast(message: string, opts?: { tone?: ToastTone; durationMs?: number }) {
  const tone = opts?.tone ?? "success"
  const ms = opts?.durationMs ?? DEFAULT_DURATION[tone]
  return wdsToast({
    tone: tone === "error" ? "danger" : "success",
    title: message,
    duration: ms === 0 ? Infinity : ms,
  }).id
}

export function dismiss(id: number) {
  dismissToast(id)
}
