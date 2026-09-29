"use client"

// แท็บคลังระดับบนสุด — รวม "ประโยค / คำศัพท์ / ชั้นหนังสือ" ไว้ในแถวเดียว
// (แทน pill ซ้อนกัน 2 แถวเดิม: toggle มุมมอง + LibraryToggle ที่หน้าตาเหมือนกันจนแยกไม่ออกว่าตัวไหนสลับมุมมอง/ตัวไหนสลับคลัง)
// ป้ายรอง = อีกภาษาหนึ่ง (สลับตามภาษา UI — คงดีไซน์สองภาษาเดิมของ LibraryToggle)

import { useI18n } from "@/components/shared/I18nProvider"
import { getDict } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { ActiveList, ViewMode } from "@/lib/use-vault-query"

type VaultTabsProps = {
  activeList: ActiveList
  viewMode: ViewMode
  sentences: number
  vocab: number
  onPickList: (id: ActiveList) => void
  onPickShelves: () => void
  className?: string
}

export default function VaultTabs({ activeList, viewMode, sentences, vocab, onPickList, onPickShelves, className }: VaultTabsProps) {
  const { locale, t } = useI18n()

  const tabs = [
    { id: "sentences" as const, key: "common.nounSentences" as const, count: sentences },
    { id: "vocab" as const, key: "common.nounVocab" as const, count: vocab },
  ]

  return (
    <div className={cn("inline-flex rounded-full border border-foreground/25 dark:border-white/15 p-1 bg-card", className)}>
      {tabs.map((tab) => {
        const active = viewMode === "list" && activeList === tab.id
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onPickList(tab.id)}
            aria-pressed={active}
            className={cn(
              "h-8 rounded-full px-3 font-semibold text-xs sm:text-sm transition-all flex items-center gap-1.5",
              active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t(tab.key)}
            <span className={cn("hidden sm:inline font-normal", active ? "text-primary-foreground/70" : "text-muted-foreground")}>
              {getDict(locale === "th" ? "en" : "th")[tab.key]}
            </span>
            <span className={cn("hidden sm:inline tabular-nums text-[11px]", active ? "text-primary-foreground/80" : "text-muted-foreground")}>
              {tab.count}
            </span>
          </button>
        )
      })}
      <button
        type="button"
        onClick={onPickShelves}
        aria-pressed={viewMode === "shelves"}
        className={cn(
          "h-8 rounded-full px-3 font-semibold text-xs sm:text-sm transition-all flex items-center gap-1.5",
          viewMode === "shelves" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
        )}
      >
        {t("viewMode.shelves")}
        <span className={cn("hidden sm:inline font-normal", viewMode === "shelves" ? "text-primary-foreground/70" : "text-muted-foreground")}>
          {getDict(locale === "th" ? "en" : "th")["viewMode.shelves"]}
        </span>
      </button>
    </div>
  )
}
