// รูปธงประเทศจาก CDN (flagcdn) — ใช้ <img> แทน emoji เพราะ Windows ไม่ render flag emoji เป็นภาพธง
// แยกเป็น component ของตัวเองเพื่อให้ RiPhSaApp และ EntryFormDialog ใช้ร่วมกันได้
// (decorative → alt="" + aria-hidden)

import { cn } from "@/lib/utils"

export default function Flag({ cc, className }: { cc: string; className?: string }) {
  return (
    // ภาพ SVG เล็กจาก CDN สำหรับไอคอนธง — ใช้ <img> ตรง ๆ เพราะ next/image ต้อง config remotePatterns + dangerouslyAllowSVG ซึ่งไม่คุ้มสำหรับไอคอนเล็ก
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://flagcdn.com/${cc}.svg`}
      alt=""
      aria-hidden
      loading="lazy"
      className={cn("inline-block h-3.5 w-auto rounded-[3px] object-cover align-middle", className)}
    />
  )
}
