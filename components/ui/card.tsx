// Card — wrapper บาง ๆ บน @pongpakbn/ui: สี/ขอบ/รัศมีมาจาก design system (card.* tokens)
// เก็บระบบ spacing เดิมของ riphsa (--card-spacing + size="sm") ไว้เพื่อไม่ต้องแก้ call site ทั้งหมด
import type { ComponentProps } from "react"
import { Card as WdsCard, CardContent as WdsCardContent } from "@pongpakbn/ui"

import { cn } from "@/lib/utils"

function Card({
  className,
  size = "default",
  ...props
}: ComponentProps<typeof WdsCard> & { size?: "default" | "sm" }) {
  return (
    <WdsCard
      variant="outlined"
      padding="none"
      data-size={size}
      className={cn(
        "group/card overflow-hidden gap-(--card-spacing) py-(--card-spacing) [--card-spacing:--spacing(6)] has-[>img:first-child]:pt-0 data-[size=sm]:[--card-spacing:--spacing(4)] *:[img:first-child]:rounded-t-xl *:[img:last-child]:rounded-b-xl",
        className
      )}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: ComponentProps<typeof WdsCardContent>) {
  return <WdsCardContent className={cn("gap-0 px-(--card-spacing)", className)} {...props} />
}

export { Card, CardContent }
