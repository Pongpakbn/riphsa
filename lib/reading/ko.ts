"use client"

// เกาหลี → Revised Romanization (เช่น 안녕하세요 → annyeonghaseyo)
// ทำด้วยตารางล้วน ไม่ต้องมี dictionary
// วิธี: แยก Hangul syllable ออกเป็น jamo ย่อยด้วย normalize('NFD') แล้ว romanize ทีละ jamo ตาม codepoint
// ข้อดี: ㅇ ต้นพยางค์ (เงียบ) กับ ㅇ ท้ายพยางค์ ('ng') มี codepoint ต่างกัน → แยกได้อัตโนมัติ
// ข้อจำกัด: ไม่ใช้กฎ sound assimilation (연음/음운변동) — พอใช้เป็นคำอ่านได้ เหมือน pinyin ของจีน

// Leading jamo U+1100–1112 (19 ตัว)
const L = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h']
// Vowel jamo U+1161–1175 (21 ตัว)
const V = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i']
// Trailing jamo U+11A8–11C2 (27 ตัว; index = codepoint − 0x11A8)
// อย่าลืม ㅁ (m) ระหว่าง ㅀ กับ ㅂ — ตกไปจะทำให้ทุกตัวหลังมันเลื่อน
// (ㄹ ท้าย = 'l' ขณะที่ต้น = 'r'; ㅇ ท้าย = 'ng')
const T = ['g', 'kk', 'gs', 'n', 'nj', 'nh', 'd', 'l', 'lg', 'lm', 'lb', 'ls', 'lt', 'lp', 'lh', 'm', 'b', 'bs', 's', 'ss', 'ng', 'j', 'ch', 'k', 't', 'p', 'h']

export async function toReading(text: string): Promise<string | null> {
  let out = ''
  for (const ch of text.normalize('NFD')) {
    const cp = ch.codePointAt(0)!
    if (cp >= 0x1100 && cp <= 0x1112) out += L[cp - 0x1100]
    else if (cp >= 0x1161 && cp <= 0x1175) out += V[cp - 0x1161]
    else if (cp >= 0x11a8 && cp <= 0x11c2) out += T[cp - 0x11a8]
    else out += ch // ละติน/ช่องว่าง/วรรคตอน → ผ่านไปเลย
  }
  return out.trim() || null
}
