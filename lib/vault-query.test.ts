import { describe, it, expect } from 'vitest'
import {
  rowsThatFit,
  PAGE_SIZE,
  SORT_MODES,
  applySort,
  passesFilters,
  filterVaultList,
  paginate,
  pageSizeForViewport,
  SENTENCE_SORT_KEYS,
  type VaultFilters,
} from '@/lib/vault-query'
import type { Sentence } from '@/lib/types'

const NO_FILTERS: VaultFilters = { q: '', onlyFavorite: false, onlyToReview: false, activeTag: null, level: null }

const s = (over: Partial<Sentence>): Sentence => ({
  id: 'x', sentence: '', thai: '', note: '', category: 'daily', ...over,
})

describe('SORT_MODES / applySort', () => {
  const items = [
    s({ id: '1', sentence: 'banana', thai: 'กล้วย', createdAt: '2024-01-03T00:00:00.000Z' }),
    s({ id: '2', sentence: 'Apple', thai: 'แอปเปิล', createdAt: '2024-01-01T00:00:00.000Z' }),
    s({ id: '3', sentence: 'cherry', thai: 'เชอร์รี่', createdAt: '2024-01-02T00:00:00.000Z' }),
  ]

  it('newest = ใหม่สุดก่อน (createdAt desc)', () => {
    expect(applySort(items, 'newest', SENTENCE_SORT_KEYS).map((x) => x.id)).toEqual(['1', '3', '2'])
  })

  it('oldest = เก่าสุดก่อน', () => {
    expect(applySort(items, 'oldest', SENTENCE_SORT_KEYS).map((x) => x.id)).toEqual(['2', '3', '1'])
  })

  it('az เรียงตามตัวอักษรไม่สนตัวพิมพ์ใหญ่-เล็ก (sensitivity base)', () => {
    expect(applySort(items, 'az', SENTENCE_SORT_KEYS).map((x) => x.id)).toEqual(['2', '1', '3'])
  })

  it('thai เรียงตามพจนานุกรม (สระหน้า เ/แ ย้ายไปเทียบพยัญชนะถัดไป: ก < ช < อ)', () => {
    expect(applySort(items, 'thai', SENTENCE_SORT_KEYS).map((x) => x.id)).toEqual(['1', '3', '2'])
  })

  it('เรียงแบบ numeric — a2 มาก่อน a10', () => {
    const nums = [
      s({ id: '1', sentence: 'a10' }),
      s({ id: '2', sentence: 'a2' }),
    ]
    expect(applySort(nums, 'az', SENTENCE_SORT_KEYS).map((x) => x.id)).toEqual(['2', '1'])
  })

  it('คืน array ใหม่ ไม่แก้ของเดิม', () => {
    const arr = [s({ id: '1', sentence: 'b' }), s({ id: '2', sentence: 'a' })]
    applySort(arr, 'az', SENTENCE_SORT_KEYS)
    expect(arr.map((x) => x.id)).toEqual(['1', '2'])
  })

  it('SORT_MODES ครบ 5 โหมด (guard ค่าจาก Select)', () => {
    expect(SORT_MODES).toEqual(['newest', 'oldest', 'az', 'thai', 'level'])
  })

  it('level = ง่าย → ยาก โดยรายการที่ยังไม่ระบุระดับอยู่ท้ายสุด (ในระดับเดียวกันเรียง az)', () => {
    const lv = [
      s({ id: '1', sentence: 'zebra', level: undefined }),
      s({ id: '2', sentence: 'banana', level: 3 }),
      s({ id: '3', sentence: 'apple', level: 3 }),
      s({ id: '4', sentence: 'long sentence here', level: 1 }),
    ]
    expect(applySort(lv, 'level', SENTENCE_SORT_KEYS).map((x) => x.id)).toEqual(['4', '3', '2', '1'])
  })
})

describe('passesFilters', () => {
  const opts = { haystack: 'hello there\nสวัสดี', fav: true, toReview: false, tags: ['movie-quote'], level: 2 as const }

  it('ไม่มีตัวกรอง → ผ่านทุกอย่าง', () => {
    expect(passesFilters(opts, NO_FILTERS)).toBe(true)
  })

  it('q ต้องอยู่ใน haystack (ค้นข้าม field ได้เพราะ haystack ต่อกันแล้ว)', () => {
    expect(passesFilters(opts, { ...NO_FILTERS, q: 'hello' })).toBe(true)
    expect(passesFilters(opts, { ...NO_FILTERS, q: 'สวัสดี' })).toBe(true)
    expect(passesFilters(opts, { ...NO_FILTERS, q: 'goodbye' })).toBe(false)
  })

  it('onlyFavorite / onlyToReview', () => {
    expect(passesFilters(opts, { ...NO_FILTERS, onlyFavorite: true })).toBe(true)
    expect(passesFilters(opts, { ...NO_FILTERS, onlyToReview: true })).toBe(false)
  })

  it('activeTag ต้องมีใน tags', () => {
    expect(passesFilters(opts, { ...NO_FILTERS, activeTag: 'movie-quote' })).toBe(true)
    expect(passesFilters(opts, { ...NO_FILTERS, activeTag: 'reading' })).toBe(false)
  })

  it('level ต้องตรงกับที่เลือก — undefined (ยังไม่ระบุ) ตกทุกกรณีที่เลือก 1/2/3', () => {
    expect(passesFilters(opts, { ...NO_FILTERS, level: 2 })).toBe(true)
    expect(passesFilters(opts, { ...NO_FILTERS, level: 1 })).toBe(false)
    expect(passesFilters({ ...opts, level: undefined }, { ...NO_FILTERS, level: 2 })).toBe(false)
    expect(passesFilters({ ...opts, level: undefined }, { ...NO_FILTERS, level: null })).toBe(true)
  })
})

describe('filterVaultList', () => {
  const items = [
    s({ id: '1', sentence: 'Hello there', thai: 'สวัสดี', tags: ['movie-quote'], favorite: true }),
    s({ id: '2', sentence: 'Good morning', thai: 'อรุณสวัสดิ์', tags: [] }),
    s({ id: '3', sentence: 'Good night', thai: 'ราตรีสวัสดิ์', tags: ['daily'] }),
  ]
  // haystack เลียนแบบดัชนีจริง: normalize แล้วต่อกัน อาจ undefined ถ้าไม่มีในดัชนี
  const sel = {
    id: (t: Sentence) => t.id,
    haystack: (t: Sentence) => (t.id === '2' ? undefined : `${t.sentence}\n${t.thai}`.toLowerCase()),
    fav: (t: Sentence) => t.favorite ?? false,
    toReview: (t: Sentence) => t.toReview ?? false,
    tags: (t: Sentence) => t.tags ?? [],
    level: (t: Sentence) => t.level,
  }

  it('กรองด้วย q + เรียงต่อในก้าวเดียว (รายการที่ไม่มีในดัชนี → haystack ว่าง → ไม่ match q)', () => {
    const out = filterVaultList(items, sel, { ...NO_FILTERS, q: 'good' }, 'az', SENTENCE_SORT_KEYS)
    expect(out.map((t) => t.id)).toEqual(['3'])
  })

  it('กรองตามแท็ก + favorite พร้อมกันได้', () => {
    const out = filterVaultList(items, sel, { ...NO_FILTERS, onlyFavorite: true, activeTag: 'movie-quote' }, 'newest', SENTENCE_SORT_KEYS)
    expect(out.map((t) => t.id)).toEqual(['1'])
  })

  it('กรองตามระดับ + คำค้นร่วมกันได้', () => {
    const lv = [
      s({ id: '1', sentence: 'Hello there', level: 1 }),
      s({ id: '2', sentence: 'Hello again my dear friend', level: 3 }),
    ]
    const out = filterVaultList(lv, sel, { ...NO_FILTERS, q: 'hello', level: 1 }, 'az', SENTENCE_SORT_KEYS)
    expect(out.map((t) => t.id)).toEqual(['1'])
  })
})

describe('paginate', () => {
  const items = Array.from({ length: PAGE_SIZE * 2 + 3 }, (_, i) => i) // 19 รายการ = 3 หน้า

  it('แบ่งตาม PAGE_SIZE และหน้าสุดท้ายเป็นเศษ', () => {
    expect(paginate(items, 1).slice).toHaveLength(PAGE_SIZE)
    expect(paginate(items, 3).slice).toHaveLength(3)
    expect(paginate(items, 1).pageCount).toBe(3)
  })

  it('clamp เลขหน้าที่เกินจริง (กรองแล้วหน้าหาย → กลับหน้าสุดท้าย)', () => {
    const p = paginate(items.slice(0, 3), 5) // เหลือ 3 รายการ = 1 หน้า แต่ยืนหน้า 5 อยู่
    expect(p.current).toBe(1)
    expect(p.slice).toHaveLength(3)
  })

  it('คลังว่างก็ยังมีหน้า 1 (pageCount ต่ำสุด = 1)', () => {
    expect(paginate([], 1)).toEqual({ pageCount: 1, current: 1, slice: [] })
  })

  it('หน้า 0 / ติดลบ / NaN / Infinity → กลับหน้า 1 (เดิม clamp แค่ขอบบน จะ slice ออกมาเป็นหน้าเปล่า)', () => {
    for (const bad of [0, -3, Number.NaN, Number.POSITIVE_INFINITY]) {
      const p = paginate(items, bad)
      expect(p.current).toBe(1)
      expect(p.slice).toEqual(items.slice(0, PAGE_SIZE))
    }
  })

  it('ทศนิยมปัดทิ้ง (2.9 = หน้า 2)', () => {
    expect(paginate(items, 2.9).current).toBe(2)
    expect(paginate(items, 2.9).slice).toEqual(paginate(items, 2).slice)
  })
})

describe('pageSizeForViewport', () => {
  it('จอ < lg (มือถือ/แท็บเล็ต) ใช้ PAGE_SIZE ตามเดิม — หน้าเลื่อนตาม document ไม่ได้ล็อกสูง', () => {
    expect(pageSizeForViewport('sentences', 390, 844)).toBe(PAGE_SIZE)
    expect(pageSizeForViewport('vocab', 900, 1200)).toBe(PAGE_SIZE)
  })

  it('จอ 2xl แล็ปท็อปมาตรฐาน 1920×1080 ได้ 9 เท่าเดิม (3 คอลัมน์ × 3 แถวเต็มพอดี)', () => {
    expect(pageSizeForViewport('sentences', 1920, 1080)).toBe(9)
  })

  it('จอใหญ่กว่าได้แถวเพิ่ม — 2560×1440 = 5 แถว, 4K = ติดเพดาน 8 แถว', () => {
    expect(pageSizeForViewport('sentences', 2560, 1440)).toBe(15)
    expect(pageSizeForViewport('sentences', 3840, 2160)).toBe(24)
  })

  it('คลังคำศัพท์การ์ดเตี้ยกว่า → แถวมากกว่าที่ความสูงเดียวกัน และยังลงตัวกับคอลัมน์เสมอ', () => {
    const size = pageSizeForViewport('vocab', 2560, 1440)
    expect(size % 3).toBe(0)
    expect(size).toBeGreaterThan(pageSizeForViewport('sentences', 2560, 1440))
  })

  it('จอ lg-xl ได้ 2 คอลัมน์ — ขนาดหน้าลงตัวกับ 2 เสมอ', () => {
    expect(pageSizeForViewport('sentences', 1280, 800) % 2).toBe(0)
  })

  it('จอเตี้ยผิดปกติไม่ต่ำกว่า 3 แถว', () => {
    expect(pageSizeForViewport('sentences', 1920, 500)).toBe(9)
  })
})

describe('rowsThatFit', () => {
  it('counts only rows that fit completely, minus the box frame', () => {
    expect(rowsThatFit(530, 105)).toBe(5) // 528 / 105 = 5.03
    expect(rowsThatFit(526, 105)).toBe(4) // 524 / 105 = 4.99 → a 5th row would be cut
  })
  it('never returns less than one row', () => {
    expect(rowsThatFit(40, 105)).toBe(1)
    expect(rowsThatFit(0, 105)).toBe(1)
    expect(rowsThatFit(500, 0)).toBe(1)
  })
})
