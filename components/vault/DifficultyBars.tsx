// แท่งระดับความยาก 1–3 (ตาม mockup) — ไม่มีข้อมูลระดับ = ไม่แสดง (ไม่เดา)
// ข้อความอ่านออกเสียงผ่าน title/aria-label ("ระดับ n") ไม่พึ่งแท่งสีอย่างเดียว

import type { Level } from "@/lib/types"
import { cn } from "@/lib/utils"

export default function DifficultyBars({ level, label, className }: { level?: Level; label: string; className?: string }) {
  if (!level) return null
  return (
    <span role="img" aria-label={label} title={label} className={cn("inline-flex gap-[3px]", className)}>
      {[1, 2, 3].map((n) => (
        <i key={n} aria-hidden className={cn("h-3.5 w-1.5 rounded-[2px]", n <= level ? "bg-text-primary" : "bg-border-default")} />
      ))}
    </span>
  )
}
