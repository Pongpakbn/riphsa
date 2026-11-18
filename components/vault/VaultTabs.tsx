"use client"

// แท็บคลังระดับบนสุด — รวม "ประโยค / คำศัพท์ / ชั้นหนังสือ" ไว้ในแถวเดียว
// (แทน pill ซ้อนกัน 2 แถวเดิม: toggle มุมมอง + LibraryToggle ที่หน้าตาเหมือนกันจนแยกไม่ออกว่าตัวไหนสลับมุมมอง/ตัวไหนสลับคลัง)
// ป้ายรอง = อีกภาษาหนึ่ง (สลับตามภาษา UI — คงดีไซน์สองภาษาเดิมของ LibraryToggle)

import { useI18n } from "@/components/shared/I18nProvider"
import { SegmentedControl } from "@pongpakbn/ui"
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
  const { t } = useI18n()

  const value = viewMode === "shelves" ? "shelves" : activeList

  return (
    <SegmentedControl
      aria-label={t("viewMode.label")}
      variant="solid"
      pill
      size="sm"
      className={className}
      value={value}
      onValueChange={(v) => (v === "shelves" ? onPickShelves() : onPickList(v as ActiveList))}
      options={[
        { value: "sentences", label: t("common.nounSentences"), count: sentences },
        { value: "vocab", label: t("common.nounVocab"), count: vocab },
        { value: "shelves", label: t("viewMode.shelves") },
      ]}
    />
  )
}
