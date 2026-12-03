// รูปธงประเทศ (SVG ในเครื่อง public/flags) — ใช้ <img> แทน emoji เพราะ Windows ไม่ render flag emoji เป็นภาพธง
// แยกเป็น component ของตัวเองเพื่อให้ RiPhSaApp และ EntryFormDialog ใช้ร่วมกันได้
// (decorative → alt="" + aria-hidden)
// สินทรัพย์ในเครื่อง (เดิมโหลดจาก flagcdn CDN): same-origin + SW cache-first (.svg)
// → ออฟไลน์ก็แสดงธงได้ และ runtime ไม่ยิง request ออกภายนอกเลย (สอดคล้อง next/font ใน layout.tsx)

import { cn } from "@/lib/utils"

export default function Flag({ cc, className }: { cc: string; className?: string }) {
  return (
    // ภาพ SVG เล็กสำหรับไอคอนธง — ใช้ <img> ตรง ๆ เพราะ next/image ไม่คุ้มสำหรับไอคอนเล็ก
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/flags/${cc}.svg`}
      alt=""
      aria-hidden
      loading="lazy"
      className={cn("inline-block h-3.5 w-auto rounded-control-sm object-cover align-middle", className)}
    />
  )
}
