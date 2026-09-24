"use client"

// แถบสถานะบางๆ ด้านบน main — บอกชัดว่าตอนนี้ใช้อะไรอยู่:
// - offline: เน็ตตาย → อ่าน/ค้น/ทบทวน/ฟังเสียงได้ แต่ AI และการเขียนใช้ไม่ได้ชั่วคราว
//   (TTS เป็นเสียงของเครื่อง + คลังอยู่ฝั่ง client แล้ว → ใช้ได้ตามปกติ)
// - stale: online อยู่แต่โหลดคลังล่าสุดไม่สำเร็จ (DB ล่ม) → กำลังดูฉบับ snapshot ที่บันทึกไว้
// แถบคงอยู่ตลอด (คือสภาวะ ไม่ใช่แจ้งเตือน) — ไม่มีปุ่มปิด

import { WifiOff, CloudOff } from "lucide-react"
import { useI18n } from "@/components/shared/I18nProvider"
import { formatTime } from "@/lib/i18n/format"

export default function OfflineBanner({ kind, savedAt }: { kind: "offline" | "stale"; savedAt?: number }) {
  const { locale, t } = useI18n()
  // วงเล็บเวลาต่างกันตามภาษา: ไทยมี " น." ต่อท้าย — สร้างส่วนนี้แยกแล้วแทรกเข้า template
  const time = savedAt ? t("offline.savedAtSuffix", { time: formatTime(locale, savedAt) }) : ""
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
          ? t("offline.bannerOffline")
          : t("offline.bannerStale", { time })}
      </p>
    </div>
  )
}
