// ลอจิกข้อมูลกลาง: normalizer, id, export/import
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
    createdAt: s.createdAt ?? epochISO,
  }
}

export function normalizeVocab(v: Vocab): Vocab {
  return {
    ...v,
    reading: v.reading ?? '',
    tags: v.tags ?? [],
    favorite: v.favorite ?? false,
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

// ---- export/import ----

// เวอร์ชันสคีมาของไฟล์เอาต์พุต (ไว้อัปเกรด format ในอนาคต)
const EXPORT_VERSION = 1

export type ExportFile = {
  app: "riphsa"
  version: number
  exportedAt: string
  data: Record<string, LangData>
}

export function buildExport(data: Record<string, LangData>): ExportFile {
  return { app: "riphsa", version: EXPORT_VERSION, exportedAt: nowISO(), data }
}

// ตรวจ + normalize ไฟล์ที่นำเข้า ก่อนเขียนทับคลัง — throw ถ้ารูปแบบไม่ถูก
export function parseImport(raw: string): Record<string, LangData> {
  const parsed = JSON.parse(raw) as Partial<ExportFile>
  if (!parsed || parsed.app !== "riphsa" || typeof parsed.data !== "object" || parsed.data === null) {
    throw new Error("ไฟล์นี้ไม่ใช่ไฟล์สำรองข้อมูลของ riphsa")
  }
  const out: Record<string, LangData> = {}
  for (const [code, lang] of Object.entries(parsed.data)) {
    out[code] = normalizeLangData(lang)
  }
  return out
}
