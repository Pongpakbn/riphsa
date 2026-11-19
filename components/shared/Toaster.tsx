"use client"

// Toaster — ใช้ Toaster ของ @pongpakbn/ui (Radix Toast: หยุดนับเวลาตอน hover/focus, F8 กระโดดมาที่ toast, ปัดปิด)
// ต้องอยู่ใต้ WdsProvider (app/layout.tsx) เพื่อได้ข้อความตามภาษา UI

import { Toaster as WdsToaster } from "@pongpakbn/ui"

export default function Toaster() {
  return <WdsToaster />
}
