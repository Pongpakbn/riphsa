// คิวผลทบทวนตอนออฟไลน์ — session ที่จบตอนเน็ตตาย เก็บคะแนนไว้ใน localStorage แล้วส่งภายหลัง
// แบ่งเป็นสองชั้นตามแบบแผน speech-rate: parse/serialize pure ไว้ที่นี่ (test ได้)
// การแตะ localStorage จริงเป็น function สั้นๆ ท้ายไฟล์ — เรียกเฉพาะฝั่ง browser
// (hook ที่ใช้เรื่องนี้อยู่ที่ lib/use-review-queue.ts)

import { cleanReviewGrades } from '@/lib/db/validate'
import type { ReviewGradeInput } from '@/lib/types'

export const REVIEW_QUEUE_KEY = 'riphsa:review-queue'

// 1 session ที่จบแล้ว = 1 รายการในคิว (ส่งทีเดียวต่อ session ตามแบบแผน applyReviewGrades)
export type QueuedReviewSession = {
  lang: string
  grades: ReviewGradeInput[]
  queuedAt: string // ISO — ไว้ดูอายุของคิวตอน debug
}

// กันคิวโตไม่หยุดจน localStorage เต็ม — เก็บ session ล่าสุดตามเพดานนี้
const MAX_QUEUED_SESSIONS = 20

// parse สายดิบจาก localStorage → เฉพาะรายการที่สมบูรณ์ (lang ผ่านการตรวจ + grades ผ่าน cleanReviewGrades)
// ค่าพัง/เก่าหลุดรูป → ตัดทิ้งเงียบๆ คิวคือกลไกกู้คืน ไม่ใช่ข้อมูลหลัก ทนผิดบางส่วนได้
export function parseReviewQueue(raw: string | null): QueuedReviewSession[] {
  if (!raw) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []
  const out: QueuedReviewSession[] = []
  for (const e of parsed) {
    if (typeof e !== 'object' || e === null) continue
    const o = e as Record<string, unknown>
    const lang = typeof o.lang === 'string' ? o.lang : ''
    if (!/^[\w-]+$/.test(lang)) continue
    const grades = cleanReviewGrades(o.grades)
    if (grades.length === 0) continue
    out.push({ lang, grades, queuedAt: typeof o.queuedAt === 'string' ? o.queuedAt : '' })
  }
  return out.slice(-MAX_QUEUED_SESSIONS)
}

export function serializeReviewQueue(queue: QueuedReviewSession[]): string {
  return JSON.stringify(queue.slice(-MAX_QUEUED_SESSIONS))
}

// ---- การแตะ localStorage จริง (browser เท่านั้น — เรียกจาก client hook) ----

export function readReviewQueue(): QueuedReviewSession[] {
  try {
    return parseReviewQueue(window.localStorage.getItem(REVIEW_QUEUE_KEY))
  } catch {
    return [] // private mode ฯลฯ — ถือว่าไม่มีคิว
  }
}

function writeReviewQueue(queue: QueuedReviewSession[]): void {
  try {
    window.localStorage.setItem(REVIEW_QUEUE_KEY, serializeReviewQueue(queue))
  } catch {
    // quota เต็ม — ทิ้งเงียบๆ ตามแบบแผน writeSnapshot (คิวไม่ถูกเก็บ แต่แอปไม่พัง)
  }
}

// เก็บ session ใหม่เข้าท้ายคิว
export function appendReviewSession(lang: string, grades: ReviewGradeInput[]): void {
  if (grades.length === 0) return
  const queue = readReviewQueue()
  queue.push({ lang, grades, queuedAt: new Date().toISOString() })
  writeReviewQueue(queue)
}

// ทางเดียวที่คิวหด: ส่งหัวคิวสำเร็จ → เขียนกลับเฉพาะส่วนที่เหลือ (flush ทีละรายการ กันส่งซ้ำ)
export function dropQueuedHead(): QueuedReviewSession[] {
  const queue = readReviewQueue()
  const rest = queue.slice(1)
  writeReviewQueue(rest)
  return rest
}

export function clearReviewQueue(): void {
  try {
    window.localStorage.removeItem(REVIEW_QUEUE_KEY)
  } catch {
    /* ไม่มีอะไรต้องทำ — ค่าที่ตายใน storage จะถูก parse ตัดทิ้งครั้งหน้า */
  }
}
