import * as React from "react"

import { cn } from "@/lib/utils"

function Card({
  className,
  size = "default",
  ...props
}: React.ComponentProps<"div"> & { size?: "default" | "sm" }) {
  return (
    <div
      data-slot="card"
      data-size={size}
      className={cn(
        // ขอบหมึก 25% — เดิม ring-foreground/10: การ์ดขาว (L1.0) บนกระดาษ (L0.985) แทบไม่มีเขต
        // พอไล่การ์ดบนพื้นกริดเลยหายทั้งหน้า; ใช้ border แทน ring เพื่อให้ hover ต่อยอดด้วย border-color ได้
        "group/card flex flex-col gap-(--card-spacing) overflow-hidden rounded-2xl border border-foreground/25 dark:border-white/15 bg-card py-(--card-spacing) text-sm text-card-foreground [--card-spacing:--spacing(6)] has-[>img:first-child]:pt-0 data-[size=sm]:[--card-spacing:--spacing(4)] *:[img:first-child]:rounded-t-xl *:[img:last-child]:rounded-b-xl",
        className
      )}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn("px-(--card-spacing)", className)}
      {...props}
    />
  )
}

export {
  Card,
  CardContent,
}
