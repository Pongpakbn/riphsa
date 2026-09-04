// ค่าความเร็วเสียงอ่าน (TTS) ที่ผู้ใช้เลือกได้ทั้งแอป — pure logic แยกไว้ให้ test ได้
// การเก็บค่าจริง (localStorage) อยู่ที่ lib/use-speech-rate.ts

// localStorage key — ชั้นเดียวกับ theme/saved-words (riphsa:*) รอดจาก logout
export const SPEECH_RATE_KEY = 'riphsa:speak-rate'

// ระดับความเร็วให้เลือก — 3 ระดับพอสำหรับผู้เรียน (มาตรฐานช้า/ปานกลาง/ปกติ)
export const SPEECH_RATES = [0.7, 0.85, 1] as const
export type SpeechRate = (typeof SPEECH_RATES)[number]

export const DEFAULT_SPEECH_RATE: SpeechRate = 1

// explicit = ตัวคูณที่ call site ส่งมา (ไม่ส่ง = 1 ปกติ, SLOW_SPEAK_RATE = "ช้ากว่าปกติ")
// คูณกับ base ที่ผู้ใช้ตั้งแล้ว clamp [0.5, 2] เท่าเดิม — แตะได้ค่า base เป๊ะ
// ส่วน "กดค้าง/ฟังช้า" (0.7) จะช้ากว่า base เสมอ เช่น base 1 → 0.7, base 0.85 → ~0.6, base 0.7 → clamp 0.5
// (อย่าปัดเศษผลคูณ — 0.5949… ส่งให้ utterance.rate ได้ปกติ)
export function resolveRate(explicit: number | undefined, base: number): number {
  return Math.max(0.5, Math.min(2, (explicit ?? 1) * base))
}

// localStorage โดนแกนมือ/ค่าเก่าไม่ตรง preset → คืน default แทน (ค่าใช้ได้เสมอ)
export function normalizeStoredRate(v: unknown): SpeechRate {
  return typeof v === 'number' && (SPEECH_RATES as readonly number[]).includes(v)
    ? (v as SpeechRate)
    : DEFAULT_SPEECH_RATE
}

// ป้ายตัวเลือกในเมนู — ตัวเลขล้วน ใช้ร่วมกันทั้ง en/th ไม่ต้องแปล
export function formatSpeechRate(r: SpeechRate): string {
  return `${r}×`
}
