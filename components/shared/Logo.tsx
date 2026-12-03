// โลโก้แมวขาวคาบการ์ดตัว R (วาดมือ ลงสี) — ใช้ร่วมกันใน AppNav และหน้า login
// วางบนกล่องสีขาว rounded-md เสมอ ทั้งโหมดสว่างและมืด (surface-card ตอนสว่าง · surface-inverse ตอนมืด ทั้งคู่เกือบขาวใน mono) → ภาพเดียว ไม่ต้องสลับไฟล์ตอนเปลี่ยนโหมด จึงไม่กะพริบ
// (โหมดสว่าง กล่องขาวกลืนไปกับพื้น · โหมดมืด เป็นกล่องขาวมุมมนที่มีแมวอยู่ข้างใน)
// asset เล็ก same-origin ที่ SW precache + cache-first อยู่แล้ว → ใช้ <img> ตรง ๆ (next/image ไม่คุ้ม เหมือน Flag)

import { cn } from "@/lib/utils"

export default function Logo({ alt = "", size, className }: { alt?: string; size: number; className?: string }) {
  return (
    <span
      // wds-allow: padding scales with the logo size (8% of the box), which no spacing token can express
      className={cn("inline-flex shrink-0 items-center justify-center rounded-md bg-surface-card p-[8%] dark:bg-surface-inverse", className)}
      style={{ width: size, height: size }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt={alt} width={size} height={size} className="size-full" />
    </span>
  )
}
