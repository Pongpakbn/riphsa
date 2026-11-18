"use client"

// ป้ายสถานะความจำบนรายการในคลัง (ตาม mockup) — พื้นอ่อน + จุดสี + คำ (ไม่พึ่งสีอย่างเดียว)
// ใหม่ = ฟ้า · กำลังจำ = เหลือง · จำได้แล้ว = เขียว · คำยาก = แดง
// สีมาจาก color.label.* ของ design system (คงสีในทุกแบรนด์ รวม mono) · เกณฑ์สถานะมาจาก lib/today.ts (memoryStatus / isLeech)

import { useI18n } from "@/components/shared/I18nProvider"
import { isLeech, memoryStatus } from "@/lib/today"
import { cn } from "@/lib/utils"
import type { SrsState } from "@/lib/types"

const badge = "inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-control-sm px-2 text-caption font-medium"

export default function MemoryStatusBadge({ item, className }: { item: { srs?: SrsState }; className?: string }) {
  const { t } = useI18n()
  const status = memoryStatus(item)
  // คำยาก (ลืมบ่อย) แสดงแทนสถานะปกติ — เป็นสิ่งที่ผู้เรียนควรรู้ก่อน (ควรแก้การ์ด)
  if (isLeech(item)) {
    return (
      <span title={t("today.leechHint")} className={cn(badge, "bg-label-danger-background text-label-danger-foreground", className)}>
        <span aria-hidden className="h-1.5 w-1.5 rounded-pill bg-current" />
        {t("today.leech")}
      </span>
    )
  }
  const { label, tone } =
    status === "known"
      ? { label: t("today.statusKnown"), tone: "bg-label-success-background text-label-success-foreground" }
      : status === "learning"
        ? { label: t("today.statusLearning"), tone: "bg-label-warning-background text-label-warning-foreground" }
        : { label: t("today.statusNew"), tone: "bg-label-info-background text-label-info-foreground" }
  return (
    <span className={cn(badge, tone, className)}>
      <span aria-hidden className="h-1.5 w-1.5 rounded-pill bg-current" />
      {label}
    </span>
  )
}
