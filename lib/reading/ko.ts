"use client"

// เกาหลี → romanization ตาม "เสียงจริง" ครอบคลุมกฎ sound assimilation ที่พบบ่อย
//
// เดิมถอดตามตัวสะกดทีละ jamo → ผลออกเสียงผิด เช่น 같이 → "gati" (จริง "gachi"),
// 있다 → "issda" (จริง "itda") เพราะไม่นำกฎ phonological มาใช้
//
// ตอนนี้แยกพยางค์ Hangul เป็น (onset, vowel, final) แล้วประมวลกฎ ณ รอยต่อพยางค์:
//   - liaison (연음): final ที่ตามด้วย onset ㅇ → ขยับขึ้นเป็น onset ของพยางค์ถัดไป
//   - palatalization (구개음화): ก่อนหน้าสระ ㅣ ตัว ㄷ/ㅌ/ㅅ/ㅆ → ㅈ/ㅊ/ㅊ/ㅉ
//   - nasalization (비음화): stop (k/t/p) ก่อน ㄴ/ㅁ → nasal (ng/n/m)
//   - lateralization (유음화): ลำดับ ㄴ-ㄹ / ㄹ-ㄴ → กลายเป็น ㄹ ทั้งคู่
//   - neutralization (대표음): final เมื่อหยุด/ก่อนพยัญชนะอื่น → ลดรูปเป็น k/t/p/n/l/m/ng
//
// ไม่ครอบคลุม (ยอมรับเพื่อความชัดเจน): กฎ ㅎ สะท้อน, ข้อยกเว้น 밟/넓, การซ้อนเสียง (된소리)
// ผลจึงใกล้เสียงจริงมากกว่าเดิมมาก แม้ไม่ใช่ถอดเสียงระดับพจนานุกรม

// onset jamo (U+1100+index) 19 ตัว — โรมันไทซ์ตามตำแหน่งต้นพยางค์ (ㄴ ต้น='n', ㄹ ต้น='r')
const L = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h']
// vowel jamo (U+1161+index) 21 ตัว
const V = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i']

// final jamo (U+11A8+index) 27 ตัว — ทั้งพยัญชนะเดี่ยวและกลุ่ม
// เลขดัชนี (เรียงตาม codepoint): 0ㄱ 1ㄲ 2ㄳ 3ㄴ 4ㄵ 5ㄶ 6ㄷ 7ㄹ 8ㄺ 9ㄻ 10ㄼ 11ㄽ 12ㄾ 13ㄿ 14ㅀ 15ㅁ 16ㅂ 17ㅄ 18ㅅ 19ㅆ 20ㅇ 21ㅈ 22ㅊ 23ㅋ 24ㅌ 25ㅍ 26ㅎ

// เสียงตัวแทนของ final (대표음) เมื่อหยุดหรือก่อนพยัญชนะอื่น — ลดกลุ่มเป็น k/t/p/n/l/m/ng
const T_REPR = [
  'k', 'k', 'k',                       // ㄱ ㄲ ㄳ
  'n', 'n', 'n',                       // ㄴ ㄵ ㄶ
  't', 'l',                            // ㄷ ㄹ
  'k', 'm', 'l', 'l', 'l', 'p', 'l',   // ㄺ ㄻ ㄼ ㄽ ㄾ ㄿ ㅀ
  'm', 'p', 'p',                       // ㅁ ㅂ ㅄ
  't', 't',                            // ㅅ ㅆ
  'ng', 't', 't',                      // ㅇ ㅈ ㅊ
  'k', 't', 'p', 't',                  // ㅋ ㅌ ㅍ ㅎ
]

// ตัวสุดท้ายของกลุ่ม final → แมปเป็น onset jamo index (สำหรับ liaison)
// ใช้เมื่อพยางค์ถัดไปขึ้นต้นด้วย ㅇ: ตัวนี้ขยับไปเป็น onset ของพยางค์ถัดไป
const T_LAST_TO_ONSET = [
  0, 1, 9,                             // ㄱ→ㄱ ㄲ→ㄲ ㄳ→ㅅ
  2, 12, 18,                           // ㄴ→ㄴ ㄵ→ㅈ ㄶ→ㅎ
  3, 5,                                // ㄷ→ㄷ ㄹ→ㄹ
  0, 6, 7, 9, 16, 17, 18,              // ㄺ→ㄱ ㄻ→ㅁ ㄼ→ㅂ ㄽ→ㅅ ㄾ→ㅌ ㄿ→ㅍ ㅀ→ㅎ
  6, 7, 9,                             // ㅁ→ㅁ ㅂ→ㅂ ㅄ→ㅅ
  9, 10,                               // ㅅ→ㅅ ㅆ→ㅆ
  11, 12, 14,                          // ㅇ→ㅇ ㅈ→ㅈ ㅊ→ㅊ
  15, 16, 17, 18,                      // ㅋ→ㅋ ㅌ→ㅌ ㅍ→ㅍ ㅎ→ㅎ
]

// ส่วนที่เหลือ (ตัวแรกของกลุ่ม) เมื่อตัวสุดท้ายขยับไปใน liaison → เป็น final jamo index ที่ค้างอยู่
// -1 = final เดี่ยว (ไม่ใช่กลุ่ม) → ขยับทั้งตัว ไม่มีส่วนค้าง
const T_REMAIN = [
  -1, -1, 0,                           // ㄱ ㄲ ㄳ→เหลือ ㄱ
  -1, 3, 3,                            // ㄴ ㄵ→ㄴ ㄶ→ㄴ
  -1, -1,                              // ㄷ ㄹ
  7, 7, 7, 7, 7, 7, 7,                 // ㄺ ㄻ ㄼ ㄽ ㄾ ㄿ ㅀ → เหลือ ㄹ
  -1, -1, 16,                          // ㅁ ㅂ ㅄ→ㅂ
  -1, -1,                              // ㅅ ㅆ
  -1, -1, -1,                          // ㅇ ㅈ ㅊ
  -1, -1, -1, -1,                      // ㅋ ㅌ ㅍ ㅎ
]

// palatalization ก่อนสระ ㅣ: onset jamo index → roman ที่เปลี่ยน (แทนค่าใน L ปกติ)
const PALATAL: Record<number, string> = { 3: 'j', 16: 'ch', 9: 'ch', 10: 'jj' }

type Syll = { L: number; V: number; T: number } // T = -1 ถ้าไม่มี final

// แยกพยางค์ Hangul (가..힣) → index onset/vowel/final
function parseSyll(ch: string): Syll | null {
  const cp = ch.codePointAt(0)!
  if (cp < 0xac00 || cp > 0xd7a3) return null // ไม่ใช่พยางค์ Hangul precomposed
  const s = cp - 0xac00
  const final = s % 28
  return {
    L: Math.floor(Math.floor(s / 28) / 21),
    V: Math.floor(s / 28) % 21,
    T: final === 0 ? -1 : final - 1, // แมปเป็น final jamo index (U+11A8+)
  }
}

export async function toReading(text: string): Promise<string | null> {
  // แยกเป็น token: พยางค์ Hangul หรือตัวอักษรอื่น (ละติน/ช่องว่าง/วรรคตอน) ผ่านไปเลย
  type Tok = { s?: Syll; raw?: string }
  const toks: Tok[] = []
  for (const ch of text.normalize('NFC')) {
    const s = parseSyll(ch)
    if (s) toks.push({ s })
    else toks.push({ raw: ch })
  }

  // ทำสำเนา onset/final/vowel ที่จะถูกดัดแปลงตามกฎ (null = ไม่ใช่พยางค์)
  const onset: (number | null)[] = toks.map((t) => t.s ? t.s.L : null)
  const final_: (number | null)[] = toks.map((t) => t.s ? t.s.T : null)
  const vowel: (number | null)[] = toks.map((t) => t.s ? t.s.V : null)
  // onset ที่ถูก liaison ส่งมา → เก็บเป็น roman string เลย (เพราะ palatalization เปลี่ยนค่า)
  const onsetOverride: (string | null)[] = new Array(toks.length).fill(null)

  // หา index ของพยางค์ Hangul ถัดไป
  const nextSyll = (i: number) => {
    for (let k = i + 1; k < toks.length; k++) if (toks[k].s) return k
    return -1
  }

  // pass 1: ประมวล final ของแต่ละพยางค์ ณ รอยต่อกับพยางค์ถัดไป
  const outFinal: string[] = new Array(toks.length).fill('')
  for (let i = 0; i < toks.length; i++) {
    if (!toks[i].s) continue
    const f = final_[i]!
    if (f === -1) continue // ไม่มี final
    const j = nextSyll(i)
    const hasNext = j !== -1
    const onNext = hasNext ? onset[j]! : -1
    const vNext = hasNext ? vowel[j]! : -1
    const r = T_REPR[f] // เสียงตัวแทน k/t/p/n/l/m/ng

    if (hasNext && onNext === 11 /* ㅇ → liaison */) {
      const moveOnset = T_LAST_TO_ONSET[f]
      outFinal[i] = T_REMAIN[f] === -1 ? '' : T_REPR[T_REMAIN[f]]
      // palatalize ตัวที่ขยับไปถ้าสระถัดไปเป็น ㅣ (index 20)
      onsetOverride[j] = (vNext === 20 && PALATAL[moveOnset]) ? PALATAL[moveOnset] : L[moveOnset]
      continue
    }
    if (hasNext && (onNext === 2 /* ㄴ */ || onNext === 6 /* ㅁ */)) {
      // nasalization: stop → nasal
      outFinal[i] = r === 'k' ? 'ng' : r === 't' ? 'n' : r === 'p' ? 'm' : r
      continue
    }
    if (hasNext && onNext === 5 /* ㄹ → lateralization: ㄴ กลายเป็น ㄹ */) {
      outFinal[i] = r === 'n' ? 'l' : r
      continue
    }
    // ทั่วไป: neutralize ตามตัวแทน
    outFinal[i] = r
  }

  // pass 2: โรมันไทซ์แต่ละพยางค์ + ปล่อยตัวอักษรอื่นผ่าน
  let out = ''
  let prevLiquid = false
  const renderOnset = (i: number) => {
    if (onsetOverride[i] !== null) return onsetOverride[i] as string
    const on = onset[i] as number
    if (on === 5 /* ㄹ */ && prevLiquid) return 'l' // geminate หลัง liquid (신라 → 실라, 난로 → 날로)
    return L[on]
  }
  for (let i = 0; i < toks.length; i++) {
    if (!toks[i].s) {
      const raw = toks[i].raw!
      out += raw
      if (/\s/.test(raw)) prevLiquid = false // ข้ามช่องว่าง → ไม่สืบทอดสถานะ liquid
      continue
    }
    const f = outFinal[i]
    out += renderOnset(i) + V[vowel[i] as number] + f
    prevLiquid = f === 'l'
  }
  return out.trim() || null
}
