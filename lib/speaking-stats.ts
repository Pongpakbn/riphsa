// ตัวชี้วัดการพูดของวันนี้ — เก็บใน localStorage ของเครื่องนี้ (ไม่ลง DB) เก็บแค่วันเดียว ข้ามวันเริ่มใหม่

export const SPEAKING_STATS_KEY = 'riphsa:speaking-stats'
export const PASS_SCORE = 80
// เวลาฝึกเป็นค่าประมาณ: ครั้งละราว 20 วินาที (ฟัง นึก พูด) ไม่ได้จับเวลาจริง
export const SECONDS_PER_ATTEMPT = 20

export type SpeakingStats = {
  date: string
  attempts: number
  passed: string[] // ประโยคที่พูดผ่านแล้ว — เก็บข้อความเพื่อไม่นับซ้ำเมื่อพูดประโยคเดิมหลายรอบ
}

export function statsForDay(stored: unknown, today: string): SpeakingStats {
  const s = stored as Partial<SpeakingStats> | null
  if (!s || typeof s !== 'object' || s.date !== today) return { date: today, attempts: 0, passed: [] }
  return {
    date: today,
    attempts: typeof s.attempts === 'number' && s.attempts > 0 ? Math.floor(s.attempts) : 0,
    passed: Array.isArray(s.passed) ? s.passed.filter((p): p is string => typeof p === 'string') : [],
  }
}

// result ไม่มี = พูดแบบอิสระ (แชต) นับเป็นครั้งที่พูดอย่างเดียว ไม่มีคะแนน
export function recordAttempt(stored: unknown, today: string, result?: { target: string; score: number }): SpeakingStats {
  const s = statsForDay(stored, today)
  const key = result && result.score >= PASS_SCORE ? result.target.trim().toLowerCase() : ''
  return {
    date: today,
    attempts: s.attempts + 1,
    passed: key && !s.passed.includes(key) ? [...s.passed, key] : s.passed,
  }
}

export function estimatedMinutes(attempts: number): number {
  return attempts > 0 ? Math.max(1, Math.round((attempts * SECONDS_PER_ATTEMPT) / 60)) : 0
}
