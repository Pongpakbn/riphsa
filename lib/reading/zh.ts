"use client"

// จีน → pinyin พร้อม tone mark (เช่น 你好 → nǐ hǎo) ด้วย pinyin-pro
// dynamic import → dictionary หนักโหลดเฉพาะตอนกดสร้างจริง ไม่บวม bundle หลัก
//
// ใส่โทนเพราะโทนในจีนเป็นหน่วยเสียงที่มีความหมาย (mā ≠ mǎ ≠ mǎ แตกต่างความหมาย)
// การตัดโทนออกทำให้ผู้เรียนไม่รู้ว่าจริงๆ ต้องออกเสียงอย่างไร → สอนผิด

export async function toReading(text: string): Promise<string | null> {
  const { pinyin } = await import('pinyin-pro')
  // toneType: 'symbol' = ใส่เครื่องหมายโทนบนสระ (nǐ แทน ni) — มาตรฐาน Hanyu Pinyin
  const result = pinyin(text, { toneType: 'symbol' })
  return result.trim() || null
}
