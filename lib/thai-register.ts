// ระดับภาษา (register) ของคำแปลไทย — คลังเก็บรูป "ผู้ชายสุภาพ" (ผม/ครับ) เป็น canonical
// แล้วแปลงเป็นรูป "ผู้หญิง" (ฉัน/ค่ะ/คะ) ตอนแสดงผลเท่านั้น — ข้อมูลต้นฉบับ/DB ไม่ถูกแตะ
// pure logic แยกไฟล์ให้ test ได้; การเก็บค่าที่ผู้ใช้เลือก (localStorage) อยู่ที่ lib/use-thai-register.ts
// ออกแบบตามแนวทางใน plan: ไม่ใช้ "ดิฉัน" (ทางการเกิน phrasebook) — ใช้ ฉัน/ค่ะ/คะ เหมือนที่คนไทยพูดจริง

// localStorage key — ชั้นเดียวกับ speak-rate (riphsa:*) รอดจาก logout
export const THAI_REGISTER_KEY = 'riphsa:thai-register'

export const THAI_REGISTERS = ['male', 'female'] as const
export type ThaiRegister = (typeof THAI_REGISTERS)[number]

export const DEFAULT_THAI_REGISTER: ThaiRegister = 'male'

// localStorage โดนแก้มือ/ค่าเก่า → คืน default (ค่าใช้ได้เสมอ)
export function normalizeStoredThaiRegister(v: unknown): ThaiRegister {
  return typeof v === 'string' && (THAI_REGISTERS as readonly string[]).includes(v)
    ? (v as ThaiRegister)
    : DEFAULT_THAI_REGISTER
}

// ---- กติกาการแปลง ----
// ทำงานที่ระดับ "คำ" ทั้งหน่วยเสมอ (แทนที่สตริง "ครับ"/"ผม" ตรงๆ) — ไม่มีการ slice ตำแหน่งอักขระ
// กลางคำ จึงไม่มีทางตัดขาด Thai combining marks (สระบน/ล่าง/วรรณยุกต์) จากพยัญชนะต้น

// คำที่เกาะกับ "ผม" จนกลายเป็นคำประสมเรื่อง "เส้นผม" ("ตัดผม" "ย้อมผม" "ผมยาว") —
// ผม ในตำแหน่งนี้ไม่ใช่สรรพนาม ห้ามแปลงเป็น ฉัน (ผมอยากตัดผมครับ → ฉันอยากตัดผมค่ะ ไม่ใช่ ตัดฉัน)
const HAIR_BEFORE = '(?:ตัด|แต่ง|สระ|ย้อม|ทำ|ไดร์|ไดรย์|ประ|ช่าง|สี|หวี|สลาย|ปัก|ม้วน|ดัด|ยืด)'
const HAIR_AFTER = '(?:ยาว|สั้น|หงอก|ฟู|แห้ง|เปียก|มัน|เงางาม|ดำ|ขาว|ปลาย)'
const FEMALE_PRONOUN = new RegExp(`(?<!${HAIR_BEFORE})ผม(?!${HAIR_AFTER})`, 'g')

// คำถาม → คะ / บอกเล่า → ค่ะ — ตัดสินจากข้อความรอบ particle รายจุด (ไม่ใช่ทั้งประโยค
// เพราะประโยคเดียวมีได้ทั้งคำถามและคำตอบ "…ไหมครับ — ค่ะ")
const QUESTION_TAIL =
  /(?:[?？]$|(?:ไหม|มั้ย|หรือ|เหรอ|ใคร|อะไร|ไหน|เมื่อไหร่|เมื่อไร|ยังไง|อย่างไร|เท่าไหร่|เท่าไร|กี่)$)/

// แปลงข้อความไทยจากรูปผู้ชายสุภาพ (canonical ของคลัง) เป็นรูปที่ผู้ใช้เลือก
// register 'male' (default) = คืนข้อความเดิมทุกประการ
export function applyThaiRegister(text: string, register: ThaiRegister): string {
  if (register !== 'female' || !text) return text

  // กระผม (สรรพนาม "ผม" แบบทางการ) → ฉัน ก่อนกฎ ผม — ไม่งั้นจะเหลือเป็น "กระฉัน"
  let out = text.replaceAll('กระผม', 'ฉัน')

  // ครับ → คะ (คำถาม) / ค่ะ (บอกเล่า)
  // slice ที่นี่ตัดที่ "ขอบคำ" เท่านั้น: offset ชี้ตำแหน่ง ค (พยัญชนะต้น) เสมอ → ไม่ผ่ากลาง cluster
  out = out.replace(/ครับ/g, (m: string, offset: number, full: string) => {
    const before = full.slice(0, offset).trimEnd()
    const after = full.slice(offset + m.length).trimStart()
    const isQuestion = /[?？]$/.test(before) || /[?？]/.test(after) || QUESTION_TAIL.test(before)
    return isQuestion ? 'คะ' : 'ค่ะ'
  })

  // ผม → ฉัน เฉพาะที่เป็นสรรพนาม (เลี่ยงคำประสมเรื่องเส้นผมด้วย lookaround)
  out = out.replace(FEMALE_PRONOUN, 'ฉัน')
  return out
}
