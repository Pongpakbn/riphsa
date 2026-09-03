"use client"

import { useCallback, useRef, useSyncExternalStore } from 'react'

/**
 * เก็บ/อ่าน state ใน localStorage แบบ hydration-safe
 *
 * คืน [value, setValue] ใช้เหมือน useState ทุกประการ
 * (setValue รับค่าใหม่ หรือรับฟังก์ชัน (prev) => next ก็ได้)
 *
 * ทำไมต้องใช้ useSyncExternalStore ไม่ใช่ useState + useEffect?
 * - ฝั่งเซิร์ฟเวอร์ (SSR) ไม่มี localStorage → ถ้าอ่านตอน render แรกจะทำให้
 *   ผลลัพธ์ฝั่งเซิร์ฟเวอร์กับฝั่ง browser ต่างกัน = "hydration mismatch"
 * - useSyncExternalStore มี getServerSnapshot แยก ทำให้ render รอบแรกของ
 *   ทั้งสองฝั่งตรงกัน (ใช้ initialValue) ส่วนค่าจริงจาก localStorage
 *   จะถูกอ่านเฉพาะฝั่ง browser เท่านั้น
 */
export function useLocalStorage<T>(key: string, initialValue: T) {
  // cache ค่าที่อ่านได้: เก็บทั้ง string ดิบ + ค่าที่ parse แล้ว
  // เพื่อคืน "reference เดิม" เมื่อข้อมูลไม่เปลี่ยน
  // (ถ้า getSnapshot คืน object ใหม่ทุกครั้ง useSyncExternalStore จะ re-render ไม่รู้จบ)
  const cachedRaw = useRef<string | null>(null)
  const cachedValue = useRef<T>(initialValue)

  const getSnapshot = useCallback((): T => {
    try {
      const raw = window.localStorage.getItem(key)
      if (raw === null) return initialValue
      if (raw === cachedRaw.current) return cachedValue.current
      cachedRaw.current = raw
      cachedValue.current = JSON.parse(raw) as T
      return cachedValue.current
    } catch {
      return initialValue
    }
  }, [key, initialValue])

  // ฝั่งเซิร์ฟเวอร์คืน initialValue เสมอ → render รอบแรกตรงกับ browser (ที่ยังไม่ได้อ่านจริง)
  const getServerSnapshot = useCallback((): T => initialValue, [initialValue])

  const subscribe = useCallback((onChange: () => void) => {
    window.addEventListener('storage', onChange)
    return () => window.removeEventListener('storage', onChange)
  }, [])

  const value = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  const setValue = useCallback(
    (next: T | ((prev: T) => T)) => {
      const resolved =
        typeof next === 'function' ? (next as (p: T) => T)(getSnapshot()) : next
      const raw = JSON.stringify(resolved)
      try {
        window.localStorage.setItem(key, raw)
      } catch {
        // quota เต็ม / Safari private mode — ล้มเงียบๆ ตาม pattern writeSnapshot (ค่าไม่ถูกเก็บจริง)
        // และไม่ dispatch event เพื่อไม่ให้ snapshot ค้างเป็นค่าที่ไม่มีอยู่จริง
        return
      }
      // เหตุการณ์ storage ไม่เกิดในแท็บเดียวกัน → ต้อง dispatch เอง
      // เพื่อให้ useSyncExternalStore รับรู้และ re-render
      window.dispatchEvent(new StorageEvent('storage', { key, newValue: raw }))
    },
    [key, getSnapshot],
  )

  return [value, setValue] as const
}
