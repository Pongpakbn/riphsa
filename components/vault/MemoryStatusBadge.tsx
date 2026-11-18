"use client"

// ป้ายสถานะความจำบนการ์ดในคลัง — จุดสี + คำ (ไม่พึ่งสีอย่างเดียว)
// ใหม่ = เทาจาง · กำลังจำ = ดินเผา (accent) · จำได้แล้ว = เขียวหม่น — เกณฑ์มาจาก lib/today.ts (memoryStatus)

import { useI18n } from "@/components/shared/I18nProvider"
import { isLeech, memoryStatus } from "@/lib/today"
import { cn } from "@/lib/utils"
import type { SrsState } from "@/lib/types"

export default function MemoryStatusBadge({ item, className }: { item: { srs?: SrsState }; className?: string }) {
  const { t } = useI18n()
  const status = memoryStatus(item)
  // คำยาก (ลืมบ่อย) แสดงแทนสถานะปกติ — เป็นสิ่งที่ผู้เรียนควรรู้ก่อน (ควรแก้การ์ด)
  if (isLeech(item)) {
    return (
      <span title={t("today.leechHint")} className={cn("inline-flex items-center gap-1.5 text-caption text-feedback-danger-foreground", className)}>
        <span aria-hidden className="h-1.5 w-1.5 rounded-pill bg-action-danger-default" />
        {t("today.leech")}
      </span>
    )
  }
  const { label, dot, text } =
    status === "known"
      ? { label: t("today.statusKnown"), dot: "bg-feedback-success-solid", text: "text-feedback-success-foreground" }
      : status === "learning"
        ? { label: t("today.statusLearning"), dot: "bg-(--lang-accent)", text: "text-(--lang-accent-ink)" }
        : { label: t("today.statusNew"), dot: "border border-muted-foreground/50", text: "text-text-secondary" }
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-caption", text, className)}>
      <span aria-hidden className={cn("h-1.5 w-1.5 rounded-pill", dot)} />
      {label}
    </span>
  )
}
