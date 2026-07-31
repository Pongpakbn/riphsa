"use client"

// ญี่ปุ่น → romaji (เช่น こんにちは → konnichiha) ด้วย wanakana (kana → romaji)
// dynamic import → โหลดเฉพาะตอนกดสร้างจริง
// ข้อจำกัด: kanji ไม่ถูกแปลง (ต้องการ dictionary หนักหลาย MB) — ช่องคำอ่านยังแก้เองได้ตามเดิม

export async function toReading(text: string): Promise<string | null> {
  const wanakana = await import('wanakana')
  const result = wanakana.toRomaji(text)
  return result.trim() || null
}
