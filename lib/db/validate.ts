// validation helpers — แยกจาก actions เพื่อให้ import ใน vitest ได้
// (ไฟล์นี้ห้ามมี 'use server' / server-only / next/* — import แค่ type จาก lib/types)
// ทุก input จาก client ถือว่า "ไม่น่าเชื่อถือ" → ผ่าน sanitize/validate ก่อนเขียน DB เสมอ
// (ตาม data-security.md: Server Action เป็นจุดเข้าที่ใคร POST มาได้ ต้องตรวจทุกตัว)

import type { Level, ReviewGradeInput, Sentence, SrsState, Vocab } from '@/lib/types'
import { clampLevel } from '@/lib/level'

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
  exampleThai: 2000,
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

// ระดับความยาก: ค่านอก 1-3 ทั้งหมด → undefined (ยังไม่ระบุ) — ไม่ throw เพราะเป็น field เสริม
export function cleanLevel(v: unknown): Level | undefined {
  return clampLevel(v)
}

// แปลง ISO string → Date อย่างปลอดภัย (ค่าผิด/ว่าง → เวลาปัจจุบัน)
export function safeToDate(iso: string | undefined): Date {
  if (!iso) return new Date()
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? new Date() : d
}

// ---- สถานะทบทวน (SRS) ----
// ขอบเขตค่าตาม lib/srs.ts — ค่าคงที่ clamp ประกาศซ้ำที่นี่ (ไม่ import กลับไป) เพราะไฟล์นี้ต้อง import ได้ใน vitest โดยไม่ดึงสาย server
export const SRS_LIMIT = {
  easeMin: 1.3,
  easeMax: 3.0,
  intervalMaxDays: 365,
  maxLapses: 9999,
}

function clampNum(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

// coerce ค่าที่ไม่ใช่ finite number → undefined (ให้ผู้เรียกตัดสินว่าจะ default หรือทิ้ง)
function toFinite(v: unknown): number | undefined {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : undefined
}

// sanitize SrsState ทั้ง object ก่อนเขียน/นำเข้า — ข้อมูลเสียหรือไม่ครบทั้งชุด = ถือเป็นการ์ดใหม่ (undefined)
// เพราะสถานะครึ่งๆ กลางๆ (มี ease ไม่มี dueAt) ไม่มีความหมายในตัวจัดตาราง ปล่อยไว้จะพา due-count เพี้ยน
export function sanitizeSrs(v: unknown): SrsState | undefined {
  if (typeof v !== 'object' || v === null) return undefined
  const o = v as Record<string, unknown>
  const intervalDays = toFinite(o.intervalDays)
  const ease = toFinite(o.ease)
  const lapses = toFinite(o.lapses)
  const dueMs = Date.parse(String(o.dueAt ?? ''))
  const lastMs = Date.parse(String(o.lastReviewedAt ?? ''))
  if (intervalDays === undefined || ease === undefined || Number.isNaN(dueMs) || Number.isNaN(lastMs)) return undefined
  return {
    intervalDays: clampNum(intervalDays, 0, SRS_LIMIT.intervalMaxDays),
    ease: clampNum(ease, SRS_LIMIT.easeMin, SRS_LIMIT.easeMax),
    dueAt: new Date(dueMs).toISOString(),
    lapses: Math.trunc(clampNum(lapses ?? 0, 0, SRS_LIMIT.maxLapses)),
    lastReviewedAt: new Date(lastMs).toISOString(),
  }
}

// ---- ชุดคำสั่งให้คะแนนทบทวน (ส่งทีเดียวต่อ session) ----

// เพดานจำนวนการ์ดต่อ 1 session ที่รับได้ — deck ใหญ่สุดของแอป ~1,000 ใบ กัน payload เกินจริต
export const REVIEW_GRADES_MAX = 500

// กรองแถวคะแนนจาก client: แถวที่ผิดรูป "ตัดทิ้ง" ไม่ throw ทั้งชุด —
// เป็น batch ต่อ session ผู้เรียนไม่ควรเสียคะแนนทั้งหมดเพราะแถวเดียวพัง
// (kind, id) ซ้ำ → เอาอันล่าสุด (ผู้เรียนย้อนการ์ดกลับมาให้คะแนนใหม่ = ความตั้งใจล่าสุดชนะ)
// เวลาที่ผู้เรียนทบทวนจริง (client ส่งมากับ session ที่คิวไว้ตอนออฟไลน์) → Date ที่เชื่อได้
// ไม่ส่ง/พัง/อนาคตเกิน 5 นาที/เก่าเกิน 30 วัน → ใช้ now (ค่าจาก client ไม่น่าเชื่อถือ — แค่ใช้จัดวันให้ถูก)
// อนาคตเล็กน้อย (นาฬิกาเครื่องเร็ว) → ตัดเหลือ now
export const REVIEWED_AT_MAX_AGE_MS = 30 * 86_400_000
const REVIEWED_AT_FUTURE_SKEW_MS = 5 * 60_000
export function resolveReviewedAt(raw: unknown, now: Date): Date {
  if (typeof raw !== 'string' || !raw) return now
  const t = new Date(raw).getTime()
  if (Number.isNaN(t)) return now
  const n = now.getTime()
  if (t > n + REVIEWED_AT_FUTURE_SKEW_MS || t < n - REVIEWED_AT_MAX_AGE_MS) return now
  return t > n ? now : new Date(t)
}

export function cleanReviewGrades(input: unknown): ReviewGradeInput[] {
  if (!Array.isArray(input)) return []
  const dedup = new Map<string, ReviewGradeInput>()
  for (const g of input.slice(0, REVIEW_GRADES_MAX)) {
    if (typeof g !== 'object' || g === null) continue
    const o = g as Record<string, unknown>
    if (o.kind !== 'sentence' && o.kind !== 'vocab') continue
    const rating = toFinite(o.rating)
    if (rating !== 1 && rating !== 2 && rating !== 3 && rating !== 4) continue
    const id = cleanStr(o.id, LIMIT.id)
    if (!id || !/^[\w-]+$/.test(id)) continue // เงื่อนไขเดียวกับ assertKey แต่ตัดแถวแทนที่จะ throw
    dedup.set(`${o.kind}|${id}`, { kind: o.kind, id, rating })
  }
  return [...dedup.values()]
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
    level: cleanLevel(s.level),
    srs: sanitizeSrs(s.srs),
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
    exampleThai: cleanStr(v.exampleThai, LIMIT.exampleThai).trim(),
    tags: cleanTags(v.tags),
    favorite: Boolean(v.favorite),
    toReview: Boolean(v.toReview),
    createdAt: v.createdAt,
    level: cleanLevel(v.level),
    srs: sanitizeSrs(v.srs),
  }
}
