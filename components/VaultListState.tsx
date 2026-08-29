"use client"

// การ์ด state ของกริดรายการ (ประโยค/คำศัพท์) — โหลดพัง / กำลังโหลด / คลังว่าง / ค้นไม่ตรง (+ปุ่มหาคำแปล)
// แยกจาก RiPhSaApp เพราะเดิมโครงนี้ copy 2 ชุด (sentences+vocab) และปุ่ม CTA copy อีก 3 ที่ — แก้ที่เดียวจบ

import { Languages } from "lucide-react"
import { Button } from "@/components/ui/button"
import Flag from "@/components/Flag"

export type VaultListStateKind = "sentences" | "vocab"

type VaultListStateProps = {
  kind: VaultListStateKind
  state: "load-failed" | "loading" | "empty-corpus" | "no-match"
  langLabel: string
  langCc?: string
  /** "all" = ใช้กับมุมมองทั้งคลัง (เช่น ชั้นหนังสือ) — ข้อความไม่ผูกกับ "ประโยค/คำศัพท์" อย่างใดอย่างหนึ่ง */
  scope?: "list" | "all"
  /** คำค้น (debounced) — ใช้ในข้อความ "ไม่พบ...“X”" */
  query?: string
  /** true = แสดงปุ่ม "หาคำแปลเลย" (parent gate ด้วยคำค้นที่นิ่งแล้ว กันปุ่มโผล่ใต้นิ้ว) */
  showCta?: boolean
  /** คำใกล้เคียงจาก edit distance ("เหมือนว่าจะหมายถึง...") — แสดงตอน no-match กันพิมพ์ผิดนิดเดียวหายไปเลย */
  suggestions?: string[]
  onPickSuggestion?: (q: string) => void
  onRetry?: () => void
  onAddFirst?: () => void
  onFindTranslation?: () => void
}

const NOUN: Record<VaultListStateKind, string> = {
  sentences: "ประโยค",
  vocab: "คำศัพท์",
}

export default function VaultListState({
  kind,
  state,
  langLabel,
  langCc,
  scope = "list",
  query,
  showCta,
  suggestions,
  onPickSuggestion,
  onRetry,
  onAddFirst,
  onFindTranslation,
}: VaultListStateProps) {
  const noun = scope === "all" ? "" : NOUN[kind]
  const addFirstLabel = scope === "all" ? "กดเพื่อเพิ่มรายการแรก" : `กดเพื่อเพิ่ม${NOUN[kind]}แรก`

  if (state === "load-failed") {
    return (
      <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-destructive/40 col-span-full">
        <p className="text-sm text-muted-foreground">โหลดคลัง{noun}ภาษา {langLabel} ไม่สำเร็จ</p>
        <button type="button" onClick={onRetry} className="mt-2 text-sm font-medium text-primary hover:underline">
          ลองใหม่
        </button>
      </div>
    )
  }

  if (state === "loading") {
    return (
      <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-foreground/15 col-span-full">
        <p className="text-sm text-muted-foreground animate-pulse">
          {scope === "all" ? `กำลังโหลดคลังภาษา ${langLabel}...` : `กำลังโหลด${NOUN[kind]}${langLabel}...`}
        </p>
      </div>
    )
  }

  if (state === "empty-corpus") {
    return (
      <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-foreground/15 col-span-full">
        <p className="text-sm text-muted-foreground">
          {scope === "all" ? (
            <>ยังไม่มีรายการในคลังภาษา {langCc && <Flag cc={langCc} className="mx-0.5" />} {langLabel}</>
          ) : (
            <>ยังไม่มี{noun}ภาษา {langCc && <Flag cc={langCc} className="mx-0.5" />} {langLabel}</>
          )}
        </p>
        <button type="button" onClick={onAddFirst} className="mt-2 text-sm font-medium text-primary hover:underline">
          {addFirstLabel}
        </button>
      </div>
    )
  }

  // no-match: ค้นแล้วไม่ตรง → เสนอคำใกล้เคียง (ทนพิมพ์ผิด) + แนะนำหาคำแปล (dialog prefill คำเดิมแล้วแปลทันที)
  return (
    <div className="py-8 px-4 rounded-2xl border border-dashed border-foreground/15 col-span-full space-y-4">
      <p className="text-sm text-muted-foreground text-center">
        ไม่พบ{noun}ที่ตรงกับ “{query}”
      </p>
      {suggestions && suggestions.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <span className="text-xs text-muted-foreground">เหมือนว่าจะหมายถึง:</span>
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onPickSuggestion?.(s)}
              className="text-xs font-medium px-2 py-0.5 rounded-full border border-border/60 bg-card hover:bg-muted text-foreground transition-colors"
            >
              {s}
            </button>
          ))}
        </div>
      )}
      {showCta && (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            className="rounded-xl gap-1.5"
            onClick={onFindTranslation}
          >
            <Languages className="h-4 w-4 text-(--lang-accent)" /> หาคำแปลเลย
          </Button>
        </div>
      )}
    </div>
  )
}
