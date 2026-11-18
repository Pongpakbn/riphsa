"use client"

// มือถือ (เท่านั้น — desktop เลย์เอาต์ lock ความสูง ไม่มี window scroll): ซ่อน header ตอนเลื่อนลง
// คืนพื้นที่อ่านเต็มจอ แล้วโผล่กลับทันทีเมื่อเลื่อนขึ้น — search ยังเข้าถึงง่าย เพราะ
// "อยากค้น = เลื่อนขึ้น" เป็น gesture ธรรมชาติอยู่แล้ว (เดิม sticky 2 บรรทัดกิน ~110px ตลอดเวลา)
// กันสั่นด้วย dead-zone 8px + rAF throttle; ใกล้ขอบบน (< 80px) โชว์เสมอ
// กำลังพิมพ์ใน header (โฟกัสช่องค้น/ไมค์) → ไม่ซ่อน กัน header หายกลางพิมพ์

import { useEffect, useState } from 'react'

const TOP_ZONE_PX = 80
const DEAD_ZONE_PX = 8

export function useHideOnScroll(): boolean {
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    let lastY = window.scrollY
    let ticking = false
    const onScroll = () => {
      if (ticking) return
      ticking = true
      window.requestAnimationFrame(() => {
        ticking = false
        const y = window.scrollY
        const focusInHeader = !!document.activeElement?.closest?.('header')
        if (y < TOP_ZONE_PX || y < lastY - DEAD_ZONE_PX || (y > lastY + DEAD_ZONE_PX && !focusInHeader)) {
          const hide = y >= TOP_ZONE_PX && y > lastY + DEAD_ZONE_PX
          setHidden((prev) => (prev === hide ? prev : hide))
        }
        lastY = y
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return hidden
}
