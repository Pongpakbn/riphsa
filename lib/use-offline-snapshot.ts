"use client"

// snapshot คลังของภาษาที่ดูอยู่ ลง localStorage — ไว้ใช้ตอน offline (เน็ตตายกลางบทสนทนา)
// และตอน DB ล่มขณะ online (seedFailed → RiPhSaApp เริ่มจาก snapshot แทนการ์ด error ตายๆ)
//
// ไม่พ่นคลังผ่าน useLocalStorage โดยตรง: optimistic mutation ทุกครั้งจะเขียนทันทีเปลืองเกินจำเป็น
// → เขียนแบบ debounce ~3 วิเมื่อคลังนิ่ง + flush ด่วนตอน pagehide/ซ่อนแท็บ (กันแท็บตายก่อน debounce จบ)
// อ่านคืนด้วย useBootSnapshot() พร้อม shape-guard — localStorage ถูกแก้เป็นของแปลกได้เสมอ

import { useEffect, useMemo } from "react"
import { useLocalStorage } from "@/lib/use-local-storage"
import type { LangData } from "@/lib/types"

export type OfflineSnapshot = { v: 1; langCode: string; savedAt: number; data: LangData }

const SNAPSHOT_KEY = "riphsa:offline-snapshot"
const DEBOUNCE_MS = 3_000

// shape-guard — localStorage ถูกแก้เป็นของแปลกได้เสมอ
function isUsableSnapshot(s: unknown, langCode?: string): s is OfflineSnapshot {
  const x = s as OfflineSnapshot | null
  if (!x || x.v !== 1 || typeof x.langCode !== "string" || typeof x.savedAt !== "number") return false
  if (!Array.isArray(x.data?.sentences) || !Array.isArray(x.data?.vocab)) return false
  if (langCode && x.langCode !== langCode) return false
  return true
}

// ล้าง snapshot ทิ้ง — ใช้ตอน logout (lib/clear-local-data.ts) กันเครื่องที่ใช้ร่วมกันเปิดคลังเก่าได้หลังออกจากระบบ
export function clearOfflineSnapshot() {
  if (typeof window === "undefined") return
  try {
    localStorage.removeItem(SNAPSHOT_KEY)
  } catch {
    /* ล้มเงียบๆ — ไม่ใช่ของสำคัญ */
  }
}

// อ่าน snapshot ตอน boot แบบ hydration-safe — server เห็น null ก่อน แล้ว browser ค่อยเห็นค่าจริง
// (ผ่าน useSyncExternalStore ของ useLocalStorage — ไม่ใช่ useState initializer ที่อ่านตอน hydration
// เพราะ server ไม่มีทางรู้ค่า → อ่านตรงๆ แล้วเป็น hydration mismatch แน่ใน case DB พังตอน SSR)
// เป็น "ค่าตอน boot" จริงๆ: writer เขียน raw โดยไม่ dispatch event เดียวกัน → hook ไม่ขยับหลัง mount
export function useBootSnapshot(langCode: string): OfflineSnapshot | null {
  const [stored] = useLocalStorage<unknown>(SNAPSHOT_KEY, null)
  return useMemo(
    // สำเนาเก่าอาจยังมีการ์ดคำศัพท์ — ทิ้งตอนอ่าน
    () => (isUsableSnapshot(stored, langCode) ? { ...stored, data: { ...stored.data, vocab: [] } } : null),
    [stored, langCode],
  )
}

function writeSnapshot(langCode: string, data: LangData) {
  try {
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify({ v: 1, langCode, savedAt: Date.now(), data }))
  } catch {
    /* quota เต็ม / โหมด private browsing — ล้มเงียบๆ snapshot ไม่ใช่ของสำคัญ */
  }
}

// hook: วางไว้ระดับบน (RiPhSaApp) ส่ง current corpus เข้ามา — เขียน snapshot เมื่อคลังหยุดนิ่ง
// enabled=false: ยังไม่มีคลังจริงในมือ (DB ล่มตอน render และไม่มี snapshot) — ห้ามเขียน ไม่งั้นคลังว่าง
// จะกลายเป็น "ฉบับบันทึกไว้" ทับ snapshot ดีของเดิม และรอบหน้าซ่อนการ์ด error ไว้หลังคลังว่าง
export function useOfflineSnapshot(current: LangData, activeCode: string, enabled = true) {
  // debounce: คลังเปลี่ยน (write/สลับภาษา) แล้วนิ่ง ~3 วิ ค่อยเขียน — ไม่ตามทุก optimistic mutation
  useEffect(() => {
    if (!enabled) return
    const t = setTimeout(() => writeSnapshot(activeCode, current), DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [current, activeCode, enabled])

  // flush ด่วนตอนปิดแท็บ/สลับแอป — ของใหม่สุดควรลงดิสก์ก่อนแท็บอาจตาย
  useEffect(() => {
    if (!enabled) return
    const flush = () => writeSnapshot(activeCode, current)
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush()
    }
    window.addEventListener("pagehide", flush)
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      window.removeEventListener("pagehide", flush)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [current, activeCode, enabled])
}
