// ลอจิกข้อมูลกลาง: normalizer, id, กันบันทึกซ้ำ
// เขียนแยกจาก React เพื่อให้ทดสอบ/นำกลับได้ และ page.tsx ไม่บวม

import { searchNorm } from "@/lib/utils"
import type { LangData, Sentence, Vocab } from "@/lib/types"

// id ใหม่ — crypto.randomUUID มีใน browser ทุกตัว ถ้าไม่มีก็ fallback ด้วย timestamp
export function uid(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : String(Date.now())
}

// เวลาปัจจุบันเป็น ISO string (ห่อไว้ตรงนี้เพื่อสะดวก mock)
export function nowISO(): string {
  return new Date().toISOString()
}

// ---- normalizer: เติม field ใหม่ให้ครบ (กันข้อมูลเก่าที่ยังไม่มี field ใหม่) ----

export function normalizeSentence(s: Sentence): Sentence {
  return {
    ...s,
    reading: s.reading ?? '',
    tags: s.tags ?? [],
    favorite: s.favorite ?? false,
    toReview: s.toReview ?? false,
    createdAt: s.createdAt ?? epochISO,
  }
}

export function normalizeVocab(v: Vocab): Vocab {
  return {
    ...v,
    reading: v.reading ?? '',
    exampleThai: v.exampleThai ?? '',
    tags: v.tags ?? [],
    favorite: v.favorite ?? false,
    toReview: v.toReview ?? false,
    createdAt: v.createdAt ?? epochISO,
  }
}

export function normalizeLangData(data: LangData | undefined): LangData {
  if (!data) return { sentences: [], vocab: [] }
  return {
    sentences: (data.sentences ?? []).map(normalizeSentence),
    vocab: (data.vocab ?? []).map(normalizeVocab),
  }
}

// fallback createdAt สำหรับข้อมูลเก่าที่ไม่มี — ใช้ 0 epoch (จะไปอยู่ท้ายสุดเมื่อเรียงวันที่)
const epochISO = new Date(0).toISOString()

// ---- กันบันทึกซ้ำ: ทุกทางเข้าบันทึก (ฟอร์ม/หาคำแปล/พูดอีกแบบ) เช็คก่อนเขียน ----
// เทียบ normalized key (ตัวพิมพ์/วรรคตอน/สระมีอักขระ) — "Hello!" กับ "hello" ถือว่าซ้ำกัน
// โหมดแก้มี id ของตัวเอง → ไม่นับรายการตัวเอง (กันแก้แล้วบันทึกตัวเองไม่ได้)

export function isDuplicateSentence(item: Sentence, corpus: Sentence[]): boolean {
  const key = searchNorm(item.sentence)
  return corpus.some((s) => s.id !== item.id && searchNorm(s.sentence) === key)
}

export function isDuplicateVocab(item: Vocab, corpus: Vocab[]): boolean {
  const key = searchNorm(item.word)
  return corpus.some((v) => v.id !== item.id && searchNorm(v.word) === key)
}

// มี "word" นี้ (normalized) อยู่แล้วหรือไม่ — ทำงานกับรายการ {id, word} เท่านั้น
// ใช้ตอนอยากรู้แค่ "ซ้ำไหม" โดยไม่มี Vocab เต็มในมือ (หน้า article ถาม action แบบเฉพาะคอลัมน์)
export function hasNormalizedWord(word: string, existing: { id: string; word: string }[], excludeId = ""): boolean {
  const key = searchNorm(word)
  return existing.some((v) => v.id !== excludeId && searchNorm(v.word) === key)
}

// ---- รูปร่างไฟล์ seed/นำเข้า (seed หลัก scripts/data/<lang>.json หนึ่งไฟล์ต่อภาษา ดูแลด้วยมือ; scripts/csv-to-json.ts ใช้แปลง CSV เป็นไฟล์นำเข้าเท่านั้น) ----

export type ExportFile = {
  app: "riphsa"
  version: number
  exportedAt: string
  data: Record<string, LangData>
}
