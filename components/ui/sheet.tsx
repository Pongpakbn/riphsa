"use client"

// Sheet — wrapper บาง ๆ บน Drawer ของ @pongpakbn/ui: มือถือ = bottom sheet, จอ lg ขึ้นไป = drawer ชิดขวา (เหมือนเดิม)
// @pongpakbn Drawer มี side เดียวต่อครั้ง จึงเลือก side ตาม media query (render เฉพาะตอนเปิด = อยู่ฝั่ง client เสมอ)
import { useSyncExternalStore, type ComponentProps } from "react"
import {
  Drawer,
  DrawerContent,
  ModalTitle as WdsDialogTitle,
  ModalDescription as WdsDialogDescription,
} from "@pongpakbn/ui"

const LG = "(min-width: 64rem)"

function useIsLg() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(LG)
      m.addEventListener("change", cb)
      return () => m.removeEventListener("change", cb)
    },
    () => window.matchMedia(LG).matches,
    () => false
  )
}

const Sheet = Drawer

function SheetContent(props: Omit<ComponentProps<typeof DrawerContent>, "side">) {
  const lg = useIsLg()
  return <DrawerContent side={lg ? "right" : "bottom"} {...props} />
}

const SheetTitle = WdsDialogTitle
const SheetDescription = WdsDialogDescription

export { Sheet, SheetContent, SheetDescription, SheetTitle }
