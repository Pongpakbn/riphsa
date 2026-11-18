"use client"

// toolbar ตัวกรองของ list view — แถวเดียวกวาดตาเข้าใจ (เดิม 3 แถวซ้อน: select เต็มความกว้าง
// ทั้งที่ใช้น้อยที่สุด + ปุ่มทบทวนปลอมตัวเป็นตัวกรองแถวเดียวกัน + เลข 1/2/3 เปล่าๆ ไม่บอกความหมาย)
// อ่านซ้าย→ขวา = "กรองอะไรอยู่" ก่อน (เรียงลำดับ → โปรด → คั่นหน้า → ระดับ) จบด้วย action จริงคือ "ทบทวน"
//   - ตัวกรอง = pill โค้งเหมือน control อื่นในแอป สลับสีตามชนิด: โปรด = amber, คั่นหน้า = accent ภาษา
//   - ทบทวน = pill หมึกเดียวในแถว (ตัวเดียวที่ "ทำ" ไม่ใช่ "กรอง") — มือถือ wrap ลงแถวใหม่เต็มความกว้าง
//     เป็น CTA โซนนิ้ว, desktop ลอยชิดขวาด้วย ml-auto ให้ห่างกลุ่มตัวกรอง
//   - ระดับ = dropdown ที่ item อ่านว่า "ระดับ 2 · กลาง" แทนปุ่มเลขเปล่า (เห็นความหมายทั้งใน popup และ trigger)

import { BookmarkIcon, StarIcon } from "@pongpakbn/icons"
import { Select } from "@pongpakbn/ui"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/shared/I18nProvider"
import { cn } from "@/lib/utils"
import { SORT_MODES, type SortMode } from "@/lib/vault-query"
import { LEVELS } from "@/lib/level"
import type { Level } from "@/lib/types"
import type { TKey } from "@/lib/i18n"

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

type VaultToolbarProps = {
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
      {/* เรียงลำดับ — ยุดเหลือ w-fit ตาม content (เดิม w-full กินแถบเต็มทั้งที่ค่าที่เลือกสั้น) */}
      <Select
        size="sm"
        className="w-fit"
        value={sortMode}
        onValueChange={(v) => { if ((SORT_MODES as readonly string[]).includes(v)) onSortChange(v as SortMode) }}
        aria-label={t("filters.sortAria")}
        options={SORT_MODES.map((m) => ({ value: m, label: t(SORT_LABEL[m]) }))}
      />

      {/* โปรด (amber — ธีม "amber = โปรด/ไฮไลต์" ใน globals.css) — outline pill เดียวกับ trigger ข้างๆ
          (สี active สลับตามชนิดตัวกรอง, inactive = outline มาตรฐาน) */}
      <Button
        type="button"
        variant="secondary"
        onClick={onToggleFavorite}
        aria-pressed={onlyFavorite}
        title={t("filters.favorite")}
        className={cn(
          "text-caption",
          onlyFavorite
            ? "border-feedback-warning-border bg-feedback-warning-background text-feedback-warning-foreground hover:bg-feedback-warning-background hover:text-feedback-warning-foreground"
            : "text-text-secondary",
        )}
      >
        <StarIcon size="sm" className={cn(onlyFavorite && "fill-feedback-warning-icon text-feedback-warning-foreground")} /> {t("filters.favorite")}
      </Button>

      {/* คั่นหน้า (accent ของภาษา — เดียวกับสีคั่นหน้าบนการ์ด ให้เชื่อมโยงกัน) */}
      <Button
        type="button"
        variant="secondary"
        onClick={onToggleToReview}
        aria-pressed={onlyToReview}
        title={t("filters.bookmark")}
        className={cn(
          "text-caption",
          onlyToReview
            ? "border-(--lang-accent-ink)/40 bg-(--lang-accent-ink)/10 text-(--lang-accent-ink) hover:bg-(--lang-accent-ink)/15 hover:text-(--lang-accent-ink)"
            : "text-text-secondary",
        )}
      >
        <BookmarkIcon size="sm" className={cn(onlyToReview && "fill-(--lang-accent-ink)")} /> {t("filters.bookmark")}
      </Button>

      {/* กรองตามระดับความยาก — dropdown เหมือนตัวกรองอื่น (เดิมปุ่มเลข 1/2/3 เปล่า ต้องเดาว่ามาก = ยาก)
          โผล่เฉพาะภาษาที่คลังมีข้อมูลระดับ; value "all" = null (ทุกระดับ) */}
      {hasLevels && (
        <Select
          size="sm"
          className="max-sm:w-full sm:w-fit"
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

    </div>
  )
}
