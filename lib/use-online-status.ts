"use client"

// สถานะออนไลน์แบบ hydration-safe — useSyncExternalStore (server snapshot = true
// ตามแบบแผนเดียวกับ lib/use-local-storage.ts)
//
// นอกจาก navigator.onLine ยังมี "effectively offline": browser บอก online ได้ทั้งที่เน็ตตาย
// (ต่อ wifi ไว้แต่ไม่มีสัญญาณจริง / lie-fi) → เมื่อ Server Action พังด้วยเหตุผล network
// ให้ latch ไว้ จนกว่าจะได้ event online หรือ action สำเร็จ (markOnline) ถึงเคลียร์

import { useCallback, useSyncExternalStore } from "react"

let effectiveOffline = false
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((l) => l())
}

// action พังแบบ network (ไม่ใช่ validation/business error) → ถือว่าออฟไลน์จนพบหลักฐานว่ากลับมา
export function markEffectivelyOffline() {
  if (effectiveOffline) return
  effectiveOffline = true
  emit()
}

// ได้ event online หรือ action สำเร็จ → เคลียร์ latch
export function markOnline() {
  if (!effectiveOffline) return
  effectiveOffline = false
  emit()
}

export function useOnlineStatus(): boolean {
  const subscribe = useCallback((onChange: () => void) => {
    const onOnline = () => {
      markOnline() // เครือข่ายกลับมาจริงตาม browser → เคลียร์ latch ด้วย
      onChange()
    }
    const onOffline = () => onChange()
    listeners.add(onChange)
    window.addEventListener("online", onOnline)
    window.addEventListener("offline", onOffline)
    return () => {
      listeners.delete(onChange)
      window.removeEventListener("online", onOnline)
      window.removeEventListener("offline", onOffline)
    }
  }, [])
  const getSnapshot = useCallback(() => navigator.onLine && !effectiveOffline, [])
  const getServerSnapshot = useCallback(() => true, [])
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
