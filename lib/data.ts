// ลอจิกข้อมูลกลาง: normalizer, id
// เขียนแยกจาก React เพื่อให้ทดสอบ/นำกลับได้ และ page.tsx ไม่บวม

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

// ---- รูปร่างไฟล์ seed (เขียนโดย scripts/csv-to-json.ts) ----

export type ExportFile = {
  app: "riphsa"
  version: number
  exportedAt: string
  data: Record<string, LangData>
}
