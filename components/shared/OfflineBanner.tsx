"use client"

// แถบสถานะบางๆ ด้านบน main — บอกชัดว่าตอนนี้ใช้อะไรอยู่:
// - offline: เน็ตตาย → อ่าน/ค้น/ทบทวน/ฟังเสียงได้ แต่ AI และการเขียนใช้ไม่ได้ชั่วคราว
//   (TTS เป็นเสียงของเครื่อง + คลังอยู่ฝั่ง client แล้ว → ใช้ได้ตามปกติ)
// - stale: online อยู่แต่โหลดคลังล่าสุดไม่สำเร็จ (DB ล่ม) → กำลังดูฉบับ snapshot ที่บันทึกไว้
// แถบคงอยู่ตลอด (คือสภาวะ ไม่ใช่แจ้งเตือน) — ไม่มีปุ่มปิด

import { Alert } from "@pongpakbn/ui"
import { useI18n } from "@/components/shared/I18nProvider"
import { formatTime } from "@/lib/i18n/format"

export default function OfflineBanner({ kind, savedAt }: { kind: "offline" | "stale"; savedAt?: number }) {
  const { locale, t } = useI18n()
  // วงเล็บเวลาต่างกันตามภาษา: ไทยมี " น." ต่อท้าย — สร้างส่วนนี้แยกแล้วแทรกเข้า template
  const time = savedAt ? t("offline.savedAtSuffix", { time: formatTime(locale, savedAt) }) : ""
  return (
    <Alert
      tone="warning"
      role="status"
      title={kind === "offline" ? t("offline.bannerOffline") : t("offline.bannerStale", { time })}
    />
  )
}
