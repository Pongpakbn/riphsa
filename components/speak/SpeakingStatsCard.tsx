"use client"

// ตัวเลขการพูดของวันนี้: ครั้งที่พูด · ประโยคที่ผ่าน · เวลาโดยประมาณ — ใช้ในหน้าฝึกและหน้าจบรอบทบทวน

import { useI18n } from "@/components/shared/I18nProvider"
import { useSpeakingStats } from "@/lib/use-speaking-stats"
import { cn } from "@/lib/utils"

export default function SpeakingStatsCard({ className }: { className?: string }) {
  const { t } = useI18n()
  const { attempts, passed, minutes } = useSpeakingStats()
  const items = [
    { value: attempts, label: t("speakStats.attempts") },
    { value: passed, label: t("speakStats.passed") },
    { value: minutes, label: t("speakStats.minutes") },
  ]
  return (
    <section aria-label={t("speakStats.title")} className={cn("rounded-container-lg border border-border-subtle bg-surface-card p-4 text-left", className)}>
      <h3 className="text-caption text-text-secondary">{t("speakStats.title")}</h3>
      <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
        {items.map((it) => (
          <div key={it.label} className="flex flex-col-reverse justify-end">
            <dt className="text-caption text-text-secondary">{it.label}</dt>
            <dd className="font-display text-heading-xl tabular-nums">{it.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
