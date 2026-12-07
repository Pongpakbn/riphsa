"use client"

// แถบข้างซ้ายของหน้าคลัง (ตาม mockup) — "คอลเลกชัน" (5 ชั้นเดียวกับมุมมองชั้นหนังสือ) + "ตัวกรองด่วน" (โปรด/คั่นหน้า/คำยาก)
// "คั่นหน้า" = ชั้น "คำที่จะทบทวน" (to-review) อยู่แล้ว จึงไม่ซ้ำเป็นตัวกรองด่วนอีกตัว
// ทุกปุ่มเรียกการกระทำเดียวกับที่มีอยู่แล้วใน useVaultQuery — ที่นี่แค่จัดวางและแสดงจำนวน
// desktop (lg+) เป็นคอลัมน์ · มือถือซ่อน (ตัวกรองโปรด/คั่นหน้าอยู่ในแถบตัวกรองของรายการแทน)

import { useMemo } from "react"
import { AlertCircleIcon, MessageCircleIcon, NewspaperIcon, StarIcon } from "@pongpakbn/icons"
import { useI18n } from "@/components/shared/I18nProvider"
import { COLLECTIONS, countTag, type CollectionId, type SourceTag } from "@/lib/collections"
import { LEECH_FILTER, leechCount } from "@/lib/today"
import { cn } from "@/lib/utils"
import type { ActiveList } from "@/lib/use-vault-query"
import type { LangData } from "@/lib/types"

// สีหัวชั้น (presentation ล้วน) — ใช้สีของแอป/สถานะ ไม่ประกาศสีใหม่
const SWATCH: Record<CollectionId, string> = {
  vocabulary: "bg-label-info-solid",
  sentences: "bg-text-brand",
  "movie-quotes": "bg-text-secondary",
  daily: "bg-label-success-solid",
  "to-review": "bg-label-danger-solid",
}

const SOURCES = [
  { tag: "chat", icon: MessageCircleIcon, label: "side.fromChat" },
  { tag: "reading", icon: NewspaperIcon, label: "side.fromArticle" },
] as const

type LibrarySidebarProps = {
  corpus: LangData
  activeList: ActiveList
  activeTag: string | null
  situation: string | null
  onlyFavorite: boolean
  onlyToReview: boolean
  onPickCollection: (id: CollectionId) => void
  onToggleFavorite: () => void
  onPickLeech: (on: boolean) => void
  onPickSource: (tag: SourceTag) => void
  className?: string
}

function Row({ active, onClick, children, count }: { active: boolean; onClick: () => void; children: React.ReactNode; count: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-container-sm px-2.5 py-2 text-left text-body-sm transition-colors",
        active ? "bg-surface-card font-semibold text-text-primary shadow-sm" : "text-text-primary hover:bg-background-subtle",
      )}
    >
      {children}
      <span className="ml-auto text-caption tabular-nums text-text-secondary">{count}</span>
    </button>
  )
}

export default function LibrarySidebar({
  corpus, activeList, activeTag, situation, onlyFavorite, onlyToReview,
  onPickCollection, onToggleFavorite, onPickLeech, onPickSource, className,
}: LibrarySidebarProps) {
  const { t, locale } = useI18n()
  const counts = useMemo(() => Object.fromEntries(COLLECTIONS.map((c) => [c.id, c.select(corpus).length])) as Record<CollectionId, number>, [corpus])
  const favCount = useMemo(() => corpus.sentences.filter((s) => s.favorite).length + corpus.vocab.filter((v) => v.favorite).length, [corpus])
  const leeches = useMemo(() => leechCount(corpus), [corpus])

  const isActive = (id: CollectionId) => {
    if (onlyToReview) return id === "to-review"
    if (situation === "daily") return id === "daily"
    if (activeTag === "movie-quote") return id === "movie-quotes"
    if (activeTag || situation) return false
    return id === (activeList === "vocab" ? "vocabulary" : "sentences")
  }

  return (
    <aside aria-label={t("side.aria")} className={cn("flex flex-col gap-1 border-r border-border-subtle bg-background-subtle/60 px-3.5 py-5", className)}>
      <span className="px-2.5 pb-2 text-caption font-semibold uppercase tracking-wide text-text-secondary">{t("side.collections")}</span>
      {COLLECTIONS.map((c) => (
        <Row key={c.id} active={isActive(c.id)} onClick={() => onPickCollection(c.id)} count={counts[c.id]}>
          <span aria-hidden className={cn("h-2.5 w-2.5 shrink-0 rounded-pill", SWATCH[c.id])} />
          <span className="min-w-0 truncate">{locale === "th" ? c.label : c.subtitle ?? c.label}</span>
        </Row>
      ))}

      <hr className="mx-1.5 my-3 border-border-subtle" />
      <span className="px-2.5 pb-2 text-caption font-semibold uppercase tracking-wide text-text-secondary">{t("side.quickFilters")}</span>
      <Row active={onlyFavorite} onClick={onToggleFavorite} count={favCount}>
        <StarIcon size="sm" aria-hidden className={cn("shrink-0", onlyFavorite ? "fill-feedback-warning-icon text-feedback-warning-foreground" : "text-feedback-warning-foreground")} />
        {t("filters.favChip")}
      </Row>
      {SOURCES.map(({ tag, icon: Icon, label }) => (
        <Row key={tag} active={activeTag === tag} onClick={() => onPickSource(tag)} count={countTag(corpus, tag)}>
          <Icon size="sm" aria-hidden className="shrink-0 text-text-secondary" />
          {t(label)}
        </Row>
      ))}
      {leeches > 0 && (
        <Row active={situation === LEECH_FILTER} onClick={() => onPickLeech(situation !== LEECH_FILTER)} count={leeches}>
          <AlertCircleIcon size="sm" aria-hidden className="shrink-0 text-label-danger-foreground" />
          {t("today.leech")}
        </Row>
      )}
    </aside>
  )
}
