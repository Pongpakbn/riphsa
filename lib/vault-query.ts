// ตัวกรอง/เรียงลำดับ/แบ่งหน้าของคลัง — pure functions (เทสต์ได้แบบ node env)
// แยกจาก RiPhSaApp ให้เป็นส่วนที่ reuse ได้ — โครงเดียวใช้ทั้งประโยค/คำศัพท์ (ต่างกันแค่ selector)
// ชิ้นส่วน hook (state + render-time adjust) อยู่ที่ ./use-vault-query

import type { Level, Sentence, Vocab } from "@/lib/types"

// จำนวนรายการต่อหน้า (pagination) — กันรายการยาวจนเลื่อนไม่จบ
// 9 = กริด 3 คอลัมน์ (2xl) × 3 แถวเต็มพอดี (8 จะเหลือช่องว่าง 1 ช่องในแถวสุดท้าย)
// ใช้เป็นค่าเริ่มต้น: มือถือ/จอ < lg (หน้าเลื่อนตาม document ไม่ได้ล็อกสูง) และ render ก่อนวัดจอ
// บน desktop lg+ จะถูก pageSizeForViewport ปรับตามขนาดจอจริงแทน
export const PAGE_SIZE = 9

// ขนาดหน้าตามจอ — desktop lg+ คลังเป็น container ล็อกสูงเท่าจอแล้วเลื่อนภายใน (RiPhSaApp)
// จอใหญ่/สูงกว่าแล็ปท็อป 2xl มาตรฐานต้องได้แถวเพิ่ม ไม่งั้นเหลือที่ว่างว่างข้างล่างกริด
// (ค่าคงที่ด้านล่างผูกกับคลาสกริด grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 + lg:h-[calc(100dvh-3.5rem)]
// ถ้าเปลี่ยน breakpoint/โครงสร้างหน้า ต้องแก้ให้ตรงกัน)
const BREAK_LG = 1024
const BREAK_2XL = 1536
// ประมาณความสูง "แถว" = การ์ดที่สูงสุดในแถว + gap-3 แยกคลัง (ประโยคมีคำแปล + โน้ตยาวกว่าคำศัพท์)
// ตั้งสูงไว้นิดเพื่อให้ floor ไม่ดันแถวครึ่งๆ โผล่มาให้เลื่อน — ธรรมเนียม "เต็มพอดี ไม่เลื่อน" ของ 9 เดิม
const ROW_HEIGHT = { sentences: 240, vocab: 190 } as const
// ส่วนสูงที่ไม่ใช่พื้นที่การ์ด: header (h-14) + padding + แถบแท็บ/ตัวกรอง + pagination
// + ขอบบน/ล่างของแผง Inset Content และเส้นขอบแผง (2 × 8px + 2 × 1px บน lg+)
const CHROME_HEIGHT = 238
const MIN_ROWS = 3
const MAX_ROWS = 8

// จำนวนแถวที่ "เห็นครบทั้งแถว" ในกล่องรายการที่ล็อกสูง (desktop) — วัดจากของจริงใน RiPhSaApp
// available = ความสูงพื้นที่รายการ, rowHeight = แถวที่สูงที่สุดที่เคยเห็นที่ความกว้างนี้, frame = เส้นขอบบน+ล่างของกล่อง
// อย่างน้อย 1 แถวเสมอ (จอเตี้ยมาก) — ใช้แทนค่าประมาณ pageSizeForViewport เมื่อวัดได้
export function rowsThatFit(available: number, rowHeight: number, frame = 2): number {
  if (!(available > 0) || !(rowHeight > 0)) return 1
  return Math.max(1, Math.floor((available - frame) / rowHeight))
}

// pure function — คำนวณขนาดหน้าจาก viewport (เทสต์ได้; ตัววัดจอจริงอยู่ที่ use-vault-query)
// คืน cols × rows เสมอ = จำนวนต่อหน้าลงตัวกับจำนวนคอลัมน์ แถวสุดท้ายเต็มเสมอ
export function pageSizeForViewport(list: 'sentences' | 'vocab', width: number, height: number): number {
  if (width < BREAK_LG) return PAGE_SIZE
  const cols = width >= BREAK_2XL ? 3 : 2
  const rows = Math.min(MAX_ROWS, Math.max(MIN_ROWS, Math.floor((height - CHROME_HEIGHT) / ROW_HEIGHT[list])))
  return cols * rows
}

// โหมดเรียงลำดับที่รับได้ (guard ค่าจาก Select ที่เป็น string ก่อน cast)
export const SORT_MODES = ['newest', 'oldest', 'az', 'thai', 'level'] as const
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
export type SortKeys<T> = { createdAt: (t: T) => string; text: (t: T) => string; thai: (t: T) => string; level: (t: T) => Level | undefined }

// เรียงผลที่กรองแล้วตามโหมด — คืน array ใหม่เสมอ (sort บนสำเนา)
export function applySort<T>(items: T[], mode: SortMode, keys: SortKeys<T>): T[] {
  if (mode === 'newest') return sortStr(items, keys.createdAt, 'desc')
  if (mode === 'oldest') return sortStr(items, keys.createdAt, 'asc')
  if (mode === 'thai') return sortStr(items, keys.thai, 'asc')
  if (mode === 'level') {
    // ง่าย → ยาก: ระดับน้อยมาก่อน รายการที่ยังไม่ระบุระดับท้ายสุด ในระดับเดียวกันเรียงต่อด้วย az
    const arr = [...items]
    arr.sort((a, b) => {
      const byLevel = (keys.level(a) ?? 99) - (keys.level(b) ?? 99)
      if (byLevel !== 0) return byLevel
      return keys.text(a).localeCompare(keys.text(b), undefined, { sensitivity: 'base', numeric: true })
    })
    return arr
  }
  return sortStr(items, keys.text, 'asc')
}

// sort keys สำเร็จรูปของสองคลัง (createdAt ของข้อมูลเก่า = epoch ไปอยู่ท้ายสุดเวลาเรียงวันที่)
export const SENTENCE_SORT_KEYS: SortKeys<Sentence> = {
  createdAt: (s) => s.createdAt ?? '',
  text: (s) => s.sentence,
  thai: (s) => s.thai,
  level: (s) => s.level,
}
export const VOCAB_SORT_KEYS: SortKeys<Vocab> = {
  createdAt: (v) => v.createdAt ?? '',
  text: (v) => v.word,
  thai: (v) => v.thai,
  level: (v) => v.level,
}

// ตัวกรองที่ใช้อยู่ — q คือคำค้นที่ searchNorm แล้ว, activeTag = แท็กที่คลิกจาก chip การ์ด
// level = ระดับความยากที่เลือก (null = ทุกระดับ) — รายการที่ยังไม่ระบุระดับจะตกเมื่อเลือก 1/2/3
export type VaultFilters = { q: string; onlyFavorite: boolean; onlyToReview: boolean; activeTag: string | null; level: Level | null }

// ผ่านตัวกรองทั้งหมดหรือไม่ — q กับ haystack ต่างผ่าน searchNorm มาแล้วทั้งคู่ (includes ตรงๆ)
export function passesFilters(
  opts: { haystack: string; fav: boolean; toReview: boolean; tags: string[]; level: Level | undefined },
  filters: VaultFilters,
): boolean {
  const { q, onlyFavorite, onlyToReview, activeTag, level } = filters
  if (q && !opts.haystack.includes(q)) return false
  if (onlyFavorite && !opts.fav) return false
  if (onlyToReview && !opts.toReview) return false
  if (activeTag && !opts.tags.includes(activeTag)) return false
  if (level !== null && opts.level !== level) return false
  return true
}

// selector ที่ map รายการ → ข้อมูลที่ใช้กรอง (haystack จากดัชนีค้นหาที่ normalize ไว้ล่วงหน้า)
export type VaultItemSelectors<T> = {
  id: (t: T) => string
  haystack: (t: T) => string | undefined
  fav: (t: T) => boolean
  toReview: (t: T) => boolean
  tags: (t: T) => string[]
  level: (t: T) => Level | undefined
}

// กรอง + เรียงในก้าวเดียว — โครงเดียวใช้ทั้งสองคลัง ต่างกันแค่ selectors กับ sort keys
export function filterVaultList<T>(items: T[], sel: VaultItemSelectors<T>, filters: VaultFilters, sortMode: SortMode, sortKeys: SortKeys<T>): T[] {
  const filtered = items.filter((t) =>
    passesFilters(
      { haystack: sel.haystack(t) ?? '', fav: sel.fav(t), toReview: sel.toReview(t), tags: sel.tags(t), level: sel.level(t) },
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
