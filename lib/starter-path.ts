// เส้นทางบทของผู้เรียน — จัดประโยคที่มีอยู่เป็นบทตาม category แล้วใช้กำหนดลำดับการ์ดใหม่
// pure ทั้งไฟล์ (ไม่มี React/DB)

import type { Sentence, Vocab } from '@/lib/types'

// ลำดับบทจากเรื่องที่ใช้ก่อนไปเรื่องเฉพาะ — category อื่นต่อท้ายเรียงตามชื่อ ประโยคไม่มี category อยู่ท้ายสุด
export const CHAPTER_ORDER = ['intro', 'daily', 'restaurant', 'shopping', 'travel', 'hotel', 'phone', 'health', 'weather', 'work']

export type Chapter = { id: string; total: number; learned: number }

const categoryOf = (s: { category?: string }) => s.category?.trim() ?? ''

// focus (บทที่เลือกเอง) มาก่อนทุกบท
function compareChapters(a: string, b: string, focus: string): number {
  const rank = (id: string) => {
    if (focus && id === focus) return -1
    const i = CHAPTER_ORDER.indexOf(id)
    return i >= 0 ? i : id ? CHAPTER_ORDER.length : CHAPTER_ORDER.length + 1
  }
  return rank(a) - rank(b) || a.localeCompare(b)
}

// "เรียนแล้ว" = เคยให้คะแนนอย่างน้อยหนึ่งครั้ง (มี srs)
export function chapters(sentences: Sentence[]): Chapter[] {
  const map = new Map<string, Chapter>()
  for (const s of sentences) {
    const id = categoryOf(s)
    if (!id) continue
    const cur = map.get(id) ?? { id, total: 0, learned: 0 }
    cur.total++
    if (s.srs) cur.learned++
    map.set(id, cur)
  }
  return [...map.values()].sort((a, b) => compareChapters(a.id, b.id, ''))
}

// บทที่เลือกเองใช้ได้ตราบที่ยังไม่จบ ไม่งั้นคือบทแรกที่ยังไม่จบ / null = จบทุกบทแล้ว
export function currentChapter(list: Chapter[], focus: string): Chapter | null {
  const open = list.filter((c) => c.learned < c.total)
  return open.find((c) => c.id === focus) ?? open[0] ?? null
}

const byDifficulty = (a: Sentence | Vocab, b: Sentence | Vocab) =>
  (a.level ?? 99) - (b.level ?? 99) || (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.id.localeCompare(b.id)

// ลำดับการ์ดใหม่: ประโยคตามบท (ง่ายไปยาก) แล้วค่อยคำศัพท์เดี่ยว
export function orderNewPool(newSentences: Sentence[], newVocab: Vocab[], focus = ''): (Sentence | Vocab)[] {
  return [
    ...[...newSentences].sort((a, b) => compareChapters(categoryOf(a), categoryOf(b), focus) || byDifficulty(a, b)),
    ...[...newVocab].sort(byDifficulty),
  ]
}
