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
  /** คำค้น (debounced) — ใช้ในข้อความ "ไม่พบ...“X”" */
  query?: string
  /** true = แสดงปุ่ม "หาคำแปลเลย" (parent gate ด้วยคำค้นที่นิ่งแล้ว กันปุ่มโผล่ใต้นิ้ว) */
  showCta?: boolean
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
  query,
  showCta,
  onRetry,
  onAddFirst,
  onFindTranslation,
}: VaultListStateProps) {
  const noun = NOUN[kind]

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
        <p className="text-sm text-muted-foreground animate-pulse">กำลังโหลด{noun}{langLabel}...</p>
      </div>
    )
  }

  if (state === "empty-corpus") {
    return (
      <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-foreground/15 col-span-full">
        <p className="text-sm text-muted-foreground">
          ยังไม่มี{noun}ภาษา {langCc && <Flag cc={langCc} className="mx-0.5" />} {langLabel}
        </p>
        <button type="button" onClick={onAddFirst} className="mt-2 text-sm font-medium text-primary hover:underline">
          กดเพื่อเพิ่ม{noun}แรก
        </button>
      </div>
    )
  }

  // no-match: ค้นแล้วไม่ตรง → แนะนำหาคำแปล (dialog prefill คำเดิมแล้วแปลทันที)
  return (
    <div className="py-8 px-4 rounded-2xl border border-dashed border-foreground/15 col-span-full space-y-4">
      <p className="text-sm text-muted-foreground text-center">
        ไม่พบ{noun}ที่ตรงกับ “{query}”
      </p>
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
