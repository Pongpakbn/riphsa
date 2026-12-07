// เส้นทางหน่วยของผู้เรียน — ประโยคตั้งต้นแบ่งหน่วยตามความถี่คำ (category u01 ถึง u12) ใช้กำหนดลำดับการ์ดใหม่
// pure ทั้งไฟล์ (ไม่มี React/DB)

import { UNIT_IDS } from '@/lib/unit-content'
import type { Sentence, Vocab } from '@/lib/types'

export type Chapter = { id: string; total: number; learned: number }

const categoryOf = (s: { category?: string }) => s.category?.trim() ?? ''

// เลขหน่วย (1-12) / null = ไม่ใช่หน่วย
export function unitNumber(id: string): number | null {
  const i = UNIT_IDS.indexOf(id)
  return i < 0 ? null : i + 1
}

// "เรียนแล้ว" = เคยให้คะแนนอย่างน้อยหนึ่งครั้ง (มี srs) — นับเฉพาะประโยคของหน่วย
export function chapters(sentences: Sentence[]): Chapter[] {
  const map = new Map<string, Chapter>()
  for (const s of sentences) {
    const id = categoryOf(s)
    if (unitNumber(id) === null) continue
    const cur = map.get(id) ?? { id, total: 0, learned: 0 }
    cur.total++
    if (s.srs) cur.learned++
    map.set(id, cur)
  }
  return [...map.values()].sort((a, b) => a.id.localeCompare(b.id))
}

// หน่วยที่เลือกเองใช้ได้ตราบที่ยังไม่จบ ไม่งั้นคือหน่วยแรกที่ยังไม่จบ / null = จบทุกหน่วยแล้ว
export function currentChapter(list: Chapter[], focus: string): Chapter | null {
  const open = list.filter((c) => c.learned < c.total)
  return open.find((c) => c.id === focus) ?? open[0] ?? null
}

const byAge = (a: Sentence | Vocab, b: Sentence | Vocab) =>
  (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.id.localeCompare(b.id)

// การ์ดที่ผู้ใช้เก็บเอง (แชต บทความ หาคำแปล ฟอร์ม) = ทุกใบที่ไม่ได้อยู่ในหน่วย — มาก่อนเสมอ
// ไม่งั้นต้องรอคิวหลังประโยคตั้งต้นหลายร้อยใบ จากนั้นหน่วยที่เลือก แล้วหน่วยที่เหลือตามลำดับ
export function orderNewPool(newSentences: Sentence[], newVocab: Vocab[], focus = ''): (Sentence | Vocab)[] {
  const rank = (s: Sentence) => {
    const n = unitNumber(categoryOf(s))
    if (n === null) return -1
    return categoryOf(s) === focus ? 0 : n
  }
  return [
    ...[...newSentences].sort((a, b) => rank(a) - rank(b) || byAge(a, b)),
    ...[...newVocab].sort(byAge),
  ]
}
