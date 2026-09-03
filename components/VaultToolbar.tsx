"use client"

// toolbar ตัวกรองของ list view: เรียงลำดับ (บน), โปรด|คั่นหน้า|ทบทวน (ล่าง)
// render สองที่: เหนือการ์ดบนมือถือ (lg:hidden) และใน aside ของ desktop —
// เดิม aside เป็น order-2 บนมือถือ ทำให้ต้องเลื่อนผ่านการ์ดทั้งหน้าก่อนถึงตัวกรอง/ปุ่มทบทวน (core loop ของแอป)
//
// สีตัวกรองแยกสอง concept ให้เห็นต่าง: โปรด = amber (ตามธีม "amber = โปรด/ไฮไลต์" ใน globals.css)
// คั่นหน้าทบทวน = accent ของภาษา (ตาม --lang-accent-ink ที่ใช้บนการ์ด) — แก้ปัญหาดาว/คั่นหน้าหน้าตาเหมือนกัน

import { Star, Bookmark, GraduationCap } from "lucide-react"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/I18nProvider"
import { cn } from "@/lib/utils"
import { SORT_MODES, type SortMode } from "@/lib/vault-query"

type VaultToolbarProps = {
  sortMode: SortMode
  onSortChange: (mode: SortMode) => void
  onlyFavorite: boolean
  onToggleFavorite: () => void
  onlyToReview: boolean
  onToggleToReview: () => void
  onReview: () => void
  reviewDisabled: boolean
  className?: string
}

export default function VaultToolbar({
  sortMode,
  onSortChange,
  onlyFavorite,
  onToggleFavorite,
  onlyToReview,
  onToggleToReview,
  onReview,
  reviewDisabled,
  className,
}: VaultToolbarProps) {
  const { t } = useI18n()

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {/* เรียงลำดับ — trigger จับคู่หน้าตากับ select ภาษาใน header แต่ครอบ dark: เพราะ
          aside สลับตาม theme ต่างจาก header มืดถาวร → ใช้ variant="onDark" ตรงๆ ไม่ได้ (light อ่านไม่ออก) */}
      <Select value={sortMode} onValueChange={(v) => { if (typeof v === "string" && (SORT_MODES as readonly string[]).includes(v)) onSortChange(v as SortMode) }}>
        <SelectTrigger
          className="w-full dark:border-white/15 dark:bg-white/10 dark:text-zinc-100 dark:hover:bg-white/15 dark:focus-visible:border-white/30 dark:focus-visible:ring-white/20 dark:[&_svg]:text-zinc-400"
          aria-label={t("filters.sortAria")}
        >
          <SelectValue />
        </SelectTrigger>
        {/* SelectGroup = ชั้น p-1 เว้นขอบ popup เหมือน dropdown ภาษา (item เปล่าๆ จะชิดขอบ) */}
        <SelectContent>
          <SelectGroup>
            <SelectItem value="newest">{t("filters.sortNewest")}</SelectItem>
            <SelectItem value="oldest">{t("filters.sortOldest")}</SelectItem>
            <SelectItem value="az">{t("filters.sortAz")}</SelectItem>
            <SelectItem value="thai">{t("filters.sortThaiAz")}</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>

      {/* โปรด (amber) + คั่นหน้า (accent) + ทบทวน — ซ้ายขวา */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onToggleFavorite}
          aria-pressed={onlyFavorite}
          title={t("filters.favorite")}
          className={cn(
            "h-9 flex-1 inline-flex items-center justify-center gap-1.5 px-3 rounded-md border text-xs font-medium transition-colors",
            onlyFavorite
              ? "bg-amber-500/10 border-amber-500/40 text-amber-700 dark:text-amber-400"
              : "bg-background border-border/60 text-muted-foreground hover:text-foreground",
          )}
        >
          <Star className={cn("h-3.5 w-3.5", onlyFavorite && "fill-amber-400 text-amber-500 dark:text-amber-400")} /> {t("filters.favorite")}
        </button>
        <button
          type="button"
          onClick={onToggleToReview}
          aria-pressed={onlyToReview}
          title={t("filters.bookmark")}
          className={cn(
            "h-9 flex-1 inline-flex items-center justify-center gap-1.5 px-3 rounded-md border text-xs font-medium transition-colors",
            onlyToReview
              ? "bg-primary/10 border-primary/40 text-primary"
              : "bg-background border-border/60 text-muted-foreground hover:text-foreground",
          )}
        >
          <Bookmark className={cn("h-3.5 w-3.5", onlyToReview && "fill-(--lang-accent-ink) text-(--lang-accent-ink)")} /> {t("filters.bookmark")}
        </button>
        <Button
          type="button"
          variant="outline"
          className="h-9 flex-1 rounded-md text-xs font-medium gap-1.5"
          onClick={onReview}
          disabled={reviewDisabled}
          title={t("filters.reviewTitle")}
        >
          <GraduationCap className="h-3.5 w-3.5" /> {t("filters.review")}
        </Button>
      </div>
    </div>
  )
}
