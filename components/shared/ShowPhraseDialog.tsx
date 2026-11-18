"use client"

// โหมด "ยื่นให้คู่สนทนาดู" — ประโยคเต็มจอตัวใหญ่ + ปุ่มเล่นเสียง สำหรับตอนพูดไม่ออกจริงๆ
// (ร้านอาหาร โรงแรม แท็กซี่) ยื่นจอให้อีกฝ่ายอ่าน/ฟังได้ทันที — ใช้ได้ทั้งออฟไลน์ (TTS ของเครื่อง)
// ขนาดตัวอักษรปรับตามความยาวประโยค ให้ประโยคยาวยังพอดีจอโดยไม่ต้องเลื่อน
// คำแปลไทยตัวเล็กมุมล่าง — สำหรับเจ้าของเครื่องเหลือบดู ไม่แย่งสายตาคนอ่าน

import { Volume2Icon, XIcon } from "@pongpakbn/icons"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { IconButton } from "@pongpakbn/ui"
import { useI18n } from "@/components/shared/I18nProvider"
import { cn } from "@/lib/utils"

type ShowPhraseDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  text: string // ประโยคภาษาเป้าหมาย (สิ่งที่อีกฝ่ายต้องอ่าน)
  reading?: string
  thai?: string // คำแปลไทย (ตัวเล็ก สำหรับเจ้าของเครื่อง)
  onSpeak: (text: string) => void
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
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="fullscreen"
        showCloseButton={false}
        className="flex flex-col p-6 sm:p-12 bg-background-canvas"
      >
        <DialogTitle className="sr-only">{t("show.title")}</DialogTitle>
        <div className="flex items-center justify-between">
          <span className="text-caption text-text-secondary">{t("show.hint")}</span>
          <IconButton label={t("common.close")} size="md" variant="ghost" icon={<XIcon size="md"  />} onClick={() => onOpenChange(false)} />
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <p className={cn("font-display font-medium leading-tight tracking-tight wrap-anywhere max-w-5xl", sizeFor(text))}>{text}</p>
          {reading && <p className="text-heading-sm sm:text-heading-lg text-text-secondary italic">{reading}</p>}
        </div>
        <div className="flex flex-col items-center gap-3">
          <Button className="h-14 px-8 text-body-md" onClick={() => onSpeak(text)}>
            <Volume2Icon size="md"  /> {t("show.play")}
          </Button>
          {thai && <p className="text-body-sm text-text-secondary">{thai}</p>}
        </div>
      </DialogContent>
    </Dialog>
  )
}
