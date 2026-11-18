"use client"

// มุมมอง "ชั้นหนังสือ" — เรนเดอร์คอลเลกชันทั้งห้าเป็นแถบชั้นแนวนอน
// แตะหัวชั้น → onDrillIn (เจาะเข้า list view พร้อมตัวกรอง); แตะกระเบื้อง → onSpineClick
// แถวกระเบื้อง cap ที่ MAX_TILES ชิ้น + กระเบื้อง "ดูทั้งหมด" ปิดท้าย —
// กันแถวยาวเฟือ (ชั้น 194 ชิ้นเลื่อนไม่จบ) และบอกชัดว่าหัวชั้นกดเข้าไปดูทั้งหมดได้

import { ChevronRightIcon } from "@pongpakbn/icons"
import { COLLECTIONS, type CollectionId, type ShelfItem } from "@/lib/collections"
import type { LangData } from "@/lib/types"
import BookSpine from "@/components/vault/BookSpine"
import { useI18n } from "@/components/shared/I18nProvider"
import type { TKey } from "@/lib/i18n"

type CollectionShelvesProps = {
  data: LangData
  accent?: string // oklch ของภาษาปัจจุบัน
  searching?: boolean // true = มีคำค้นใต้มือ → ชั้นว่างคือ "ค้นไม่ตรง" ไม่ใช่ "ชั้นว่างตลอด"
  onDrillIn: (id: CollectionId) => void
  onSpineClick: (item: ShelfItem) => void
  onSpineRemove?: (item: ShelfItem) => void
}

// จำนวนกระเบื้องสูงสุดต่อชั้น — เกินจากนี้ให้กด "ดูทั้งหมด" เข้า list view แทน
const MAX_TILES = 16

// ชื่อชั้นเก็บเป็น dictionary key — แปลตามภาษา UI ตอน render (subtitle อังกฤษของ lib ใช้เฉพาะตอน UI ไทยเป็นลูกเล่นสองภาษา)
const SHELF_LABEL: Record<CollectionId, TKey> = {
  "vocabulary": "shelves.labelVocabulary",
  "sentences": "shelves.labelSentences",
  "movie-quotes": "shelves.labelMovieQuotes",
  "daily": "shelves.labelDaily",
  "to-review": "shelves.labelToReview",
}

// ข้อความว่างเฉพาะชั้น (ที่อาจว่างในช่วงแรก)
const EMPTY_MESSAGE: Partial<Record<CollectionId, TKey>> = {
  "to-review": "shelves.emptyToReview",
  "movie-quotes": "shelves.emptyMovieQuotes",
}

export default function CollectionShelves({ data, accent, searching, onDrillIn, onSpineClick, onSpineRemove }: CollectionShelvesProps) {
  const { locale, t } = useI18n()
  return (
    <section className="flex flex-col gap-6 lg:flex-1 lg:min-h-0 lg:overflow-y-auto scroll-faded lg:pr-1">
      {COLLECTIONS.map((c) => {
        const items = c.select(data)
        const shown = items.slice(0, MAX_TILES)
        const label = t(SHELF_LABEL[c.id])
        const subtitle = locale === "th" ? c.subtitle : undefined
        return (
          <div key={c.id}>
            <button
              type="button"
              onClick={() => onDrillIn(c.id)}
              className="group flex w-full items-center gap-2 mb-3"
            >
              <span className="font-display text-heading-sm font-semibold tracking-tight text-text-primary">{label}</span>
              {subtitle && <span className="hidden sm:inline text-caption text-text-secondary">{subtitle}</span>}
              <span className="text-caption font-medium tabular-nums text-text-secondary">{items.length}</span>
              <span
                aria-hidden
                className="h-px flex-1 rounded-pill transition-colors group-hover:bg-text-primary/25"
                style={{ background: `color-mix(in oklch, ${accent ?? "var(--lang-accent)"} 40%, transparent)` }}
              />
              {/* ป้ายบอกว่าหัวชั้นกดได้ — กดแล้วเจาะเข้า list view ดูทั้งหมดของชั้นนี้ */}
              <span className="inline-flex items-center gap-0.5 text-caption font-medium text-text-secondary transition-colors group-hover:text-text-primary">
                {t("shelves.viewAll")} <ChevronRightIcon size="sm" aria-hidden  />
              </span>
            </button>

            {items.length === 0 ? (
              <div className="rounded-control-md border border-dashed border-border-subtle px-4 py-6 text-caption text-text-secondary">
                {searching
                  ? t("shelves.noMatchShelf")
                  : EMPTY_MESSAGE[c.id]
                    ? t(EMPTY_MESSAGE[c.id] as TKey)
                    : t("shelves.emptyDefault")}
              </div>
            ) : (
              <div className="flex gap-2 overflow-x-auto scrollbar-none pb-1">
                {shown.map((it, i) => (
                  <BookSpine
                    key={`${it.kind}-${it.id}`}
                    item={it}
                    index={i}
                    onClick={() => onSpineClick(it)}
                    onRemove={c.id === "to-review" && onSpineRemove ? () => onSpineRemove(it) : undefined}
                  />
                ))}
                {items.length > shown.length && (
                  <button
                    type="button"
                    onClick={() => onDrillIn(c.id)}
                    aria-label={t("shelves.viewAllAria", { label, n: items.length })}
                    className="group/more flex h-44 sm:h-48 w-32 sm:w-36 shrink-0 flex-col items-center justify-center gap-1 rounded-control-md border border-dashed border-border-subtle bg-background-canvas/50 cursor-pointer transition-colors hover:border-border-default hover:bg-background-subtle/50"
                  >
                    <span className="inline-flex items-center gap-0.5 text-caption font-semibold text-text-secondary transition-colors group-hover/more:text-text-primary">
                      {t("shelves.viewAll")} <ChevronRightIcon size="sm" aria-hidden  />
                    </span>
                    <span className="text-caption tabular-nums text-text-secondary">{t("shelves.itemCount", { n: items.length })}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
}
