// การค้นหาคลัง — pure functions ไม่มี dependency กับ React/Next (เทสต์ได้แบบ node env)
// แยกจาก RiPhSaApp เพื่อให้ logic ค้นหาเป็นส่วนที่ feature อื่น (และเทส) เรียกใช้ได้ตรงๆ
// ชิ้นส่วน hook (debounce/memo) อยู่ที่ ./use-vault-search

import { searchNorm } from "@/lib/utils"
import { editDistance } from "@/lib/levenshtein"
import type { LangData } from "@/lib/types"

// ดัชนีค้นหาที่ normalize ไว้ล่วงหน้า — คำนวณใหม่เฉพาะตอนคลังเปลี่ยน (write/สลับภาษา) ไม่ใช่ทุก keystroke
// เดิม searchNorm วิ่งใหม่ทุก field ทุกครั้งที่พิมพ์ (NFD + regex) — คลังหลายพันรายการจะหนักมาก
// รวมช่อง reading/note/example ด้วย — โน้ตกับตัวอย่างมักเก็บ "คำตอบ" ที่ผู้ใช้ตามหาตอนคุยจริง
// haystack ของแต่ละรายการ = ทุก field ต่อด้วย '\n' (ต่อเนื่องเป็นข้อความเดียว ค้น includes ได้ทีเดียว)
export type SearchIndex = { sentences: Map<string, string>; vocab: Map<string, string> }

export function buildSearchIndex(data: LangData): SearchIndex {
  const sentences = new Map<string, string>()
  for (const it of data.sentences) {
    sentences.set(it.id, [it.sentence, it.thai, it.reading ?? '', it.note ?? ''].map(searchNorm).join('\n'))
  }
  const vocab = new Map<string, string>()
  for (const it of data.vocab) {
    vocab.set(it.id, [it.word, it.thai, it.reading ?? '', it.example ?? ''].map(searchNorm).join('\n'))
  }
  return { sentences, vocab }
}

// ข้อมูลสำหรับมุมมอง shelves — กรองเฉพาะคำค้นเท่านั้น (ไม่เอา filter อื่นของ card เพราะ shelves มีหมวดเป็นของตัวเอง)
// ทำให้ shelves สอดคล้องกับช่อง search — ช่องว่าง = ภาพรวมทั้งหมด (เหมือนเดิม), พิมพ์ค้น = เห็นการกระจายของผลค้นข้ามหมวด
// q ต้องผ่าน searchNorm แล้ว (normalize ครั้งเดียวต่อ query — ไม่ normalize ซ้ำต่อรายการ)
export function corpusForShelves(data: LangData, index: SearchIndex, q: string): LangData {
  if (!q) return data
  return {
    sentences: data.sentences.filter((s) => index.sentences.get(s.id)?.includes(q)),
    vocab: data.vocab.filter((v) => index.vocab.get(v.id)?.includes(q)),
  }
}

// ตอบว่าคำค้น "เฉพาะ q เท่านั้น" (ไม่สน favorite/toReview/tag) เจอบ้างไหม — ใช้เป็น hasMatch ของ suggestTypos
// กัน false "เหมือนว่าจะหมายถึง..." ตอน q ตรงกับรายการที่ถูกตัวกรองของการ์ด (เช่น เฉพาะรายการโปรด) กีดออกไป
// reuse ดัชนีเดิม ไม่ normalize ซ้ำ / ไม่กอง array ใหม่ — เนื้อเดียวกับ corpusForShelves
export function hasQMatch(data: LangData, index: SearchIndex, q: string): boolean {
  if (!q) return true
  return data.sentences.some((s) => index.sentences.get(s.id)?.includes(q))
      || data.vocab.some((v) => index.vocab.get(v.id)?.includes(q))
}

// "เหมือนว่าจะหมายถึง..." — ค้นไม่เจอเลยทั้งสองคลัง + คำค้นยาวพอ → หา token ใกล้สุดในคลังด้วย edit distance
// ทนพิมพ์ผิดเล็กน้อยได้เลยโดยไม่ต้องเผา quota ไป "หาคำแปล" ใหม่ (DP เล็กๆ ทำงานเฉพาะตอน no-match)
// ไทยไม่มีช่องว่าง → token ไทยทั้งประโยคจะยาวเกินกว่าจะใกล้คำค้น = ไม่เกิด false hit โดยธรรมชาติ
//
// hasMatch = ผลค้นปกติเจออย่างน้อยหนึ่งรายการในคลังใดคลังหนึ่ง (เจอแล้วไม่ต้องเสนอคำแก้)
// q ต้องผ่าน searchNorm แล้วเช่นกัน
export function suggestTypos(q: string, corpus: LangData, hasMatch: boolean): string[] {
  // q ยาวระดับย่อหน้า (วาง verse/ข้อความยาวเข้าช่องค้นหา) → "did you mean" ไม่มีความหมาย
  // และ editDistance(q, tok) ต่อ token ทั้งคลังเปลือง DP ฟรี — d ≥ ความต่างความยาว > maxD เสมอ ผลจะว่างอยู่ดี
  // 60 = เพดานความยาวที่มนุษย์พิมพ์ผิดระดับคำ/วลี — ยาวกว่านี้ไม่ใช่ typo
  if (q.length < 3 || q.length > 60 || hasMatch) return []
  const maxD = Math.max(1, Math.floor(q.length / 3))
  const cands: { text: string; d: number }[] = []
  const scan = (primary: string) => {
    for (const tok of primary.split(/\s+/).filter(Boolean)) {
      const nt = searchNorm(tok)
      if (!nt || nt === q) continue
      const d = editDistance(q, nt)
      if (d <= maxD) cands.push({ text: tok, d })
    }
  }
  corpus.sentences.forEach((s) => scan(s.sentence))
  corpus.vocab.forEach((v) => scan(v.word))
  const seen = new Set<string>()
  return cands
    .sort((a, b) => a.d - b.d)
    .filter((c) => {
      const k = searchNorm(c.text)
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
    .slice(0, 3)
    .map((c) => c.text)
}
