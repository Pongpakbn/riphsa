"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/shared/I18nProvider"
import { X } from "lucide-react"

// Sheet — ใช้ primitive Dialog ตัวเดียวกับ ui/dialog.tsx (base-ui) แต่ anchor ขอบจอแทนกลางจอ:
// มือถือ = bottom sheet เลื่อนขึ้นจากล่าง (โซนนิ้ว ใกล้คีย์บอร์ด) / lg ขึ้นไป = drawer ออกจากขวา
// สลับด้านด้วย responsive class ชุดเดียวบน popup ตัวเดียว (ไม่ต้อง render สอง instance)
// → backdrop / focus trap / Esc / scroll-lock ได้มาตรฐานเดียวกับ dialog อื่นทั้งแอป

function Sheet({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="sheet" {...props} />
}

function SheetContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean
}) {
  const { t } = useI18n()
  return (
    <DialogPrimitive.Portal data-slot="sheet-portal">
      {/* backdrop เดียวกับ dialog — fade ล้วน (ตัว sheet เลื่อนเข้า-ออกเอง) */}
      <DialogPrimitive.Backdrop
        data-slot="sheet-overlay"
        className="fixed inset-0 isolate z-50 bg-black/80 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"
      />
      <DialogPrimitive.Popup
        data-slot="sheet-content"
        className={cn(
          // มือถือ: bottom sheet เต็มความกว้าง โค้งบน สูงสุด 85% จอ
          // (slide-in-from-bottom ไม่ใส่ค่า = 100% — พอดีขอบล่างจอ ไม่ต้องใช้ arbitrary value)
          "fixed inset-x-0 bottom-0 z-50 grid max-h-[85dvh] gap-4 overflow-y-auto rounded-t-2xl bg-popover p-4 text-sm text-popover-foreground ring-1 ring-foreground/25 dark:ring-white/15 duration-100 outline-none",
          "data-open:animate-in data-open:fade-in-0 data-open:slide-in-from-bottom data-closed:animate-out data-closed:fade-out-0 data-closed:slide-out-to-bottom",
          // lg: drawer ออกจากขวา กว้าง 24rem โค้งซ้าย สูงเต็มจอ
          // (เคลียร์ translate แกน y ด้วยค่า 0 ก่อน ไม่งั้น slide ของ bottom ติดมาด้วยกลายเป็นเฉียง)
          "lg:inset-x-auto lg:inset-y-0 lg:right-0 lg:w-96 lg:max-h-none lg:rounded-none lg:rounded-l-2xl",
          "lg:data-open:slide-in-from-bottom-0 lg:data-open:slide-in-from-right lg:data-closed:slide-out-to-bottom-0 lg:data-closed:slide-out-to-right",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="sheet-close"
            render={
              <Button
                variant="ghost"
                className="absolute top-3 right-3"
                size="icon-sm"
              />
            }
          >
            <X />
            <span className="sr-only">{t("common.close")}</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  )
}

function SheetTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="sheet-title"
      className={cn("font-heading text-base leading-none font-medium", className)}
      {...props}
    />
  )
}

function SheetDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export { Sheet, SheetContent, SheetDescription, SheetTitle }
