"use client"

// บทปัจจุบันของเส้นทาง + ตัวเลือกเปลี่ยนบท — การ์ดใหม่ในรอบทบทวนจะมาจากบทนี้ก่อน

import { Select } from "@pongpakbn/ui"
import { useI18n } from "@/components/shared/I18nProvider"
import { chapters, currentChapter } from "@/lib/starter-path"
import { situationKey } from "@/lib/today"
import { useStarterFocus } from "@/lib/use-starter-focus"
import type { Sentence } from "@/lib/types"

export default function ChapterRow({ sentences, lang }: { sentences: Sentence[]; lang: string }) {
  const { t } = useI18n()
  const [focus, setFocus] = useStarterFocus(lang)
  const list = chapters(sentences)
  if (list.length === 0) return null

  const current = currentChapter(list, focus)
  const name = (id: string) => {
    const key = situationKey(id)
    return key ? t(key) : id
  }
  const open = list.filter((c) => c.learned < c.total)
  const chosen = current && current.id === focus ? focus : "auto"

  return (
    <section aria-label={t("path.title")} className="flex flex-wrap items-center gap-3 rounded-container-lg border border-border-subtle bg-surface-card p-4">
      <div className="min-w-0 flex-1">
        <div className="text-caption text-text-secondary">{t("path.title")}</div>
        <div className="font-semibold">{current ? name(current.id) : t("path.allDone")}</div>
        {current && <div className="text-caption text-text-secondary tabular-nums">{t("path.progress", { n: current.learned, total: current.total })}</div>}
      </div>
      {open.length > 1 && (
        <Select
          size="sm"
          className="w-fit"
          aria-label={t("path.change")}
          value={chosen}
          options={[
            { value: "auto", label: t("path.auto") },
            ...open.map((c) => ({ value: c.id, label: `${name(c.id)} (${c.learned}/${c.total})` })),
          ]}
          onValueChange={(v) => setFocus(v === "auto" ? "" : v)}
        />
      )}
    </section>
  )
}
