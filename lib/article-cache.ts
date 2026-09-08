// cache บทความรายวันลง localStorage — ให้อ่านต่อได้ตอนออฟไลน์/DB ล่ม (ตาม pattern use-offline-snapshot)
// เก็บ "เรื่องล่าสุดที่โหลดสำเร็จ" เรื่องเดียวต่อ key เดียว: client คำนวณ "วันนี้" ตามเวลา Bangkok
// ไม่ได้แน่ (server เท่านั้นที่รู้) — จึงโชว์ date จริงของเรื่องที่เก็บไว้ ซื่อกว่าเดาวันตอน hydrate
// logic ล้วน แยกจาก component เพื่อเทสต์ได้ (จับคู่กับ lib/article-cache.test.ts)

import type { Article } from "@/lib/types"

export type CachedArticle = { v: 1; lang: string; date: string; savedAt: number; article: Article }

const ARTICLE_CACHE_KEY = "riphsa:article-cache"

// shape-guard — cache ที่เสีย/เขียนจากรุ่นอื่น ต้องปฏิเสธเงียบๆ ไม่ให้พังหน้าอ่าน
export function isUsableCachedArticle(x: unknown, lang?: string): x is CachedArticle {
  if (!x || typeof x !== "object") return false
  const c = x as Record<string, unknown>
  if (c.v !== 1) return false
  if (typeof c.lang !== "string" || typeof c.date !== "string" || typeof c.savedAt !== "number") return false
  if (lang !== undefined && c.lang !== lang) return false
  const a = c.article
  if (!a || typeof a !== "object") return false
  const art = a as Record<string, unknown>
  if (typeof art.title !== "string" || !art.title) return false
  if (!Array.isArray(art.paragraphs) || !art.paragraphs.every((p) => typeof p === "string")) return false
  // บทสนทนารุ่นใหม่เก็บ turns แทนย่อหน้า (paragraphs ว่างได้) — มี turns ต้องเป็นรูป {speaker, text} ครบ
  const turns = art.turns
  const hasValidTurns =
    Array.isArray(turns) &&
    turns.length > 0 &&
    turns.every((t) => {
      if (!t || typeof t !== "object") return false
      const turn = t as Record<string, unknown>
      return typeof turn.speaker === "string" && typeof turn.text === "string" && turn.text.length > 0
    })
  if (turns !== undefined && !hasValidTurns) return false
  // ไม่มีเนื้อเลย (ทั้งย่อหน้าและบทพูด) — cache เสีย ปฏิเสธ
  if ((art.paragraphs as string[]).length === 0 && !hasValidTurns) return false
  if (
    !Array.isArray(art.keyVocab) ||
    !art.keyVocab.every((k) => {
      if (!k || typeof k !== "object") return false
      const kv = k as Record<string, unknown>
      return typeof kv.word === "string" && typeof kv.thai === "string"
    })
  ) {
    return false
  }
  return true
}

export function readCachedArticle(lang: string): CachedArticle | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(ARTICLE_CACHE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isUsableCachedArticle(parsed, lang) ? parsed : null
  } catch {
    return null
  }
}

export function writeCachedArticle(article: Article, lang: string): void {
  if (typeof window === "undefined") return
  try {
    const payload: CachedArticle = { v: 1, lang, date: article.date, savedAt: Date.now(), article }
    window.localStorage.setItem(ARTICLE_CACHE_KEY, JSON.stringify(payload))
  } catch {
    /* quota เต็ม — ล้มเงียบๆ cache ไม่ใช่ critical */
  }
}

// logout → ล้างฉบับที่เก็บไว้ (บทความเป็นข้อมูลหลัง login — เรียกจาก lib/clear-local-data.ts)
export function clearCachedArticle(): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.removeItem(ARTICLE_CACHE_KEY)
  } catch {
    /* ล้มเงียบๆ */
  }
}
