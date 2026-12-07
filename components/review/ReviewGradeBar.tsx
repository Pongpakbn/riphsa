"use client"

// แถบให้คะแนนตัวเอง 4 ระดับ (ลืม/ยาก/จำได้/ง่าย) — โผล่หลังพลิกการ์ดในโหมดทบทวน (ตาม mockup)
// คะแนนคือ "ข้อมูลความจำ" ที่ตัวจัดตาราง SRS (lib/srs.ts) ใช้นัดรอบถัดไป —
// ทุกปุ่มบอก "จะเจออีกเมื่อไร" ใต้ชื่อ ให้ผู้เรียนเห็นผลก่อนกด (ไม่ต้องเดาว่า "ยาก" ต่างจาก "จำได้" แค่ไหน)
// ปุ่ม "จำได้" เด่นที่สุด (วงแหวนเขียว) — ควรถูกกด ~80–95% ของการ์ด (คู่มือ Anki) และคือสิ่งที่ Space/Enter กดแทน
// ชื่อ + ระยะ + คีย์ลัดบอกความหมายครบโดยไม่ต้องพึ่งสี (WCAG 1.4.1) — สีชื่อมาจาก token color.label.* ของ design system

import { Kbd } from "@pongpakbn/ui"
import { useI18n } from "@/components/shared/I18nProvider"
import type { TKey } from "@/lib/i18n"
import { formatDuration } from "@/lib/i18n/format"
import { intervalUnit, nextReviewInMs } from "@/lib/srs"
import { cn } from "@/lib/utils"
import type { Grade, SrsState } from "@/lib/types"

type ReviewGradeBarProps = {
  onGrade: (rating: Grade) => void
  srs?: SrsState // สถานะของการ์ดตอนนี้ — ใช้พรีวิวระยะ (ไม่มี = การ์ดใหม่)
  className?: string
  suggested?: Grade // เกรดที่แนะนำจากคะแนนพูด — ย้ายวงแหวนเด่นไปที่ปุ่มนั้น (ไม่มี = "จำได้")
}

// ink = สีชื่อปุ่ม + ตราประทับ "เจออีก …" หลังกด (ใช้ใน ReviewSession); dot คงไว้ให้ผู้เรียกเดิม (ใช้ bg ของสีเดียวกัน)
export const GRADE_OPTIONS: { rating: Grade; labelKey: TKey; kbd: string; dot: string; ink: string }[] = [
  { rating: 1, labelKey: "review.gradeAgain", kbd: "1", dot: "bg-label-danger-solid", ink: "text-label-danger-foreground" },
  { rating: 2, labelKey: "review.gradeHard", kbd: "2", dot: "bg-label-warning-solid", ink: "text-label-warning-foreground" },
  { rating: 3, labelKey: "review.gradeGood", kbd: "3", dot: "bg-label-success-solid", ink: "text-label-success-foreground" },
  { rating: 4, labelKey: "review.gradeEasy", kbd: "4", dot: "bg-label-info-solid", ink: "text-label-info-foreground" },
]

// ข้อความ "เจออีก …" ของแต่ละคะแนน — ใช้ทั้งบนปุ่มและตราประทับหลังกด
export function useGradeIntervalLabel() {
  const { locale } = useI18n()
  return (srs: SrsState | undefined, rating: Grade, now: Date = new Date()) => {
    const { value, unit } = intervalUnit(nextReviewInMs(srs, rating, now))
    return formatDuration(locale, value, unit)
  }
}

export default function ReviewGradeBar({ onGrade, srs, className, suggested }: ReviewGradeBarProps) {
  const { t } = useI18n()
  const label = useGradeIntervalLabel()
  // now เดียวทั้งแถว — 4 ปุ่มคิดจากเวลาเดียวกัน
  const now = new Date()

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <p className="text-caption text-center text-text-secondary">
        {suggested ? t("review.gradeSuggested", { grade: t(GRADE_OPTIONS[suggested - 1].labelKey) }) : t("review.gradePrompt")}
      </p>
      <div className="grid grid-cols-4 gap-2 sm:gap-3" role="group" aria-label={t("review.gradePrompt")}>
        {GRADE_OPTIONS.map((opt) => {
          const when = label(srs, opt.rating, now)
          const primary = opt.rating === (suggested ?? 3)
          return (
            <button
              key={opt.rating}
              type="button"
              onClick={() => onGrade(opt.rating)}
              aria-label={`${t(opt.labelKey)} — ${t("review.seeAgainIn", { when })}`}
              data-suggested={suggested === opt.rating || undefined}
              className={cn(
                "relative flex h-17 flex-col items-center justify-center gap-1 rounded-container-lg border bg-surface-card px-1 text-body-sm font-semibold transition-colors hover:bg-background-subtle sm:h-19 sm:text-body-md",
                primary ? "border-label-success-solid ring-(length:--wds-border-width-strong) ring-label-success-background" : "border-border-default",
                opt.ink,
              )}
            >
              <Kbd className="absolute left-2 top-2 hidden sm:inline-flex">{opt.kbd}</Kbd>
              {t(opt.labelKey)}
              <small className="text-caption font-medium tabular-nums text-text-secondary">{when}</small>
            </button>
          )
        })}
      </div>
    </div>
  )
}
