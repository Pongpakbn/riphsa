// ระดับความยากของรายการ (1=ง่าย 2=กลาง 3=ยาก) — pure heuristic สำหรับคลัง seed
// ไม่มีข้อมูล CEFR/JLPT จริงในคลัง → ใช้ "ความยาวของข้อความ" เป็นตัวแทน:
// ประโยคยาว = จำยาก/โครงสร้างซับซ้อนกว่า, คำศัพท์ = คำเดี่ยวสั้นง่ายกว่าคำประสม/วลี
// ค่าที่ได้เป็น "การประมาณเพื่อจัดกลุ่ม" ไม่ใช่คำพิพากษาระดับภาษา — ใช้ได้กับทุกภาษา
// เพราะวัดเป็นหน่วยคำ (countUnits) ซึ่งรองรับทั้งภาษาเว้นวรรคและ CJK ไม่เว้นวรรค
//
// ใครใช้: scripts/gen-corpus.ts (--assign-levels + ตอนผลิตของใหม่), scripts/apply-levels.ts,
// lib/db/validate.ts (clamp ตอนเขียน DB) — UI ไม่เรียก guessLevel (แค่กรอง/เรียงตาม field)

import type { Level } from '@/lib/types'

export const LEVELS = [1, 2, 3] as const

// coerce ค่าจากไฟล์/client เป็น Level — ทุกอย่างที่ไม่ใช่จำนวนเต็ม 1-3 = "ยังไม่ระบุ" (undefined)
export function clampLevel(v: unknown): Level | undefined {
  const n = typeof v === 'number' ? v : Number(v)
  if (!Number.isInteger(n)) return undefined
  return n === 1 || n === 2 || n === 3 ? n : undefined
}

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu

// นับ "หน่วยคำ" ของข้อความ — ใช้คำอ่าน (โรมาจิ/พินอิน/romanization เว้นวรรคตามคำ) เมื่อมี
// เพราะภาษา CJK ตัวจริงไม่เว้นวรรค; ถ้าไม่มีคำอ่านและทั้งข้อความเป็น CJK ก็ประมาณเอง
// (~1.6 อักษร/คำ เฉลี่ยจีนกลาง-ญี่ปุ่น) — เกาหลีมีเว้นวรรคอยู่แล้วจึงเข้าทาง token ตรงๆ
export function countUnits(text: string, reading?: string): number {
  const src = (reading && reading.trim()) || text
  if (!src.trim()) return 0
  const tokens = src.trim().split(/\s+/)
  if (tokens.length > 1) return tokens.length
  const cjk = src.match(CJK)?.length ?? 0
  if (cjk > 0) return Math.max(1, Math.ceil(cjk / 1.6))
  return 1
}

// ประมาณระดับจากความยาว — แถบต่างกันตามชนิดรายการ:
// - ประโยค: ≤5 หน่วย = สั้นกระชับ (1), 6-9 = ปานกลาง (2), ≥10 = ยาว/ซับซ้อน (3)
// - คำศัพท์: นับ token ตรงๆ (คำเดี่ยว CJK ก็คือ 1 คำ) — 1 คำดูความยาวตัวอักษร (นับ CJK ด้วย),
//   2 token = คำประสม (2), ≥3 = วลี/สำนวน (3)
export function guessLevel(kind: 'sentence' | 'vocab', text: string, reading?: string): Level {
  if (kind === 'sentence') {
    const units = countUnits(text, reading)
    return units <= 5 ? 1 : units <= 9 ? 2 : 3
  }
  const src = (reading && reading.trim()) || text
  const tokens = src.trim().split(/\s+/).filter(Boolean).length
  if (tokens >= 3) return 3
  if (tokens === 2) return 2
  const letters = text.replace(/[^\p{L}\p{N}]/gu, '').length
  return letters <= 6 ? 1 : letters <= 10 ? 2 : 3
}
