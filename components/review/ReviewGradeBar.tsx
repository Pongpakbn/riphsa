"use client"

// แถบให้คะแนนตัวเอง 4 ระดับ (Again/Hard/Good/Easy) — โผล่หลังกดเฉลยในโหมดทบทวน
// คะแนนคือ "ข้อมูลความจำ" ที่ตัวจัดตาราง SRS (lib/srs.ts) ใช้นัดรอบถัดไป —
// แยกเป็น leaf component ตามแผน (RiPhSaApp ห้ามโต) และให้ปุ่มที่กดบ่อย (ได้) เด่นกว่าเพื่อน
//
// สี sematic ต่อระดับ (แดง=ลืม … เขียว=สบาย) ต่างจากชุด amber/accent ของ toolbar
// เพราะที่นี่สีบอก "ผลจำได้/ลืม" ไม่ใช่สถานะตัวกรอง — คนละ concept กับ Star/Bookmark

import { useI18n } from "@/components/shared/I18nProvider"
import type { TKey } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { Grade } from "@/lib/types"

type ReviewGradeBarProps = {
  onGrade: (rating: Grade) => void
  className?: string
}

const OPTIONS: { rating: Grade; labelKey: TKey; kbd: string; tone: string }[] = [
  { rating: 1, labelKey: "review.gradeAgain", kbd: "1", tone: "border-red-500/40 text-red-700 dark:text-red-400 hover:bg-red-500/10" },
  { rating: 2, labelKey: "review.gradeHard", kbd: "2", tone: "border-amber-500/40 text-amber-700 dark:text-amber-400 hover:bg-amber-500/10" },
  { rating: 3, labelKey: "review.gradeGood", kbd: "3", tone: "border-emerald-500/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10" },
  { rating: 4, labelKey: "review.gradeEasy", kbd: "4", tone: "border-sky-500/40 text-sky-700 dark:text-sky-400 hover:bg-sky-500/10" },
]

export default function ReviewGradeBar({ onGrade, className }: ReviewGradeBarProps) {
  const { t } = useI18n()

  return (
    <div className={cn("grid grid-cols-4 gap-1.5", className)} role="group" aria-label={t("review.gradePrompt")}>
      {OPTIONS.map((opt) => (
        <button
          key={opt.rating}
          type="button"
          onClick={() => onGrade(opt.rating)}
          className={cn(
            "flex flex-col items-center gap-0.5 rounded-xl border bg-card px-1 py-2 transition-colors",
            opt.tone,
          )}
        >
          <span className="text-xs font-semibold leading-tight">{t(opt.labelKey)}</span>
          <kbd className="font-mono text-[10px] text-muted-foreground border border-foreground/25 dark:border-white/15 rounded px-1">{opt.kbd}</kbd>
        </button>
      ))}
    </div>
  )
}
