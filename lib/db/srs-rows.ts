// แปลงระหว่างคอลัมน์ SRS แบน 5 ตัวของ DB ↔ SrsState object ของแอป — ตัวกลางเดียวทั้ง queries/actions
// (เดิม mapping นี้ซ้ำสองไฟล์ — queries.rowToSrs ใช้ EASE_START แต่ actions.rowToState ใช้ literal 2.5
//  ค่าเท่ากันโดยบังเอิญ ถ้าแก้ EASE_START ฝั่งหนึ่งจะเพี้ยนเงียบๆ — รวมมาที่นี่ให้หลุดกันไม่ได้)
// ล้วน ไม่มี 'use server'/'server-only'/next/* — import ใน vitest ได้ (แบบเดียวกับ ./validate)

import { EASE_START } from '@/lib/srs'
import type { SrsState } from '@/lib/types'

// รูปร่างแถวแบนของคอลัมน์ SRS — ใช้ได้ทั้งตาราง sentences/vocab (คอลัมน์ชื่อเดียวกัน)
export type SrsFlatRow = {
  srsIntervalDays: number | null
  srsEase: number | null
  srsDueAt: Date | null
  srsLapses: number | null
  srsLastReviewedAt: Date | null
}

// แถวแบน → SrsState | undefined — แถวที่ยังไม่เคยให้คะแนน (interval/dueAt/lastReviewedAt เป็น null ทั้งชุด)
// = การ์ดใหม่ (undefined) ค่าอื่นที่หลุดเป็น null ทั้งที่ interval มีค่า (ย้าย DB มาครึ่งทาง ฯลฯ)
// → เติม default ตามตัวจัดตาราง ดีกว่าทิ้งทั้งสถานะ
export function srsFromRow(r: SrsFlatRow): SrsState | undefined {
  if (r.srsIntervalDays === null || r.srsDueAt === null || r.srsLastReviewedAt === null) return undefined
  return {
    intervalDays: r.srsIntervalDays,
    ease: r.srsEase ?? EASE_START,
    dueAt: r.srsDueAt.toISOString(),
    lapses: r.srsLapses ?? 0,
    lastReviewedAt: r.srsLastReviewedAt.toISOString(),
  }
}

// SrsState (string datetime) → คอลัมน์แบนของ DB (Date/null) — แนบเฉพาะตอน INSERT (ใช้กับ import/กู้ข้อมูล)
export function srsToRow(srs: SrsState | undefined): SrsFlatRow {
  return {
    srsIntervalDays: srs?.intervalDays ?? null,
    srsEase: srs?.ease ?? null,
    srsDueAt: srs ? new Date(srs.dueAt) : null,
    srsLapses: srs?.lapses ?? null,
    srsLastReviewedAt: srs ? new Date(srs.lastReviewedAt) : null,
  }
}
