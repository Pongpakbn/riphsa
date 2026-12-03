"use client"

// แผงข้างของหน้าทบทวน (ตาม mockup) — streak · แถบสัปดาห์นี้ · เป้ารายวัน · แจ้งออฟไลน์ · คีย์ลัด
// desktop (lg+) เท่านั้น — มือถือหน้าทบทวนเต็มจอ (ตัวเลขเดียวกันอยู่ที่หน้าจบรอบ)
// ตัวเลขมาจาก computeStreak (lib/streak.ts) + ปูมจาก server — ที่นี่แค่จัดวาง

import { FlameIcon, WifiOffIcon } from "@pongpakbn/icons"
import { Kbd } from "@pongpakbn/ui"
import { GoalRing } from "@/components/vault/TodayPanel"
import { useI18n } from "@/components/shared/I18nProvider"
import { todayBangkok } from "@/lib/article"
import { weekdayShort } from "@/lib/date-labels"
import { computeStreak, type ReviewLogEntry } from "@/lib/streak"
import { cn } from "@/lib/utils"

const card = "rounded-container-lg border border-border-subtle bg-surface-card"

// 7 วันของสัปดาห์นี้ (จันทร์→อาทิตย์) จากวันที่ "YYYY-MM-DD" เวลา Asia/Bangkok — เดินแบบ UTC ไม่ขึ้นกับ timezone เครื่อง
function weekOf(today: string): string[] {
  const base = new Date(`${today}T00:00:00Z`).getTime()
  const sinceMonday = (new Date(base).getUTCDay() + 6) % 7
  return Array.from({ length: 7 }, (_, i) => new Date(base + (i - sinceMonday) * 86_400_000).toISOString().slice(0, 10))
}

export default function ReviewSidePanel({ reviewLog, todayCount, dailyGoal, newPerDay, online, className }: {
  reviewLog: ReviewLogEntry[]
  todayCount: number // ทบทวนแล้ววันนี้ (ปูม ณ เปิดหน้า + รอบนี้)
  dailyGoal: number
  newPerDay: number
  online: boolean
  className?: string
}) {
  const { t, locale } = useI18n()
  const today = todayBangkok()
  const { streak } = computeStreak(reviewLog, today, dailyGoal)
  const done = new Set(reviewLog.filter((l) => l.reviewCount > 0).map((l) => l.date))

  return (
    <aside className={cn("hidden flex-col gap-4 border-l border-border-subtle bg-background-subtle/60 px-5 py-5 lg:flex", className)}>
      <div className={cn(card, "flex items-center gap-3.5 p-4")}>
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-container-md bg-(--lang-accent)/12 text-(--lang-accent-ink)">
          <FlameIcon size="lg" aria-hidden />
        </span>
        <div className="min-w-0">
          <div className="text-heading-md font-bold leading-none tabular-nums">{t("review.streakDays", { n: streak })}</div>
        </div>
      </div>

      <div className={cn(card, "p-4")} role="group" aria-label={t("review.weekAria")}>
        <div className="grid grid-cols-7 gap-1.5 text-center text-caption text-text-secondary">
          {weekOf(today).map((d) => {
            const isToday = d === today
            const had = done.has(d) || (isToday && todayCount > 0)
            return (
              <div key={d}>
                <i
                  aria-hidden
                  className={cn(
                    "mb-1 block h-6.5 rounded-control-sm",
                    had ? "bg-(--lang-accent)" : isToday ? "border-(length:--wds-border-width-strong) border-dashed border-(--lang-accent)" : "bg-border-subtle",
                  )}
                />
                {weekdayShort(locale, d)}
                <span className="sr-only">{had ? " ✓" : ""}</span>
              </div>
            )
          })}
        </div>
      </div>

      <div className={cn(card, "flex items-center gap-4 p-4")}>
        <GoalRing done={todayCount} goal={dailyGoal} />
        <div className="min-w-0">
          <b className="font-semibold">{t("today.dailyGoal")}</b>
          <p className="mt-1 text-caption text-text-secondary">{t("review.goalHint", { n: newPerDay })}</p>
        </div>
      </div>

      {!online && (
        <div role="status" className="flex items-start gap-2.5 rounded-container-md bg-label-warning-background p-3 text-caption leading-relaxed text-label-warning-foreground">
          <WifiOffIcon size="sm" aria-hidden className="mt-0.5 shrink-0" />
          <span>{t("review.offlineNote")}</span>
        </div>
      )}

      <span className="flex-1" />
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-caption text-text-secondary">
        <Kbd>Space</Kbd>{t("review.kbdFlip")} <Kbd>1–4</Kbd>{t("review.kbdGrade")} <Kbd>R</Kbd>{t("review.kbdListen")}
      </div>
    </aside>
  )
}
