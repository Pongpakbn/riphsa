"use client"

import { useCallback, useRef } from "react"

// ตรวจจับ "กดค้าง" บนปุ่ม — ใช้กับปุ่มอ่านออกเสียง: กดปกติ = เสียงปกติ, กดค้าง ~450ms = เสียงช้า (0.7×)
// คืน pointer handlers + didLongPress() ใช้ใน onClick เพื่อกัน click ซ้ำหลัง long-press ทำงานแล้ว
export function useLongPress(onLongPress: () => void, ms = 450) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const fired = useRef(false)

  const start = useCallback(() => {
    fired.current = false
    timer.current = setTimeout(() => {
      fired.current = true
      onLongPress()
    }, ms)
  }, [onLongPress, ms])

  const cancel = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = null
    }
  }, [])

  return {
    onPointerDown: start,
    onPointerUp: cancel,
    onPointerLeave: cancel,
    didLongPress: () => fired.current,
  }
}
