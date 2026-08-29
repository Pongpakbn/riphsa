// validation helpers — แยกจาก actions เพื่อให้ import ใน vitest ได้
// (ไฟล์นี้ห้ามมี 'use server' / server-only / next/* — import แค่ type จาก lib/types)
// ทุก input จาก client ถือว่า "ไม่น่าเชื่อถือ" → ผ่าน sanitize/validate ก่อนเขียน DB เสมอ
// (ตาม data-security.md: Server Action เป็นจุดเข้าที่ใคร POST มาได้ ต้องตรวจทุกตัว)

import type { Sentence, Vocab } from '@/lib/types'

// ---- validation helpers ----
// ขนาดสูงสุดของแต่ละ field — กัน payload ผิดปกติ / บวม DB
export const LIMIT = {
  lang: 16,
  id: 100,
  sentence: 2000,
  word: 200,
  reading: 600,
  pos: 50,
  thai: 2000,
  example: 2000,
  note: 4000,
  category: 40,
  tag: 60,
  maxTags: 50, // จำนวนแท็กสูงสุดต่อรายการ
}

// coerce เป็น string + clamp ความยาว (กันค่าผิด type / ยาวเกินจริง)
export function cleanStr(v: unknown, max: number): string {
  return String(v ?? '').slice(0, max)
}

// ตรวจ key (lang/id) — ต้องไม่ว่าง และเป็น alnum/dash/underscore เท่านั้น (กันอักขระพิเศษ/path traversal)
export function assertKey(field: string, v: string): void {
  if (!v) throw new Error(`ค่า "${field}" ว่าง`)
  if (!/^[\w-]+$/.test(v)) throw new Error(`ค่า "${field}" มีรูปแบบไม่ถูกต้อง`)
}

// tags: เอาเฉพาะ string ที่ trim แล้วไม่ว่าง, จำกัดจำนวน
export function cleanTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return []
  return tags
    .map((t) => cleanStr(t, LIMIT.tag).trim())
    .filter(Boolean)
    .slice(0, LIMIT.maxTags)
}

// แปลง ISO string → Date อย่างปลอดภัย (ค่าผิด/ว่าง → เวลาปัจจุบัน)
export function safeToDate(iso: string | undefined): Date {
  if (!iso) return new Date()
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? new Date() : d
}

// sanitize Sentence ทั้ง object ก่อนเขียน (id เป็น key ต้องผ่าน assertKey; field อื่น clamp)
// หมายเหตุ: id ยังมาจาก client โดย design (ต้องการสำหรับ optimistic upsert) — เป็นข้อแลกเปลี่ยนของ single-user app
// คำแปลไทย (thai) จำเป็น — reference tool: คำแปลคือสิ่งที่ผู้ใช้ตามหาตอนใช้จริง รายการไม่มีคำแปล = dead weight
export function sanitizeSentence(s: Sentence): Sentence {
  assertKey('id', cleanStr(s.id, LIMIT.id))
  const thai = cleanStr(s.thai, LIMIT.thai).trim()
  if (!thai) throw new Error('รายการต้องมีคำแปลภาษาไทย')
  return {
    id: cleanStr(s.id, LIMIT.id),
    sentence: cleanStr(s.sentence, LIMIT.sentence).trim(),
    reading: cleanStr(s.reading, LIMIT.reading).trim(),
    thai,
    note: cleanStr(s.note, LIMIT.note).trim(),
    category: cleanStr(s.category, LIMIT.category).trim() || 'daily',
    tags: cleanTags(s.tags),
    favorite: Boolean(s.favorite),
    toReview: Boolean(s.toReview),
    createdAt: s.createdAt,
  }
}

export function sanitizeVocab(v: Vocab): Vocab {
  assertKey('id', cleanStr(v.id, LIMIT.id))
  const thai = cleanStr(v.thai, LIMIT.thai).trim()
  if (!thai) throw new Error('รายการต้องมีคำแปลภาษาไทย')
  return {
    id: cleanStr(v.id, LIMIT.id),
    word: cleanStr(v.word, LIMIT.word).trim(),
    reading: cleanStr(v.reading, LIMIT.reading).trim(),
    pos: cleanStr(v.pos, LIMIT.pos).trim(),
    thai,
    example: cleanStr(v.example, LIMIT.example).trim(),
    tags: cleanTags(v.tags),
    favorite: Boolean(v.favorite),
    toReview: Boolean(v.toReview),
    createdAt: v.createdAt,
  }
}
