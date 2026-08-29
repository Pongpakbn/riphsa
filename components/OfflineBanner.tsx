"use client"

// แถบสถานะบางๆ ด้านบน main — บอกชัดว่าตอนนี้ใช้อะไรอยู่:
// - offline: เน็ตตาย → อ่าน/ค้น/ทบทวน/ฟังเสียงได้ แต่ AI และการเขียนใช้ไม่ได้ชั่วคราว
//   (TTS เป็นเสียงของเครื่อง + คลังอยู่ฝั่ง client แล้ว → ใช้ได้ตามปกติ)
// - stale: online อยู่แต่โหลดคลังล่าสุดไม่สำเร็จ (DB ล่ม) → กำลังดูฉบับ snapshot ที่บันทึกไว้
// แถบคงอยู่ตลอด (คือสภาวะ ไม่ใช่แจ้งเตือน) — ไม่มีปุ่มปิด

import { WifiOff, CloudOff } from "lucide-react"

export default function OfflineBanner({ kind, savedAt }: { kind: "offline" | "stale"; savedAt?: number }) {
  const time = savedAt
    ? new Date(savedAt).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })
    : ""
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2"
    >
      {kind === "offline" ? (
        <WifiOff aria-hidden className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
      ) : (
        <CloudOff aria-hidden className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
      )}
      <p className="text-xs text-foreground leading-snug">
        {kind === "offline"
          ? "ออฟไลน์ — อ่าน ค้น ทบทวน และฟังเสียงได้ตามปกติ แต่หาคำแปลและบันทึกใช้ชั่วคราวไม่ได้"
          : `โหลดคลังล่าสุดไม่สำเร็จ — แสดงฉบับที่บันทึกไว้${time ? ` (${time} น.)` : ""}`}
      </p>
    </div>
  )
}
