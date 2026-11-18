"use client"

// แถบให้คะแนนตัวเอง 4 ระดับ (ลืม/ยาก/จำได้/ง่ายมาก) — โผล่หลังพลิกการ์ดในโหมดทบทวน
// คะแนนคือ "ข้อมูลความจำ" ที่ตัวจัดตาราง SRS (lib/srs.ts) ใช้นัดรอบถัดไป —
// ทุกปุ่มบอก "จะเจออีกเมื่อไร" ใต้ชื่อ ให้ผู้เรียนเห็นผลก่อนกด (ไม่ต้องเดาว่า "ยาก" ต่างจาก "จำได้" แค่ไหน)
// ปุ่ม "จำได้" เด่นที่สุด — ควรถูกกด ~80–95% ของการ์ด (คู่มือ Anki) และคือสิ่งที่ Space/Enter กดแทน

import { useI18n } from "@/components/shared/I18nProvider"
import type { TKey } from "@/lib/i18n"
import { formatDuration } from "@/lib/i18n/format"
import { intervalUnit, nextReviewInMs } from "@/lib/srs"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { Grade, SrsState } from "@/lib/types"

type ReviewGradeBarProps = {
  onGrade: (rating: Grade) => void
  srs?: SrsState // สถานะของการ์ดตอนนี้ — ใช้พรีวิวระยะ (ไม่มี = การ์ดใหม่)
  className?: string
}

// โทน clean: ทุกปุ่มเป็นกรอบเส้นบางพื้นการ์ด สีอยู่แค่จุดเล็กหน้าชื่อ (ความหมาย ลืม→ง่าย) — ปุ่ม "จำได้" ปุ่มเดียวเป็นพื้นหมึก
// ชื่อ + ระยะ + คีย์ลัดบอกความหมายครบโดยไม่ต้องพึ่งสี (WCAG 1.4.1)
// ink = สีของตราประทับ "เจออีก …" หลังกด (ใช้ใน ReviewSession)
export const GRADE_OPTIONS: { rating: Grade; labelKey: TKey; kbd: string; dot: string; ink: string }[] = [
  { rating: 1, labelKey: "review.gradeAgain", kbd: "1", dot: "bg-feedback-danger-solid", ink: "text-feedback-danger-foreground" },
  { rating: 2, labelKey: "review.gradeHard", kbd: "2", dot: "bg-feedback-warning-solid", ink: "text-feedback-warning-foreground" },
  { rating: 3, labelKey: "review.gradeGood", kbd: "Space", dot: "bg-feedback-success-solid", ink: "text-feedback-success-foreground" },
  { rating: 4, labelKey: "review.gradeEasy", kbd: "4", dot: "bg-feedback-info-solid", ink: "text-feedback-info-foreground" },
]

// ข้อความ "เจออีก …" ของแต่ละคะแนน — ใช้ทั้งบนปุ่มและตราประทับหลังกด
export function useGradeIntervalLabel() {
  const { locale } = useI18n()
  return (srs: SrsState | undefined, rating: Grade, now: Date = new Date()) => {
    const { value, unit } = intervalUnit(nextReviewInMs(srs, rating, now))
    return formatDuration(locale, value, unit)
  }
}

export default function ReviewGradeBar({ onGrade, srs, className }: ReviewGradeBarProps) {
  const { t } = useI18n()
  const label = useGradeIntervalLabel()
  // now เดียวทั้งแถว — 4 ปุ่มคิดจากเวลาเดียวกัน
  const now = new Date()

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <p className="text-caption text-center text-text-secondary">{t("review.gradePrompt")}</p>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label={t("review.gradePrompt")}>
        {GRADE_OPTIONS.map((opt) => {
          const when = label(srs, opt.rating, now)
          const primary = opt.rating === 3
          return (
            <Button
              key={opt.rating}
              type="button"
              variant={primary ? "primary" : "secondary"}
              onClick={() => onGrade(opt.rating)}
              aria-label={`${t(opt.labelKey)} — ${t("review.seeAgainIn", { when })}`}
              className="h-auto flex-col gap-0.5 px-1 py-2.5"
            >
              <span className="flex items-center gap-1.5 text-body-sm font-medium leading-tight">
                <span aria-hidden className={cn("h-1.5 w-1.5 rounded-pill", opt.dot, primary && "ring-2 ring-action-primary-foreground/30")} />
                {t(opt.labelKey)}
              </span>
              <span className="text-caption leading-tight tabular-nums opacity-75">{when}</span>
              <kbd className="hidden sm:inline font-mono text-caption leading-none mt-1 opacity-60">{opt.kbd}</kbd>
            </Button>
          )
        })}
      </div>
    </div>
  )
}
