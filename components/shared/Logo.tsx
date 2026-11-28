// โลโก้การ์ด 3 ใบ (วาดมือ mono) — ใช้ร่วมกันใน AppNav, RiPhSaApp (header มือถือ) และหน้า login
// ธีมมืดใช้ไฟล์แยก /logo-dark.png เพราะการ์ดหมึกทึบใบหลังจะกลืนไปกับพื้นมืด
// asset เล็ก same-origin ที่ SW precache + cache-first อยู่แล้ว → ใช้ <img> ตรง ๆ (next/image ไม่คุ้ม เหมือน Flag)

import { cn } from "@/lib/utils"

export default function Logo({ alt = "", width, height, className }: { alt?: string; width: number; height: number; className?: string }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt={alt} width={width} height={height} className={cn("dark:hidden", className)} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo-dark.png" alt={alt} width={width} height={height} className={cn("hidden dark:block", className)} />
    </>
  )
}
