"use client"

// กระเบื้อง "หน้าปก" แนวตั้งสำหรับชั้นหนังสือ — ตัวอย่างย่อของ 1 รายการ (vocab/sentence)
// ออกแบบให้อ่านได้: ข้อความต่างประเทศแนวนอน + คำแปลไทยด้านล่าง
// ความกว้างตามชนิด: ประโยคกว้างกว่า (w-48/56) กันข้อความยาวโดน clamp หนัก — คำใช้ w-32/36 เท่าเดิม
// (ผลพลอยได้: ในชั้นที่ปนคำ+ประโยค เช่น to-review ขนาดต่างกันช่วยแยกชนิดให้เห็นด้วยตา)
// คลิก = อ่านออกเสียง (ส่งขึ้น parent); ปุ่ม × (ถ้ามี) = เอาออกจากชั้น (เฉพาะ to-review)

import { X } from "lucide-react"
import { useI18n } from "@/components/I18nProvider"
import { cn } from "@/lib/utils"
import type { ShelfItem } from "@/lib/collections"

type BookSpineProps = {
  item: ShelfItem
  index: number
  onClick: () => void
  onRemove?: () => void
}

// metadata ตามชนิด — ใช้กับ aria-label ให้ screen reader บอกชนิด
// (หน้ากระเบื้องแยกชนิดด้วยสายตาจากความกว้างของกระเบื้องอยู่แล้ว)
const KIND_META = {
  vocab: { labelKey: "shelves.kindVocab" },
  sentence: { labelKey: "shelves.kindSentence" },
} as const

export default function BookSpine({ item, index, onClick, onRemove }: BookSpineProps) {
  const { t } = useI18n()
  const kind = KIND_META[item.kind]
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${t(kind.labelKey)}: ${item.primary} — ${item.thai}`}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          onClick()
        }
      }}
      style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
      className={cn(
        "group relative flex h-44 sm:h-48 shrink-0 rounded-md overflow-hidden cursor-pointer transition-transform hover:-translate-y-1 hover:shadow-md border border-border/60 bg-card animate-rise",
        // คีย์บอร์ด: กระเบื้องเป็นปุ่มเอง (role=button) → ต้องมี focus ring มิฉะนั้น tab ผ่านไปมองไม่เห็น
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
        item.kind === "sentence" ? "w-48 sm:w-56" : "w-32 sm:w-36",
      )}
    >
      {/* เนื้อกระดาษ */}
      <div aria-hidden className="paper-grain pointer-events-none absolute inset-0 opacity-[0.05]" />
      {/* เนื้อหา */}
      <div className="relative flex-1 flex flex-col gap-1 p-2.5 min-w-0">
        <p className="font-display text-sm sm:text-base font-semibold tracking-tight leading-snug text-foreground line-clamp-4 wrap-break-word">
          {item.primary}
        </p>
        {/* คำแปลไทย — นำหน้าด้วยหนังสือเปิด (งานศิลป์ชุดโลโก้: meaning.jpg ตัดพื้นตารางหมากรุกออกเป็นโปร่งใส)
            ใช้ร่วมทั้งกระเบื้องคำและประโยค — เป็นเครื่องหมาย "แถวคำแปล" เดียวกันทั้งคลัง */}
        <div className="mt-auto flex items-start gap-1 min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/meaning.png" alt="" aria-hidden className="mt-0.5 h-3.5 w-auto shrink-0" />
          <p className="text-xs sm:text-sm leading-snug text-foreground/80 line-clamp-2 wrap-break-word">
            {item.thai}
          </p>
        </div>
      </div>
      {/* ปุ่มเอาออก (เฉพาะชั้น to-review) — จอสัมผัสไม่มี hover → แสดงตลอดบนจอเล็ก (max-sm) */}
      {onRemove && (
        <button
          type="button"
          aria-label={t("cards.removeReviewAria")}
          onClick={(e) => {
            e.stopPropagation()
            onRemove()
          }}
          className="absolute top-1 right-1 h-5 w-5 inline-flex items-center justify-center rounded-full text-muted-foreground/70 hover:text-foreground hover:bg-foreground/10 max-sm:opacity-100 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:ring-2 focus-visible:ring-ring transition-opacity"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  )
}
