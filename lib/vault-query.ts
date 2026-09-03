// ตัวกรอง/เรียงลำดับ/แบ่งหน้าของคลัง — pure functions (เทสต์ได้แบบ node env)
// แยกจาก RiPhSaApp ให้เป็นส่วนที่ reuse ได้ — โครงเดียวใช้ทั้งประโยค/คำศัพท์ (ต่างกันแค่ selector)
// ชิ้นส่วน hook (state + render-time adjust) อยู่ที่ ./use-vault-query

import type { Sentence, Vocab } from "@/lib/types"

// จำนวนรายการต่อหน้า (pagination) — กันรายการยาวจนเลื่อนไม่จบ
export const PAGE_SIZE = 8

// โหมดเรียงลำดับที่รับได้ (guard ค่าจาก Select ที่เป็น string ก่อน cast)
export const SORT_MODES = ['newest', 'oldest', 'az', 'thai'] as const
export type SortMode = (typeof SORT_MODES)[number]

// เรียง array ตาม key สตริง + ทิศทาง (locale-aware, numeric) — คืน array ใหม่ ไม่แก้ของเดิม
function sortStr<T>(items: T[], key: (t: T) => string, dir: 'asc' | 'desc'): T[] {
  const arr = [...items]
  arr.sort((a, b) => {
    const c = key(a).localeCompare(key(b), undefined, { sensitivity: 'base', numeric: true })
    return dir === 'asc' ? c : -c
  })
  return arr
}

// key ของแต่ละโหมดเรียง — โครงเดียวใช้ทั้งประโยค/คำศัพท์
export type SortKeys<T> = { createdAt: (t: T) => string; text: (t: T) => string; thai: (t: T) => string }

// เรียงผลที่กรองแล้วตามโหมด — คืน array ใหม่เสมอ (sort บนสำเนา)
export function applySort<T>(items: T[], mode: SortMode, keys: SortKeys<T>): T[] {
  if (mode === 'newest') return sortStr(items, keys.createdAt, 'desc')
  if (mode === 'oldest') return sortStr(items, keys.createdAt, 'asc')
  if (mode === 'thai') return sortStr(items, keys.thai, 'asc')
  return sortStr(items, keys.text, 'asc')
}

// sort keys สำเร็จรูปของสองคลัง (createdAt ของข้อมูลเก่า = epoch ไปอยู่ท้ายสุดเวลาเรียงวันที่)
export const SENTENCE_SORT_KEYS: SortKeys<Sentence> = {
  createdAt: (s) => s.createdAt ?? '',
  text: (s) => s.sentence,
  thai: (s) => s.thai,
}
export const VOCAB_SORT_KEYS: SortKeys<Vocab> = {
  createdAt: (v) => v.createdAt ?? '',
  text: (v) => v.word,
  thai: (v) => v.thai,
}

// ตัวกรองที่ใช้อยู่ — q คือคำค้นที่ searchNorm แล้ว, activeTag = แท็กที่คลิกจาก chip การ์ด
export type VaultFilters = { q: string; onlyFavorite: boolean; onlyToReview: boolean; activeTag: string | null }

// ผ่านตัวกรองทั้งหมดหรือไม่ — q กับ haystack ต่างผ่าน searchNorm มาแล้วทั้งคู่ (includes ตรงๆ)
export function passesFilters(
  opts: { haystack: string; fav: boolean; toReview: boolean; tags: string[] },
  filters: VaultFilters,
): boolean {
  const { q, onlyFavorite, onlyToReview, activeTag } = filters
  if (q && !opts.haystack.includes(q)) return false
  if (onlyFavorite && !opts.fav) return false
  if (onlyToReview && !opts.toReview) return false
  if (activeTag && !opts.tags.includes(activeTag)) return false
  return true
}

// selector ที่ map รายการ → ข้อมูลที่ใช้กรอง (haystack จากดัชนีค้นหาที่ normalize ไว้ล่วงหน้า)
export type VaultItemSelectors<T> = {
  id: (t: T) => string
  haystack: (t: T) => string | undefined
  fav: (t: T) => boolean
  toReview: (t: T) => boolean
  tags: (t: T) => string[]
}

// กรอง + เรียงในก้าวเดียว — โครงเดียวใช้ทั้งสองคลัง ต่างกันแค่ selectors กับ sort keys
export function filterVaultList<T>(items: T[], sel: VaultItemSelectors<T>, filters: VaultFilters, sortMode: SortMode, sortKeys: SortKeys<T>): T[] {
  const filtered = items.filter((t) =>
    passesFilters(
      { haystack: sel.haystack(t) ?? '', fav: sel.fav(t), toReview: sel.toReview(t), tags: sel.tags(t) },
      filters,
    ),
  )
  return applySort(filtered, sortMode, sortKeys)
}

// แบ่งหน้าจากรายการที่กรองแล้ว — clamp เลขหน้าไว้ในขอบเขตจริง กัน edge case ตอนกรองแบบ real-time
// (หน้าเกินจริงเช่นกรองจนเหลือ 1 หน้า → กลับไปหน้าสุดท้ายที่มีอยู่ / คลังว่างก็ยังมี "หน้า 1")
export function paginate<T>(items: T[], page: number, pageSize = PAGE_SIZE): { pageCount: number; current: number; slice: T[] } {
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize))
  // NaN/Infinity/ทศนิยม/ติดลบ → กลับหน้า 1 (เดิม clamp แค่ขอบบน — หน้า 0 หรือ NaN จะ slice ออกมาเป็นหน้าเปล่า)
  const safePage = Number.isFinite(page) ? Math.trunc(Math.max(page, 1)) : 1
  const clampedPage = Math.min(safePage, pageCount)
  return { pageCount, current: clampedPage, slice: items.slice((clampedPage - 1) * pageSize, clampedPage * pageSize) }
}
