// ตัวจัดตารางทบทวนแบบเว้นช่วง (SM-2-lite) — pure ทั้งไฟล์ ไม่มี React/DB เพื่อทดสอบได้ง่าย
// หลักการ: ผู้เรียนกดคะแนนตัวเองหลังเห็นเฉลย (1=อีกครั้ง 2=ยาก 3=ได้ 4=ง่าย)
// → ปรับ ease (ความง่ายของการ์ด) + interval (ระยะห่างถึงรอบถัดไป) ตามสูตร SM-2 แบบปรับให้เบามือ
// ตั้งใจใช้ค่าคงที่ตรงไปตรงมา ไม่อิง full SM-2 (repetition tracking) — แก้สูตรที่เดียวที่นี่ มี test คุม

import type { Grade, LangData, Sentence, SrsState, Vocab } from '@/lib/types'

// ---- ค่าคงที่ของตัวจัดตาราง (ทุกค่าหน่วยเป็น "วัน" ยกเว้นที่ระบุ) ----

export const EASE_START = 2.5 // ease เริ่มต้นของการ์ดใหม่ (ค่ามาตรฐาน SM-2)
export const EASE_MIN = 1.3 // ต่ำกว่านี้การ์ดจะ "โดนเว้นระยะสั้นตลอด" จนน่าเบื่อ — clamp ไว้
export const EASE_MAX = 3.0 // กัน ease พุ่งจากการกด "ง่าย" รัวๆ จน interval โตไร้ลิมิต
export const INTERVAL_MAX_DAYS = 365 // รอบทบทวนไกลสุด ~1 ปี — นานกว่านี้ควรถือว่าจำแล้ว
export const AGAIN_MINUTES = 10 // ตอบ "อีกครั้ง" → เจอใหม่เร็วมากในรอบถัดไป (เป็นนาที ไม่ใช่วัน)

// การปรับ ease ต่อคะแนน — ลบเยอะกว่าบวก (SM-2 ดั้งเดิมก็คิดแบบนี้: จำไม่ได้แปลว่าการ์ดยากจริง)
const EASE_DELTA: Record<Grade, number> = { 1: -0.2, 2: -0.15, 3: 0, 4: 0.15 }

const MIN_PER_DAY = 1 / (24 * 60)
const AGAIN_INTERVAL = AGAIN_MINUTES * MIN_PER_DAY

export function clampEase(ease: number): number {
  return Math.min(EASE_MAX, Math.max(EASE_MIN, ease))
}

function clampInterval(days: number): number {
  return Math.min(INTERVAL_MAX_DAYS, Math.max(AGAIN_INTERVAL, days))
}

// เลขคูณ interval แล้วปัดเป็น 2 ตำแหน่ง — กันค่าทศนิยมยาวๆ จากการคูณสะสมรั่วไหลลง DB/JSON
function round2(n: number): number {
  return Math.round(n * 100) / 100
}

// ปัดตามสเกลของค่า: ตั้งแต่ 1 วันขึ้นไปปัด 2 ตำแหน่ง — ต่ำกว่า 1 วัน (ช่วง Again ~นาที)
// ต้องคงความละเอียดระดับนาทีไว้ ไม่งั้น round2 จะปัด 10 นาที (0.0069 วัน) เป็น 14.4 นาที
function roundInterval(days: number): number {
  return days < 1 ? days : round2(days)
}

// ---- แกนกลาง: คำนวณสถานะใหม่จากคะแนน ----
// prev = undefined ถือเป็นการ์ดใหม่ (เพิ่งเข้าระบบทบทวนครั้งแรก)
// การ์ดใหม่ให้ interval สั้น (1 วัน / 4 วัน) เพื่อให้เจอซ้ำเร็วตอนยังไม่เคยชิน
export function gradeSrs(prev: SrsState | undefined, rating: Grade, now: Date = new Date()): SrsState {
  // ทบทวนก่อนถึงกำหนด (โหมดฝึก ทั้งหมด/โปรด/คั่นหน้า ทบทวนการ์ดที่ยังไม่ due ได้) แล้ว "จำได้" →
  // ไม่ขยาย interval/ease: ยังไม่ได้พิสูจน์ว่าจำได้ข้ามช่วงเวลาที่นัดไว้ — ถ้าคูณ interval ทุกครั้ง
  // ฝึกซ้ำ 5 รอบในวันเดียวจะดัน 1 วัน → ~98 วัน การ์ดหายไปจนลืม; ตอบ "อีกครั้ง" ยังนับเต็ม (ลืมจริงคือข้อมูลจริง)
  if (prev && rating !== 1 && now.getTime() < new Date(prev.dueAt).getTime()) {
    return { ...prev, lastReviewedAt: now.toISOString() }
  }

  // ค่าตั้งต้น: การ์ดใหม่เริ่มจาก ease มาตรฐาน, การ์ดเดิมสืบต่อค่าเดิม
  const easeBefore = prev?.ease ?? EASE_START
  const ease = clampEase(easeBefore + EASE_DELTA[rating])

  let intervalDays: number
  if (!prev) {
    // การ์ดใหม่: ไม่มี interval เดิมให้คูณ — ให้ค่าตั้งต้นตามคะแนนโดยตรง
    intervalDays = rating === 1 ? AGAIN_INTERVAL : rating === 2 || rating === 3 ? 1 : 4
  } else if (rating === 1) {
    // ลืม → กลับไปเจอเร็ว + นับ lapse (ไม่รีเซ็ต ease เป็นค่าเริ่มต้น — เคารพประวัติของการ์ด)
    intervalDays = AGAIN_INTERVAL
  } else {
    // จำได้: interval ใหม่ = interval เดิม × ตัวคูณ (Hard บังคับ ×1.2, Good ×ease, Easy ×ease×1.3)
    // floor 1 วัน — กัน "จำได้" แต่ได้ interval ติดลบ/ต่ำกว่า 1 วันจาก interval เดิมที่เป็นค่า Again (10 นาที)
    const multiplier = rating === 2 ? 1.2 : rating === 3 ? easeBefore : easeBefore * 1.3
    intervalDays = Math.max(1, prev.intervalDays * multiplier)
  }

  const clamped = roundInterval(clampInterval(intervalDays))
  // lapse = "ลืมของที่เคยจำได้" — การ์ดใหม่เพิ่งเจอครั้งแรกยังไม่นับ (ไม่มีประวัติให้พัง)
  return {
    intervalDays: clamped,
    ease: round2(ease),
    dueAt: new Date(now.getTime() + clamped * 86_400_000).toISOString(),
    lapses: (prev?.lapses ?? 0) + (rating === 1 && prev ? 1 : 0),
    lastReviewedAt: now.toISOString(),
  }
}

// คะแนนที่ทบทวน ณ เวลา at "เก่ากว่าหรือเท่ากับ" สถานะที่มีอยู่แล้ว → ไม่ต้องใช้ (ข้ามการ์ดนั้น)
// ใช้ตอน replay session จากคิวออฟไลน์: (1) มีการทบทวนใหม่กว่าเขียนไปก่อนแล้ว → ห้ามเอาของเก่าทับ
// (2) ส่งซ้ำ (ส่งสำเร็จแต่ response หาย → client ส่งอีกรอบ เวลาเดิม) → lastReviewedAt เท่ากันพอดี = ข้าม ไม่นับซ้ำ
export function isStaleReview(prev: SrsState | undefined, at: Date): boolean {
  return prev !== undefined && new Date(prev.lastReviewedAt).getTime() >= at.getTime()
}

// ---- การคำนวณ "ค้างทบทวนวันนี้" (client-side บน corpus ที่โหลดแล้ว — ไม่ใช้ DB ตอน render) ----

// การ์ดนี้ถึงคิวทบทวนแล้วหรือยัง — การ์ดใหม่ (ไม่มีสถานะ) ไม่นับเป็น due
// เพราะ "due" หมายถึงระบบนัดเจอแล้วแต่ยังไม่ได้ทำ ต่างจากการ์ดใหม่ที่ผู้เรียนเลือกเองว่าจะเพิ่มวันนี้ (มี cap ของมันเอง)
export function isDue(item: { srs?: SrsState }, now: Date = new Date()): boolean {
  if (!item.srs) return false
  return new Date(item.srs.dueAt).getTime() <= now.getTime()
}

export function dueReviewCount(data: LangData, now: Date = new Date()): number {
  return data.sentences.filter((s) => isDue(s, now)).length + data.vocab.filter((v) => isDue(v, now)).length
}

// แยกคลังออกเป็น 4 กองตามสถานะทบทวน — ใช้สร้าง deck "ค้างวันนี้" และนับจำนวนโชว์ UI
export type DueSplit = {
  dueSentences: Sentence[]
  dueVocab: Vocab[]
  newSentences: Sentence[]
  newVocab: Vocab[]
}

export function splitByDue(data: LangData, now: Date = new Date()): DueSplit {
  return {
    dueSentences: data.sentences.filter((s) => isDue(s, now)),
    dueVocab: data.vocab.filter((v) => isDue(v, now)),
    newSentences: data.sentences.filter((s) => !s.srs),
    newVocab: data.vocab.filter((v) => !v.srs),
  }
}

// ---- พรีวิวระยะบนปุ่มให้คะแนน ("เจออีก 3 วัน") ----
// ผู้เรียนต้องเห็นผลของปุ่มก่อนกด ไม่งั้น "ยาก/ได้/ง่าย" เป็นคำลอยๆ ที่ตีความไม่เหมือนกัน
// คิดจาก dueAt ใหม่ − now (ไม่ใช่ intervalDays) ให้ครอบกรณีทบทวนก่อนกำหนดที่ gradeSrs คงสถานะเดิมไว้ด้วย

export type IntervalUnit = 'minute' | 'hour' | 'day' | 'month' | 'year'

export function nextReviewInMs(prev: SrsState | undefined, rating: Grade, now: Date = new Date()): number {
  return Math.max(0, new Date(gradeSrs(prev, rating, now).dueAt).getTime() - now.getTime())
}

// ปัดระยะเป็นหน่วยเดียวที่คนอ่านเข้าใจทันที — ไม่ต้องแม่นระดับนาที แค่พอให้ตัดสินใจกดปุ่ม
export function intervalUnit(ms: number): { value: number; unit: IntervalUnit } {
  const min = ms / 60_000
  if (min < 60) return { value: Math.max(1, Math.round(min)), unit: 'minute' }
  const hr = min / 60
  if (hr < 22) return { value: Math.round(hr), unit: 'hour' }
  const day = hr / 24
  if (day < 30) return { value: Math.max(1, Math.round(day)), unit: 'day' }
  if (day < 365) return { value: Math.round(day / 30), unit: 'month' }
  return { value: Math.round((day / 365) * 10) / 10, unit: 'year' }
}
