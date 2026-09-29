import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"

import { cn } from "@/lib/utils"

function Input({
  className,
  type,
  variant = "default",
  ...props
}: React.ComponentProps<"input"> & {
  // onDark: field บนพื้นมืดถาวร (เช่น header bg-zinc-900 ที่ไม่สลับตาม theme) — กระจกขาวจางแทนพื้น token
  variant?: "default" | "onDark"
}) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      data-variant={variant}
      className={cn(
        // ขอบหมึก 25% (light) — border-input L0.90 จางจน field หายไปบนกระดาษ, dark คงขอบเดิม
        "h-9 w-full min-w-0 rounded-4xl border border-foreground/25 bg-input/30 dark:border-input px-3 py-1 text-base transition-colors outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/20 md:text-sm dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        variant === "onDark" &&
          "border-white/15 bg-white/10 text-zinc-100 placeholder:text-zinc-400 focus-visible:border-white/30 focus-visible:ring-white/20",
        className
      )}
      {...props}
    />
  )
}

export { Input }
