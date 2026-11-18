"use client"

// โหมด "ยื่นให้คู่สนทนาดู" (ตาม mockup) — ประโยคเต็มจอตัวใหญ่ + ปุ่มเล่นเสียง สำหรับตอนพูดไม่ออกจริงๆ
// (ร้านอาหาร โรงแรม แท็กซี่) ยื่นจอให้อีกฝ่ายอ่าน/ฟังได้ทันที — ใช้ได้ทั้งออฟไลน์ (TTS ของเครื่อง)
// ขนาดตัวอักษรปรับตามความยาวประโยค ให้ประโยคยาวยังพอดีจอโดยไม่ต้องเลื่อน
// คอนทราสต์สูงคงที่ ไม่ตามธีมแอป: มืด (พื้นดำ/ตัวขาว) เป็นค่าเริ่มต้น · สว่าง (พื้นขาว/ตัวดำ) ไว้ใช้กลางแดด — สลับได้ในจอ
// คำแปลไทยตัวเล็กใต้เส้นคั่น — สำหรับเจ้าของเครื่องเหลือบดู ไม่แย่งสายตาคนอ่าน

import { useState } from "react"
import { SunIcon, MoonIcon, TurtleIcon, Volume2Icon, XIcon } from "@pongpakbn/icons"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { useI18n } from "@/components/shared/I18nProvider"
import { SLOW_SPEAK_RATE } from "@/lib/use-long-press"
import { cn } from "@/lib/utils"

type ShowPhraseDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  text: string // ประโยคภาษาเป้าหมาย (สิ่งที่อีกฝ่ายต้องอ่าน)
  reading?: string
  thai?: string // คำแปลไทย (ตัวเล็ก สำหรับเจ้าของเครื่อง)
  onSpeak: (text: string, opts?: { rate?: number }) => void
}

// ขนาดตามความยาว — สั้น = ใหญ่มาก, ยาว = เล็กลงแต่ยังอ่านได้จากระยะแขน
function sizeFor(text: string): string {
  const n = text.length
  if (n <= 24) return "text-display-lg sm:text-7xl"
  if (n <= 60) return "text-display-md sm:text-6xl"
  if (n <= 120) return "text-heading-xl sm:text-display-lg"
  return "text-heading-lg sm:text-display-md"
}

export default function ShowPhraseDialog({ open, onOpenChange, text, reading, thai, onSpeak }: ShowPhraseDialogProps) {
  const { t } = useI18n()
  const [light, setLight] = useState(false)
  const [slow, setSlow] = useState(false)

  // ปุ่มรอง (ช้า/สว่าง-มืด) — โปร่ง ขอบจาง ตัวอักษรตามพื้น
  const ghost = cn(
    "inline-flex h-12 items-center gap-2 rounded-pill border px-5 text-body-sm transition-colors",
    light ? "border-black/20 hover:bg-black/5" : "border-white/25 hover:bg-white/10",
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="fullscreen"
        showCloseButton={false}
        className={cn("flex flex-col border-0 p-6 sm:p-12", light ? "bg-[#fffdf8] text-[#111]" : "bg-[#0b0a08] text-[#f5f1e8]")}
      >
        <DialogTitle className="sr-only">{t("show.title")}</DialogTitle>
        <div className="flex items-center justify-between text-caption opacity-70">
          <button type="button" onClick={() => onOpenChange(false)} aria-label={t("common.close")} className="inline-flex items-center gap-2 rounded-control-md p-1 hover:opacity-100">
            <XIcon size="md" aria-hidden />
            <span className="hidden sm:inline">{t("show.close")}</span>
          </button>
          <span className="hidden sm:inline">{t("show.hint")}</span>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
          <p className={cn("font-display font-bold leading-tight tracking-tight wrap-anywhere max-w-5xl", sizeFor(text))}>{text}</p>
          {reading && <p className="text-heading-sm italic opacity-60 sm:text-heading-lg">{reading}</p>}
          {thai && <p className={cn("mt-3 max-w-3xl border-t pt-5 text-body-md opacity-75 sm:text-heading-sm", light ? "border-black/15" : "border-white/15")}>{thai}</p>}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onSpeak(text, slow ? { rate: SLOW_SPEAK_RATE } : undefined)}
            className={cn("inline-flex h-14 items-center gap-2.5 rounded-pill px-8 text-body-md font-semibold transition-opacity hover:opacity-90", light ? "bg-[#111] text-white" : "bg-[#f5f1e8] text-[#111]")}
          >
            <Volume2Icon size="md" aria-hidden /> {t("show.play")}
          </button>
          <button type="button" aria-pressed={slow} onClick={() => setSlow((v) => !v)} className={cn(ghost, slow && (light ? "bg-black/10" : "bg-white/15"))}>
            <TurtleIcon size="sm" aria-hidden /> {t("show.slow")}
          </button>
          <button type="button" onClick={() => setLight((v) => !v)} className={ghost}>
            {light ? <MoonIcon size="sm" aria-hidden /> : <SunIcon size="sm" aria-hidden />}
            {light ? t("settings.themeDark") : t("settings.themeLight")}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
