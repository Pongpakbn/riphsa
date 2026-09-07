// ให้คะแนน "การพิมพ์จากความจำ" ในโหมดทบทวนแบบพิมพ์ — pure ทั้งไฟล์
// หลักการเดียวกับ scoreSpeech (lib/levenshtein.ts): normalize ด้วย searchNorm →
// word-diff ภาษาละติน / char-diff ภาษา CJK → คะแนน 0–100
//
// ส่วนต่างจากการพูด: ผู้เรียน zh/ja/ko มักจำ "คำอ่าน" (pinyin/โรมาจิ/romanization)
// แทนอักษรต้นฉบับ — ถ้ามี reading ให้เทียบทั้งเป้าหมายและคำอ่าน แล้วเอาคะแนนที่ดีกว่า
// (พิมพ์โรมาจิตรงเป๊ะ = จำได้จริง ไม่ควรโดน 0 เพราะพิมพ์อักษรญี่ปุ่นไม่ได้)
//
// searchNorm ตัด diacritic ละติน (U+0300–U+036F) อยู่แล้ว จึงจับคู่ pinyin มีเสียง/ไม่มีเสียง
// ให้อัตโนมัติ ("nǐ hǎo" ≡ "ni hao") และโรมาจิ macron ("ō" ≡ "o")
// ข้อจำกัดที่ยอมรับ: pinyin แบบตัวเลข ("ni3 hao3") ยังไม่ถูกแปลง — ใช้แบบไม่มีวรรณยุกต์แทน

import { scoreSpeech, type DiffToken } from '@/lib/levenshtein'

export type TypingResult = {
  score: number
  diff: DiffToken[]
  // เทียบกับอะไรชนะ — แสดงใน UI ให้ผู้เรียนรู้ว่าคะแนนมาจากคำอ่าน (ไม่ใช่อักษรต้นฉบับ)
  matchedAgainst: 'target' | 'reading'
}

// input = ที่ผู้เรียนพิมพ์, target = ข้อความต้นฉบับ, reading = คำอ่าน (ถ้ามี)
export function scoreTyping(input: string, target: string, reading?: string): TypingResult {
  const base = scoreSpeech(target, input)
  const r = reading?.trim()
  if (r) {
    const alt = scoreSpeech(r, input)
    if (alt.score > base.score) return { ...alt, matchedAgainst: 'reading' }
  }
  return { ...base, matchedAgainst: 'target' }
}
