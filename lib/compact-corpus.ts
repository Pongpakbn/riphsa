// ย่อคลังก่อนส่งให้ client (seed หน้าคลัง, คลังหน้าทบทวน, loadLangCorpus)
// ตัด field ที่เป็นค่าว่าง/ค่าเริ่มต้นทิ้ง: favorite/toReview = false, reading/exampleThai = '', tags = [],
// level/srs = undefined (undefined ยังกินที่ใน RSC เป็น "$undefined" ต่อรายการ)
// ทุก field ที่ตัดเป็น optional ใน lib/types.ts และฝั่ง client อ่านแบบ `?? false` / truthy อยู่แล้ว
// → ความหมายไม่เปลี่ยน แค่ payload เล็กลง (คลัง en ~400 รายการ ลดราว 20 KB ต่อหน้า)
// ใช้เฉพาะตอนส่งคลังทั้งก้อน — ไม่ใช้กับผลของ action แก้ไขรายการ ที่ client เอาไป merge ทับของเดิม
// (ตัด favorite:false ทิ้งตอน merge แล้วค่า true เดิมจะค้าง)

import type { LangData, Sentence, Vocab } from './types'

function compactItem<T extends Sentence | Vocab>(item: T): T {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(item)) {
    if (value === undefined || value === false || value === '') continue
    if (key === 'tags' && Array.isArray(value) && value.length === 0) continue
    out[key] = value
  }
  return out as T
}

// field หลักที่ต้องมีเสมอแม้เป็นค่าว่าง (type บังคับเป็น string ไม่ใช่ optional)
const REQUIRED_SENTENCE = ['id', 'sentence', 'thai', 'note', 'category'] as const
const REQUIRED_VOCAB = ['id', 'word', 'pos', 'thai', 'example'] as const

function keepRequired<T extends object>(item: T, compacted: T, keys: readonly string[]): T {
  const src = item as Record<string, unknown>
  const out = compacted as Record<string, unknown>
  for (const k of keys) if (!(k in out)) out[k] = src[k]
  return compacted
}

export function compactCorpus(data: LangData): LangData {
  return {
    sentences: data.sentences.map((s) => keepRequired(s, compactItem(s), REQUIRED_SENTENCE)),
    vocab: data.vocab.map((v) => keepRequired(v, compactItem(v), REQUIRED_VOCAB)),
  }
}
