"use client"

import { clearOfflineSnapshot } from "@/lib/use-offline-snapshot"
import { clearCachedArticle } from "@/lib/article-cache"
import { clearChecks } from "@/lib/speaking-check-store"

// ล้าง "ของสำเนาคลัง" บนเครื่องนี้ตอน logout — logout ต้องล็อกข้อมูลจริง ไม่ใช่แค่ลบ cookie
// ของสำเนามี 3 ที่ (DB ต้นทางไม่เกี่ยว):
// 1. localStorage snapshot ของ lib/use-offline-snapshot.ts
// 2. localStorage บทความล่าสุดของ lib/article-cache.ts (บทความเป็นข้อมูลหลัง login)
// 3. Cache Storage ของ service worker — หน้า "/" ที่ SW เก็บไว้ตอน online มีคลังฝังมาใน RSC payload
//    (ให้ SW เป็นคนลบเองเพราะชื่อ cache/version เป็นของมัน — ส่ง message ไปแล้วรอ reply สั้นๆ กันแท็บตายก่อนลบเสร็จ)
export async function clearLocalCorpus(): Promise<void> {
  clearOfflineSnapshot()
  clearCachedArticle()
  await clearChecks().catch(() => {}) // เสียงบันทึกของผู้ใช้ — logout แล้วต้องไม่เหลือบนเครื่อง
  try {
    const reg = await navigator.serviceWorker?.ready
    const sw = navigator.serviceWorker?.controller ?? reg?.active
    if (!sw) return
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 2_000) // SW ไม่ตอบใน 2 วิ → ปล่อยผ่าน ไม่หน่วง logout
      const ch = new MessageChannel()
      ch.port1.onmessage = () => {
        clearTimeout(timer)
        resolve()
      }
      sw.postMessage({ type: "riphsa:clear-caches" }, [ch.port2])
    })
  } catch {
    /* ไม่มี SW / คุยไม่ได้ — logout ต้องไม่พังเพราะอันนี้ */
  }
}
