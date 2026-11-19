"use client"

// กระเบื้อง "หน้าปก" แนวตั้งสำหรับชั้นหนังสือ — ตัวอย่างย่อของ 1 รายการ (vocab/sentence)
// ออกแบบให้อ่านได้: ข้อความต่างประเทศแนวนอน + คำแปลไทยด้านล่าง
// ความกว้างตามชนิด: ประโยคกว้างกว่า (w-48/56) กันข้อความยาวโดน clamp หนัก — คำใช้ w-32/36 เท่าเดิม
// (ผลพลอยได้: ในชั้นที่ปนคำ+ประโยค เช่น to-review ขนาดต่างกันช่วยแยกชนิดให้เห็นด้วยตา)
// คลิก = อ่านออกเสียง (ส่งขึ้น parent); ปุ่ม × (ถ้ามี) = เอาออกจากชั้น (เฉพาะ to-review)

import { LanguagesIcon, MessageSquareIcon, XIcon } from "@pongpakbn/icons"
import { useI18n } from "@/components/shared/I18nProvider"
import { cn } from "@/lib/utils"
import type { ShelfItem } from "@/lib/collections"

type BookSpineProps = {
  item: ShelfItem
  index: number
  onClick: () => void
  onRemove?: () => void
}

// metadata ตามชนิด — ไอคอนเล็กๆ หน้าคำแปล ช่วยให้สายตาแยก "คำ" กับ "ประโยค" ได้เร็วขึ้น (ป้ายข้อความแปลตามภาษา UI)
// ประโยคใช้ MessageSquare (ลูกโป่งพูดคุย — ตัวเดียวกับโน้ตใน SentenceCard) แทน Quote เดิม
const KIND_META = {
  vocab: { icon: LanguagesIcon, labelKey: "shelves.kindVocab" },
  sentence: { icon: MessageSquareIcon, labelKey: "shelves.kindSentence" },
} as const

export default function BookSpine({ item, index, onClick, onRemove }: BookSpineProps) {
  const { t } = useI18n()
  const kind = KIND_META[item.kind]
  const KindIcon = kind.icon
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
        "group relative flex h-44 sm:h-48 shrink-0 rounded-control-md overflow-hidden cursor-pointer transition-transform hover:-translate-y-1 hover:shadow-overlay border border-border-subtle bg-surface-card animate-rise",
        // คีย์บอร์ด: กระเบื้องเป็นปุ่มเอง (role=button) → ต้องมี focus ring มิฉะนั้น tab ผ่านไปมองไม่เห็น
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-1",
        item.kind === "sentence" ? "w-48 sm:w-56" : "w-32 sm:w-36",
      )}
    >
      {/* เนื้อกระดาษ */}
      <div aria-hidden className="paper-grain pointer-events-none absolute inset-0 opacity-[0.05]" />
      {/* เนื้อหา */}
      <div className="relative flex-1 flex flex-col gap-1 p-2.5 min-w-0">
        <p className="font-display text-body-sm sm:text-body-md font-semibold tracking-tight leading-snug text-text-primary line-clamp-4 wrap-break-word">
          {item.primary}
        </p>
        <div className="mt-auto flex items-start gap-1 min-w-0">
          <KindIcon aria-hidden size="sm" className="mt-0.5 shrink-0 text-text-secondary/50" />
          <p className="text-caption sm:text-body-sm leading-snug text-text-primary/80 line-clamp-2 wrap-break-word">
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
          className="absolute top-1 right-1 h-5 w-5 inline-flex items-center justify-center rounded-pill text-text-secondary/70 hover:text-text-primary hover:bg-text-primary/10 max-sm:opacity-100 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:ring-2 focus-visible:ring-focus-ring transition-opacity"
        >
          <XIcon size="sm"  />
        </button>
      )}
    </div>
  )
}
