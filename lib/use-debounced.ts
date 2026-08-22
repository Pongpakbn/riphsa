"use client"

import { useEffect, useState } from 'react'

// debounce: คืนค่าที่ delay หน่วงไว้ — ใช้กับช่องค้นหา กัน filter รันทุก keystroke บนคลังใหญ่ (O(n) ต่อรอบ)
export function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(t)
  }, [value, delayMs])
  return debounced
}
