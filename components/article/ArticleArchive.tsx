"use client"

// แถวเลือกวันของบทความย้อนหลัง — แสดงเมื่อมีเรื่องของวันก่อนอย่างน้อยหนึ่งเรื่อง

import { useI18n } from "@/components/shared/I18nProvider"
import type { ArticleSummary } from "@/lib/article-archive"
import { dayMonthLabel } from "@/lib/date-labels"
import { cn } from "@/lib/utils"

type Props = {
  list: ArticleSummary[]
  today: string
  selectedDate: string // วันที่ของเรื่องที่กำลังอ่าน
  loadingId: string | null
  failed: boolean
  onSelect: (id: string | null) => void
}

export default function ArticleArchive({ list, today, selectedDate, loadingId, failed, onSelect }: Props) {
  const { locale, t } = useI18n()
  if (!list.some((a) => a.date !== today)) return null
  const items = [{ id: null, date: today, title: "" }, ...list.filter((a) => a.date !== today)]
  return (
    <nav aria-label={t("article.archiveLabel")} className="flex flex-col gap-1.5">
      <div className="flex flex-wrap gap-1.5">
        {items.map((a) => {
          const current = a.date === selectedDate
          return (
            <button
              key={a.date}
              type="button"
              onClick={() => onSelect(a.id)}
              aria-current={current ? "true" : undefined}
              aria-busy={a.id !== null && a.id === loadingId}
              title={a.title || undefined}
              className={cn(
                "wds-focus-ring cursor-pointer rounded-pill border px-3 py-1 text-caption transition-colors",
                current ? "border-border-default bg-background-subtle font-semibold text-text-primary" : "border-border-subtle text-text-secondary hover:bg-background-subtle",
                a.id !== null && a.id === loadingId && "animate-pulse",
              )}
            >
              {a.date === today ? t("article.archiveToday") : dayMonthLabel(locale, a.date)}
            </button>
          )
        })}
      </div>
      {failed && <p role="alert" className="text-caption text-feedback-danger-foreground">{t("article.archiveFailed")}</p>}
    </nav>
  )
}
