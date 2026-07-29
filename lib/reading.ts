"use client"

// สร้างคำอ่าน (reading) อัตโนมัติจากข้อความ — ช่วยผู้เริ่มต้นที่อ่านตัวอักษรภาษาเป้าหมายไม่ออก
// ตอนนี้รองรับเฉพาะภาษาจีน → pinyin (เช่น 大 → dà)
// ภาษาอื่นยังไม่รองรับอัตโนมัติ → คืน null (ผู้ใช้กรอกเองในช่องคำอ่านได้)
//
// dynamic import pinyin-pro เพื่อ (1) กันฝั่ง server โหลด dictionary และ (2) code-split
// ให้ dictionary โหลดเฉพาะตอนกดปุ่มจริง ๆ ไม่บวม bundle หลัก

// รหัสภาษาที่รองรับการสร้างคำอ่านอัตโนมัติ
export const AUTO_READING_LANGS = ['zh'] as const

export function canAutoRead(lang: string): boolean {
  return (AUTO_READING_LANGS as readonly string[]).includes(lang)
}

export async function generateReading(text: string, lang: string): Promise<string | null> {
  if (!text.trim()) return null
  if (!canAutoRead(lang)) return null
  const { pinyin } = await import('pinyin-pro')
  // toneType: 'symbol' = แสดง tone mark เป็นเครื่องหมายเหนือสระ (dà) อ่านง่ายที่สุด
  const result = pinyin(text, { toneType: 'symbol' })
  return result.trim() || null
}
