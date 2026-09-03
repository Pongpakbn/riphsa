"use client"

import { useCallback, useEffect, useRef } from "react"

// อัตราเสียงช้าของ "อ่านออกเสียง" — ใช้ทั้ง gesture กดค้างบนการ์ด (ผ่าน useLongPress)
// และปุ่ม "0.7×" ในโหมดทบทวน — นิยามที่เดียว กันสองทางเหลื่อมความเร็วกัน
export const SLOW_SPEAK_RATE = 0.7

// ตรวจจับ "กดค้าง" บนปุ่ม — ใช้กับปุ่มอ่านออกเสียง: กดปกติ = เสียงปกติ, กดค้าง ~450ms = เสียงช้า (SLOW_SPEAK_RATE)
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

  // เคลียร์ timer ตอน unmount — กดค้างแล้วออกจากหน้า/ปิด dialog ก่อนครบเวลา ไม่ให้ callback ยิงใส่ component ที่ตายแล้ว
  useEffect(() => cancel, [cancel])

  return {
    onPointerDown: start,
    onPointerUp: cancel,
    onPointerLeave: cancel,
    didLongPress: () => fired.current,
  }
}
