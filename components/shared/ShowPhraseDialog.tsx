"use client"

// โหมด "ยื่นให้คู่สนทนาดู" (ตาม mockup) — ประโยคเต็มจอตัวใหญ่ + ปุ่มเล่นเสียง สำหรับตอนพูดไม่ออกจริงๆ
// (ร้านอาหาร โรงแรม แท็กซี่) ยื่นจอให้อีกฝ่ายอ่าน/ฟังได้ทันที — ใช้ได้ทั้งออฟไลน์ (TTS ของเครื่อง)
// ขนาดตัวอักษรปรับตามความยาวประโยค ให้ประโยคยาวยังพอดีจอโดยไม่ต้องเลื่อน
// ไม่ตามธีมแอป: มืดเป็นค่าเริ่มต้น · สว่างไว้ใช้กลางแดด — สลับได้ในจอ
// บังคับธีมด้วย data-theme บนตัว dialog เอง → สี/ปุ่มทั้งหมดยังมาจาก token ของ design system (ไม่มีค่าสีตรง ๆ)
// คำแปลไทยตัวเล็กใต้เส้นคั่น — สำหรับเจ้าของเครื่องเหลือบดู ไม่แย่งสายตาคนอ่าน

import { useState } from "react"
import { SunIcon, MoonIcon, TurtleIcon, Volume2Icon, XIcon } from "@pongpakbn/icons"
import { Button } from "@pongpakbn/ui"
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="fullscreen"
        showCloseButton={false}
        data-brand="mono"
        data-theme={light ? "light" : "dark"}
        className="flex flex-col p-6 sm:p-12"
      >
        <DialogTitle className="sr-only">{t("show.title")}</DialogTitle>
        <div className="flex items-center justify-between text-caption text-text-secondary">
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)} aria-label={t("common.close")}>
            <XIcon size="md" aria-hidden />
            <span className="hidden sm:inline">{t("show.close")}</span>
          </Button>
          <span className="hidden sm:inline">{t("show.hint")}</span>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
          <p className={cn("font-display font-bold leading-tight tracking-tight wrap-anywhere max-w-5xl", sizeFor(text))}>{text}</p>
          {reading && <p className="text-heading-sm italic text-text-secondary sm:text-heading-lg">{reading}</p>}
          {thai && <p className="mt-3 max-w-3xl border-t border-border-subtle pt-5 text-body-md text-text-secondary sm:text-heading-sm">{thai}</p>}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button size="lg" onClick={() => onSpeak(text, slow ? { rate: SLOW_SPEAK_RATE } : undefined)}>
            <Volume2Icon size="md" aria-hidden /> {t("show.play")}
          </Button>
          <Button size="lg" variant={slow ? "primary" : "secondary"} aria-pressed={slow} onClick={() => setSlow((v) => !v)}>
            <TurtleIcon size="sm" aria-hidden /> {t("show.slow")}
          </Button>
          <Button size="lg" variant="ghost" onClick={() => setLight((v) => !v)}>
            {light ? <MoonIcon size="sm" aria-hidden /> : <SunIcon size="sm" aria-hidden />}
            {light ? t("settings.themeDark") : t("settings.themeLight")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
