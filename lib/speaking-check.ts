// วัดผลการพูดเดือนละครั้ง — ตอบคำถามชุดเดิมแล้วฟังเทียบกับครั้งก่อน (ไม่ให้คะแนน ผู้เรียนฟังเอง)

export const CHECK_INTERVAL_DAYS = 30

// คำถามคงที่ทุกครั้ง ไม่งั้นเทียบพัฒนาการไม่ได้
export const CHECK_QUESTIONS = [
  'Tell me about yourself.',
  'What did you do yesterday?',
  'What do you want to do next weekend?',
]

export type SpeakingCheck = { date: string; audio: Blob }

// dates = วันที่ "YYYY-MM-DD" ที่เคยอัดไว้ — คืนจำนวนวันที่เหลือก่อนถึงรอบถัดไป (0 = ถึงรอบแล้ว)
export function daysUntilNextCheck(dates: string[], today: string): number {
  const last = [...dates].sort().at(-1)
  if (!last) return 0
  const passed = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${last}T00:00:00Z`)) / 86_400_000)
  return Math.max(0, CHECK_INTERVAL_DAYS - passed)
}
