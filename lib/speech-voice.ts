// เลือกเสียง TTS ของ browser ที่ "สมจริงที่สุด" สำหรับภาษาหนึ่ง — pure (ไม่แตะ window) เทสต์ node env ได้
// เดิม useSpeak หยิบเสียงตัวแรกที่ตรงภาษา ซึ่งมักเป็นเสียงหุ่นยนต์ของระบบ ทั้งที่ browser มีเสียงดีซ่อนอยู่:
//   Edge = "Microsoft … Online (Natural)", Chrome = "Google …", Apple = "(Enhanced)/(Premium)"
// ลำดับ: ตรงภาษาเป๊ะ (en-US) ชนะ base (en-GB) เสมอ — สำเนียงสำคัญกับผู้เรียน (zh-CN ≠ zh-TW)
// แล้วค่อยเทียบคุณภาพจากชื่อเสียงภายในกลุ่มเดียวกัน

export type VoiceLike = { name: string; lang: string; localService?: boolean }
export type VoiceGender = 'male' | 'female'

// Web Speech API ไม่บอกเพศของเสียง — เดาได้จากชื่อเท่านั้น (Windows/Edge/Apple/Google ภาษาอังกฤษ)
// เครื่องที่ตั้งชื่อเสียงแบบไม่ระบุคน (เช่น Android) จะได้ undefined
const FEMALE_NAMES = /\b(female|zira|aria|jenny|michelle|ana|emma|ava|samantha|allison|susan|victoria|karen|moira|tessa|fiona|veena|kate|serena|hazel|sonia|libby|maisie|catherine|natasha|clara)\b|^google us english$/i
const MALE_NAMES = /\b(male|david|mark|guy|andrew|brian|christopher|eric|roger|steffan|ryan|thomas|george|james|william|liam|daniel|alex|aaron|arthur|gordon|rishi)\b/i

export function voiceGender(v: VoiceLike): VoiceGender | undefined {
  if (FEMALE_NAMES.test(v.name)) return 'female'
  if (MALE_NAMES.test(v.name)) return 'male'
  return undefined
}

// คะแนนคุณภาพจากชื่อ — คำที่ผู้ผลิตใช้ติดป้ายเสียง neural/คุณภาพสูง
const QUALITY_HINTS: Array<[RegExp, number]> = [
  [/natural/i, 4],
  [/neural/i, 4],
  [/premium/i, 4],
  [/enhanced/i, 3],
  [/online/i, 2],
  [/google/i, 2],
]

export function voiceQuality(v: VoiceLike): number {
  let score = 0
  for (const [re, pts] of QUALITY_HINTS) if (re.test(v.name)) score += pts
  // เสียง network (localService=false) ส่วนใหญ่คือเสียง cloud คุณภาพสูงกว่าเสียงในเครื่อง
  if (v.localService === false) score += 1
  return score
}

// lang ของ voice บางเครื่องใช้ "_" (en_US) — normalize ก่อนเทียบ
const norm = (s: string) => s.replace('_', '-').toLowerCase()

// gender = เพศที่ผู้ใช้เลือก มาก่อนสำเนียงและคุณภาพ: ตรงเพศ > ไม่รู้เพศ > คนละเพศ
export function pickVoice<T extends VoiceLike>(voices: T[], tts: string, gender?: VoiceGender): T | undefined {
  const want = norm(tts)
  const base = want.split('-')[0]
  let best: T | undefined
  let bestScore = -1
  for (const v of voices) {
    const l = norm(v.lang)
    const tier = l === want ? 100 : l.split('-')[0] === base ? 0 : -1
    if (tier < 0) continue
    const found = gender ? voiceGender(v) : undefined
    const genderRank = found === undefined ? 1 : found === gender ? 2 : 0
    const score = genderRank * 1000 + tier + voiceQuality(v)
    if (score > bestScore) {
      best = v
      bestScore = score
    }
  }
  return best
}
