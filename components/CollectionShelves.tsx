"use client"

// มุมมอง "ชั้นหนังสือ" — เรนเดอร์คอลเลกชันทั้งห้าเป็นแถบชั้นแนวนอน
// แตะหัวชั้น → onDrillIn (เจาะเข้า list view พร้อมตัวกรอง); แตะกระเบื้อง → onSpineClick

import { COLLECTIONS, type CollectionId, type ShelfItem } from "@/lib/collections"
import type { LangData } from "@/lib/types"
import BookSpine from "@/components/BookSpine"

type CollectionShelvesProps = {
  data: LangData
  accent?: string // oklch ของภาษาปัจจุบัน
  onDrillIn: (id: CollectionId) => void
  onSpineClick: (item: ShelfItem) => void
  onSpineRemove?: (item: ShelfItem) => void
}

// ข้อความว่างเฉพาะชั้น (ที่อาจว่างในช่วงแรก)
const EMPTY_MESSAGE: Partial<Record<CollectionId, string>> = {
  "to-review": "ยังไม่มีคำที่จะทบทวน — กดไอคอนคั่นหน้าบนการ์ดเพื่อส่งคำมาชั้นนี้",
  "movie-quotes": "ยังไม่มีบทพูดจากหนัง — ติดแท็ก #movie-quote ที่รายการเพื่อส่งเข้าชั้นนี้",
}

export default function CollectionShelves({ data, accent, onDrillIn, onSpineClick, onSpineRemove }: CollectionShelvesProps) {
  return (
    <section className="flex flex-col gap-6 lg:flex-1 lg:min-h-0 lg:overflow-y-auto scroll-faded lg:pr-1">
      {COLLECTIONS.map((c) => {
        const items = c.select(data)
        return (
          <div key={c.id}>
            <button
              type="button"
              onClick={() => onDrillIn(c.id)}
              className="group flex w-full items-center gap-2 mb-2"
            >
              <span className="font-display text-lg font-semibold tracking-tight text-foreground">{c.label}</span>
              {c.subtitle && <span className="hidden sm:inline text-xs text-muted-foreground/70">{c.subtitle}</span>}
              <span className="text-[10px] tabular-nums text-muted-foreground/60">{items.length}</span>
              <span
                aria-hidden
                className="h-px flex-1 rounded-full transition-colors group-hover:bg-foreground/25"
                style={{ background: `color-mix(in oklch, ${accent ?? "var(--lang-accent)"} 40%, transparent)` }}
              />
            </button>

            {items.length === 0 ? (
              <div className="rounded-md border border-dashed border-foreground/15 px-4 py-6 text-xs text-muted-foreground">
                {EMPTY_MESSAGE[c.id] ?? "ยังไม่มีรายการในชั้นนี้"}
              </div>
            ) : (
              <div className="flex gap-2 overflow-x-auto scroll-faded pb-2">
                {items.map((it, i) => (
                  <BookSpine
                    key={`${it.kind}-${it.id}`}
                    item={it}
                    accent={accent}
                    index={i}
                    onClick={() => onSpineClick(it)}
                    onRemove={c.id === "to-review" && onSpineRemove ? () => onSpineRemove(it) : undefined}
                  />
                ))}
              </div>
            )}

            {/* ไม้ชั้น */}
            <div aria-hidden className="mt-1 h-[3px] rounded-full bg-foreground/15" />
          </div>
        )
      })}
    </section>
  )
}
