"use client"

// Toaster — แสดง toast จาก lib/toast ที่มุมล่างขวา (จัดกลางล่างบนจอแคบ)
// ดีไซน์ตาม "Language Atelier": ผิวกระดาษ + หมึก + แถบ accent (amber ของภาษา / แดงสำหรับ error)
// a11y: aria-live="polite" อยู่ที่ container ถาวร (มีตั้งแต่ mount) และแถวเป็น element เปล่า
// ไม่ใส่ role="status" ที่แถว — live region ที่โผล่พร้อมเนื้อหาใหม่เอง (fresh node) บาง SR (JAWS) ไม่ประกาศ
// ส่วน container ที่มีอยู่ก่อน + ลูกโผล่ใหม่ คือรูปแบบที่เสถียรที่สุดข้าม SR ทั้งหลาย

import { useSyncExternalStore } from "react"
import { Check, AlertTriangle, X } from "lucide-react"
import { subscribe, getSnapshot, dismiss, type ToastItem } from "@/lib/toast"
import { cn } from "@/lib/utils"
import { useI18n } from "@/components/shared/I18nProvider"

export default function Toaster() {
  const items = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-100 flex flex-col items-center gap-2 p-4 sm:items-end sm:pr-18"
    >
      {items.map((t) => (
        <ToastRow key={t.id} item={t} />
      ))}
    </div>
  )
}

function ToastRow({ item }: { item: ToastItem }) {
  const isError = item.tone === "error"
  const { t } = useI18n()
  return (
    <div
      className="animate-rise pointer-events-auto flex w-full max-w-sm items-center gap-2.5 overflow-hidden rounded-xl border border-foreground/25 dark:border-white/15 bg-card px-3 py-2.5 shadow-md"
    >
      {/* แถบ accent ซ้าย — เหมือนสีสันปก/ที่คั่นหน้า */}
      <span
        aria-hidden
        className="h-8 w-1 shrink-0 rounded-full"
        style={{ background: isError ? "var(--destructive)" : "var(--lang-accent)" }}
      />
      <span
        aria-hidden
        className={cn(
          "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
          isError ? "text-destructive" : "text-foreground"
        )}
        style={
          isError ? undefined : { background: "color-mix(in oklch, var(--lang-accent) 22%, transparent)" }
        }
      >
        {isError ? <AlertTriangle className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
      </span>
      <p className="min-w-0 flex-1 text-sm leading-snug text-foreground/90">{item.message}</p>
      <button
        type="button"
        aria-label={t("common.closeToast")}
        onClick={() => dismiss(item.id)}
        className="shrink-0 rounded-md p-1 text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
