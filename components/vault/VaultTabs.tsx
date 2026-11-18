"use client"

// แท็บคลัง (ตาม mockup) — ขีดเส้นใต้ "ประโยค / คำศัพท์" พร้อมจำนวน (Tabs underline ของ design system)
// และตัวสลับมุมมอง "รายการ / ชั้นหนังสือ" (SegmentedControl) แยกกัน — เดิมรวม 3 ตัวเลือกในแถบเดียวจนแยกไม่ออกว่าอะไรสลับคลัง/มุมมอง

import { SegmentedControl, Tabs, TabsList, TabsTrigger } from "@pongpakbn/ui"
import { useI18n } from "@/components/shared/I18nProvider"
import type { ActiveList, ViewMode } from "@/lib/use-vault-query"

export function VaultTabs({ activeList, sentences, vocab, onPickList, className }: {
  activeList: ActiveList
  sentences: number
  vocab: number
  onPickList: (id: ActiveList) => void
  className?: string
}) {
  const { t } = useI18n()
  return (
    <Tabs variant="underline" value={activeList} onValueChange={(v) => onPickList(v as ActiveList)} className={className}>
      <TabsList>
        <TabsTrigger value="sentences" className="capitalize">
          {t("common.nounSentences")} <span className="ml-1 text-caption tabular-nums text-text-secondary">{sentences}</span>
        </TabsTrigger>
        <TabsTrigger value="vocab" className="capitalize">
          {t("common.nounVocab")} <span className="ml-1 text-caption tabular-nums text-text-secondary">{vocab}</span>
        </TabsTrigger>
      </TabsList>
    </Tabs>
  )
}

export function ViewToggle({ viewMode, onChange, className }: { viewMode: ViewMode; onChange: (m: ViewMode) => void; className?: string }) {
  const { t } = useI18n()
  return (
    <SegmentedControl
      aria-label={t("viewMode.label")}
      variant="solid"
      pill
      size="sm"
      className={className}
      value={viewMode}
      onValueChange={(v) => onChange(v as ViewMode)}
      options={[
        { value: "list", label: t("viewMode.list") },
        { value: "shelves", label: t("viewMode.shelves") },
      ]}
    />
  )
}

export default VaultTabs
