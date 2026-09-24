"use client"

// toolbar ตัวกรองของ list view — แถวเดียวกวาดตาเข้าใจ (เดิม 3 แถวซ้อน: select เต็มความกว้าง
// ทั้งที่ใช้น้อยที่สุด + ปุ่มทบทวนปลอมตัวเป็นตัวกรองแถวเดียวกัน + เลข 1/2/3 เปล่าๆ ไม่บอกความหมาย)
// อ่านซ้าย→ขวา = "กรองอะไรอยู่" ก่อน (เรียงลำดับ → โปรด → คั่นหน้า → ระดับ) จบด้วย action จริงคือ "ทบทวน"
//   - ตัวกรอง = pill โค้งเหมือน control อื่นในแอป สลับสีตามชนิด: โปรด = amber, คั่นหน้า = accent ภาษา
//   - ทบทวน = pill หมึกเดียวในแถว (ตัวเดียวที่ "ทำ" ไม่ใช่ "กรอง") — มือถือ wrap ลงแถวใหม่เต็มความกว้าง
//     เป็น CTA โซนนิ้ว, desktop ลอยชิดขวาด้วย ml-auto ให้ห่างกลุ่มตัวกรอง
//   - ระดับ = dropdown ที่ item อ่านว่า "ระดับ 2 · กลาง" แทนปุ่มเลขเปล่า (เห็นความหมายทั้งใน popup และ trigger)

import { Star, Bookmark, GraduationCap } from "lucide-react"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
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
  onReview: () => void
  reviewDisabled: boolean
  // จำนวนการ์ดที่ถึงกำหนดทบทวนวันนี้ (SRS) — >0 โชว์ badge เตะตาบนปุ่ม, undefined/0 = ไม่โชว์
  dueCount?: number
  // กรองตามระดับความยาก — ซ่อนตัวเลือกเมื่อคลังภาษานี้ยังไม่มีข้อมูลระดับเลย
  hasLevels: boolean
  levelFilter: Level | null
  onLevelChange: (level: Level | null) => void
  className?: string
}

// หน้าตา trigger select บนพื้นหลังหน้าการ์ด (สลับตาม theme ต่างจาก header มืดถาวร)
// → จับคู่ select ภาษาในแถวแท็บ แต่ครอบ dark: เพราะใช้ variant="onDark" ตรงๆ แล้ว light อ่านไม่ออก
// (dark:border ขึ้นเฉดหนึ่งจาก white/15 — จางจนเกือบมองไม่เห็นขอบบนจอมืด ตามผลตรวจ dark mode)
const SELECT_ON_PAGE_BG =
  "dark:border-white/25 dark:bg-white/10 dark:text-zinc-100 dark:hover:bg-white/15 dark:focus-visible:border-white/40 dark:focus-visible:ring-white/20 dark:[&_svg]:text-zinc-400"

// toggle ตัวกรอง — pill เหมือน trigger ข้างๆ (พื้น input/30 + เส้นบาง) พอกดแล้วเปลี่ยนสีตามชนิดตัวกรอง
const CHIP_BASE =
  "h-9 inline-flex shrink-0 items-center justify-center gap-1.5 rounded-4xl border px-3 text-xs font-medium transition-colors outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"

export default function VaultToolbar({
  sortMode,
  onSortChange,
  onlyFavorite,
  onToggleFavorite,
  onlyToReview,
  onToggleToReview,
  onReview,
  reviewDisabled,
  dueCount,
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
        value={sortMode}
        onValueChange={(v) => { if (typeof v === "string" && (SORT_MODES as readonly string[]).includes(v)) onSortChange(v as SortMode) }}
        items={SORT_MODES.map((m) => ({ value: m, label: t(SORT_LABEL[m]) }))}
      >
        <SelectTrigger className={SELECT_ON_PAGE_BG} aria-label={t("filters.sortAria")}>
          <SelectValue />
        </SelectTrigger>
        {/* SelectGroup = ชั้น p-1 เว้นขอบ popup เหมือน dropdown ภาษา (item เปล่าๆ จะชิดขอบ) */}
        <SelectContent>
          <SelectGroup>
            <SelectItem value="newest">{t("filters.sortNewest")}</SelectItem>
            <SelectItem value="oldest">{t("filters.sortOldest")}</SelectItem>
            <SelectItem value="az">{t("filters.sortAz")}</SelectItem>
            <SelectItem value="thai">{t("filters.sortThaiAz")}</SelectItem>
            <SelectItem value="level">{t("filters.sortLevel")}</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>

      {/* โปรด (amber — ธีม "amber = โปรด/ไฮไลต์" ใน globals.css) */}
      <button
        type="button"
        onClick={onToggleFavorite}
        aria-pressed={onlyFavorite}
        title={t("filters.favorite")}
        className={cn(
          CHIP_BASE,
          onlyFavorite
            ? "border-amber-500/40 bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 hover:text-amber-700 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-300 dark:hover:bg-amber-400/15 dark:hover:text-amber-300"
            : "border-border/60 bg-input/30 text-muted-foreground hover:bg-input/50 hover:text-foreground dark:border-white/15",
        )}
      >
        <Star className={cn("h-3.5 w-3.5", onlyFavorite && "fill-amber-400 text-amber-500 dark:text-amber-300")} /> {t("filters.favorite")}
      </button>

      {/* คั่นหน้า (accent ของภาษา — เดียวกับสีคั่นหน้าบนการ์ด ให้เชื่อมโยงกัน) */}
      <button
        type="button"
        onClick={onToggleToReview}
        aria-pressed={onlyToReview}
        title={t("filters.bookmark")}
        className={cn(
          CHIP_BASE,
          onlyToReview
            ? "border-(--lang-accent-ink)/40 bg-(--lang-accent-ink)/10 text-(--lang-accent-ink) hover:bg-(--lang-accent-ink)/15 hover:text-(--lang-accent-ink)"
            : "border-border/60 bg-input/30 text-muted-foreground hover:bg-input/50 hover:text-foreground dark:border-white/15",
        )}
      >
        <Bookmark className={cn("h-3.5 w-3.5", onlyToReview && "fill-(--lang-accent-ink)")} /> {t("filters.bookmark")}
      </button>

      {/* กรองตามระดับความยาก — dropdown เหมือนตัวกรองอื่น (เดิมปุ่มเลข 1/2/3 เปล่า ต้องเดาว่ามาก = ยาก)
          โผล่เฉพาะภาษาที่คลังมีข้อมูลระดับ; value "all" = null (ทุกระดับ) */}
      {hasLevels && (
        <Select
          value={levelFilter === null ? "all" : String(levelFilter)}
          items={[
            { value: "all", label: t("filters.levelAll") },
            ...LEVELS.map((n) => ({ value: String(n), label: `${t("filters.levelN", { n })} · ${t(LEVEL_HINT[n])}` })),
          ]}
          onValueChange={(v) => {
            if (v === "all") return onLevelChange(null)
            if (typeof v === "string") {
              const n = Number(v)
              if ((LEVELS as readonly number[]).includes(n)) onLevelChange(n as Level)
            }
          }}
        >
          {/* max-sm:w-full — มือถือพื้นที่แถวมันเหลือตัวเดียว (sort+โปรด+คั่นหน้ากินแถวแรก) เต็มแถวดูตั้งใจ
              กว่าโดดเดี่ยวเหมือน wrap พลาด; desktop กลับ w-fit ตาม content เหมือน trigger อื่น */}
          <SelectTrigger className={cn(SELECT_ON_PAGE_BG, "max-sm:w-full")} aria-label={t("filters.levelLabel")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="all">{t("filters.levelAll")}</SelectItem>
              {LEVELS.map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {t("filters.levelN", { n })} · {t(LEVEL_HINT[n])}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      )}

      {/* ทบทวน — action ไม่ใช่ตัวกรอง จึงเป็น pill หมึกเดียวในแถว: มือถือ (ต่ำกว่า sm) wrap ลงแถวสุดท้าย
          เต็มความกว้างเป็น CTA โซนนิ้ว, ตั้งแต่ sm ลอยชิดขวาให้ห่างกลุ่มตัวกรอง
          badge due = สี accent ของภาษา (สัญญาณของ "ระบบทบทวน" เหมือนบนการ์ด) — dark: ปุ่มกลับเป็นกระดาษ
          ใช้ตัวอักษรเข้มแทนขาว เพราะ accent-ink โหมดมืดคือ accent สว่าง (ดู globals.css) */}
      <Button
        type="button"
        onClick={onReview}
        disabled={reviewDisabled}
        title={t("filters.reviewTitle")}
        aria-label={dueCount ? t("review.dueBadgeAria", { n: dueCount }) : undefined}
        className="w-full justify-center gap-1.5 sm:ml-auto sm:w-auto"
      >
        <GraduationCap className="h-4 w-4" /> {t("filters.review")}
        {!!dueCount && (
          <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-(--lang-accent-ink) text-white text-[10px] font-bold tabular-nums dark:text-zinc-900">
            {dueCount > 99 ? "99+" : dueCount}
          </span>
        )}
      </Button>
    </div>
  )
}
