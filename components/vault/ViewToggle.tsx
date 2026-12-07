"use client"

// ตัวสลับมุมมอง "รายการ / ชั้นหนังสือ" (SegmentedControl) ของหน้าคลัง

import { SegmentedControl } from "@pongpakbn/ui"
import { useI18n } from "@/components/shared/I18nProvider"
import type { ViewMode } from "@/lib/use-vault-query"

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
