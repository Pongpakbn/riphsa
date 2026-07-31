"use client"

// จีน → pinyin (เช่น 你好 → nǐ hǎo) ด้วย pinyin-pro
// dynamic import → dictionary หนักโหลดเฉพาะตอนกดสร้างจริง ไม่บวม bundle หลัก

export async function toReading(text: string): Promise<string | null> {
  const { pinyin } = await import('pinyin-pro')
  // toneType: 'symbol' = tone mark เหนือสระ (nǐ) อ่านง่ายที่สุด
  const result = pinyin(text, { toneType: 'symbol' })
  return result.trim() || null
}
