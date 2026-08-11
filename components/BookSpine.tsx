"use client"

// กระเบื้อง "หน้าปก" แนวตั้งสำหรับชั้นหนังสือ — ตัวอย่างย่อของ 1 รายการ (vocab/sentence)
// ออกแบบให้อ่านได้: ข้อความต่างประเทศแนวนอน + คำแปลไทยด้านล่าง + แถบ accent ซ้าย (เหมือนสีสันปก)
// คลิก = อ่านออกเสียง (ส่งขึ้น parent); ปุ่ม × (ถ้ามี) = เอาออกจากชั้น (เฉพาะ to-review)

import { X } from "lucide-react"
import type { ShelfItem } from "@/lib/collections"

type BookSpineProps = {
  item: ShelfItem
  accent?: string // oklch; ไม่ส่ง → ใช้ var(--lang-accent)
  index: number
  onClick: () => void
  onRemove?: () => void
}

export default function BookSpine({ item, accent, index, onClick, onRemove }: BookSpineProps) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${item.primary} — ${item.thai}`}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          onClick()
        }
      }}
      style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
      className="group relative flex w-32 sm:w-36 h-44 sm:h-48 shrink-0 rounded-md overflow-hidden cursor-pointer transition-transform hover:-translate-y-1 hover:shadow-md border border-border/60 bg-card animate-rise"
    >
      {/* แถบ accent ด้านซ้าย (สีสันปก) */}
      <div aria-hidden className="w-1.5 shrink-0" style={{ background: accent ?? "var(--lang-accent)" }} />
      {/* เนื้อกระดาษ */}
      <div aria-hidden className="paper-grain pointer-events-none absolute inset-0 opacity-[0.05]" />
      {/* เนื้อหา */}
      <div className="relative flex-1 flex flex-col gap-1 p-2.5 min-w-0">
        <p className="font-display text-sm sm:text-base font-semibold tracking-tight leading-snug text-foreground/90 line-clamp-4 wrap-break-word">
          {item.primary}
        </p>
        <p className="mt-auto text-[11px] sm:text-xs leading-snug text-muted-foreground/80 line-clamp-2 wrap-break-word">
          {item.thai}
        </p>
      </div>
      {/* ปุ่มเอาออก (เฉพาะชั้น to-review) */}
      {onRemove && (
        <button
          type="button"
          aria-label="เอาออกจากคำที่จะทบทวน"
          onClick={(e) => {
            e.stopPropagation()
            onRemove()
          }}
          className="absolute top-1 right-1 h-5 w-5 inline-flex items-center justify-center rounded-full text-muted-foreground/70 hover:text-foreground hover:bg-foreground/10 opacity-0 group-hover:opacity-100 transition-opacity"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  )
}
