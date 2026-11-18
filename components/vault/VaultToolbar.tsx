"use client"

// แถบตัวกรองของรายการ (ตาม mockup) — ชิปสถานะความจำ (ทุกสถานะ/ใหม่/กำลังจำ/จำได้แล้ว/คำยาก) · ระดับ · เรียงลำดับ (ชิดขวา)
//   - โปรด/คั่นหน้า: desktop อยู่ใน LibrarySidebar แล้ว → ที่นี่แสดงเฉพาะมือถือ/แท็บเล็ต (max-lg) ที่ไม่มีแถบข้าง
//   - ระดับ = dropdown ที่ item อ่านว่า "ระดับ 2 · กลาง" แทนปุ่มเลขเปล่า (เห็นความหมายทั้งใน popup และ trigger)
//   - ชิปสถานะใช้สี color.label.* ของ design system คู่กับจุด+ข้อความ ไม่พึ่งสีอย่างเดียว

import { BookmarkIcon, StarIcon } from "@pongpakbn/icons"
import { Select } from "@pongpakbn/ui"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/shared/I18nProvider"
import { cn } from "@/lib/utils"
import { SORT_MODES, type SortMode } from "@/lib/vault-query"
import { LEVELS } from "@/lib/level"
import type { Level } from "@/lib/types"
import type { TKey } from "@/lib/i18n"
import type { StatusFilter } from "@/lib/use-vault-query"

// คำอธิบายระดับต่อท้ายชื่อระดับใน dropdown (1=ง่าย 2=กลาง 3=ยาก — ดู lib/level.ts)
const LEVEL_HINT: Record<Level, TKey> = { 1: "filters.levelEasy", 2: "filters.levelMedium", 3: "filters.levelHard" }

// ชื่อมนุษย์ของ sort mode — ใช้ทั้งใน item และ prop items ของ Select
// (base-ui SelectValue แสดง "ค่าดิบ" บน trigger ถ้าไม่มี items → เดิม trigger โชว์ "newest" พิมพ์เล็ก)
const SORT_LABEL: Record<SortMode, TKey> = {
  newest: "filters.sortNewest",
  oldest: "filters.sortOldest",
  az: "filters.sortAz",
  thai: "filters.sortThaiAz",
  level: "filters.sortLevel",
}

const STATUS_CHIPS: { value: StatusFilter; label: TKey; tone?: string }[] = [
  { value: "all", label: "filters.statusAll" },
  { value: "new", label: "today.statusNew", tone: "text-label-info-foreground" },
  { value: "learning", label: "today.statusLearning", tone: "text-label-warning-foreground" },
  { value: "known", label: "today.statusKnown", tone: "text-label-success-foreground" },
  { value: "hard", label: "today.leech", tone: "text-label-danger-foreground" },
]

type VaultToolbarProps = {
  status: StatusFilter
  onStatusChange: (status: StatusFilter) => void
  sortMode: SortMode
  onSortChange: (mode: SortMode) => void
  onlyFavorite: boolean
  onToggleFavorite: () => void
  onlyToReview: boolean
  onToggleToReview: () => void
  // กรองตามระดับความยาก — ซ่อนตัวเลือกเมื่อคลังภาษานี้ยังไม่มีข้อมูลระดับเลย
  hasLevels: boolean
  levelFilter: Level | null
  onLevelChange: (level: Level | null) => void
  className?: string
}

export default function VaultToolbar({
  status,
  onStatusChange,
  sortMode,
  onSortChange,
  onlyFavorite,
  onToggleFavorite,
  onlyToReview,
  onToggleToReview,
  hasLevels,
  levelFilter,
  onLevelChange,
  className,
}: VaultToolbarProps) {
  const { t } = useI18n()

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <div role="group" aria-label={t("filters.statusAria")} className="flex flex-wrap items-center gap-2">
        {STATUS_CHIPS.map((c) => {
          const on = status === c.value
          return (
            <button
              key={c.value}
              type="button"
              aria-pressed={on}
              onClick={() => onStatusChange(c.value)}
              className={cn(
                "inline-flex h-[30px] items-center gap-1.5 rounded-pill border px-3 text-caption transition-colors",
                on ? "border-text-primary bg-text-primary text-text-inverse" : cn("border-border-default bg-surface-card hover:bg-background-subtle", c.tone ?? "text-text-secondary"),
              )}
            >
              {c.tone && <span aria-hidden className="h-1.5 w-1.5 rounded-pill bg-current" />}
              {t(c.label)}
            </button>
          )
        })}
      </div>

      {/* โปรด/คั่นหน้า — เฉพาะจอที่ไม่มีแถบข้าง (desktop ใช้ LibrarySidebar) */}
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={onToggleFavorite}
        aria-pressed={onlyFavorite}
        title={t("filters.favorite")}
        className={cn("lg:hidden text-caption", onlyFavorite ? "border-feedback-warning-border bg-feedback-warning-background text-feedback-warning-foreground" : "text-text-secondary")}
      >
        <StarIcon size="sm" className={cn(onlyFavorite && "fill-feedback-warning-icon text-feedback-warning-foreground")} /> {t("filters.favorite")}
      </Button>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={onToggleToReview}
        aria-pressed={onlyToReview}
        title={t("filters.bookmark")}
        className={cn("lg:hidden text-caption", onlyToReview ? "border-(--lang-accent-ink)/40 bg-(--lang-accent-ink)/10 text-(--lang-accent-ink)" : "text-text-secondary")}
      >
        <BookmarkIcon size="sm" className={cn(onlyToReview && "fill-(--lang-accent-ink)")} /> {t("filters.bookmark")}
      </Button>

      {hasLevels && (
        <Select
          size="sm"
          className="w-fit"
          value={levelFilter === null ? "all" : String(levelFilter)}
          aria-label={t("filters.levelLabel")}
          options={[
            { value: "all", label: t("filters.levelAll") },
            ...LEVELS.map((n) => ({ value: String(n), label: `${t("filters.levelN", { n })} · ${t(LEVEL_HINT[n])}` })),
          ]}
          onValueChange={(v) => {
            if (v === "all") return onLevelChange(null)
            const n = Number(v)
            if ((LEVELS as readonly number[]).includes(n)) onLevelChange(n as Level)
          }}
        />
      )}

      {/* เรียงลำดับ — ชิดขวา (ml-auto) ตาม mockup */}
      <Select
        size="sm"
        className="ml-auto w-fit"
        value={sortMode}
        onValueChange={(v) => { if ((SORT_MODES as readonly string[]).includes(v)) onSortChange(v as SortMode) }}
        aria-label={t("filters.sortAria")}
        options={SORT_MODES.map((m) => ({ value: m, label: t(SORT_LABEL[m]) }))}
      />
    </div>
  )
}
