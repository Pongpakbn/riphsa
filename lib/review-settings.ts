// ค่าตั้งของโหมดทบทวน — pure logic แยกไว้ให้ test ได้
// การเก็บค่าจริง (localStorage) อยู่ที่ lib/use-review-settings.ts
//
// new-per-day: cap กัน "การ์ดใหม่ท่วมการ์ดค้างทบทวน" — อาการคลาสสิกของผู้เริ่มใช้ SRS
// ที่อยากรู้ทุกใบพร้อมกัน แล้วกอง due โตเร็วกว่าที่จะไหวจนหมดมันเล่น
// daily-goal: เป้าจำนวนทบทวนต่อวัน ใช้ใน done-screen (streak + "วันนี้ x/y") — แค่แรงจูงใจเบาๆ ไม่มี badge/แจ้งเตือน

// localStorage key — ชั้นเดียวกับ theme/speech-rate (riphsa:*) รอดจาก logout
export const NEW_PER_DAY_KEY = 'riphsa:new-per-day'

// ตัวเลือกให้เลือก — 3 ระดับ (น้อย=สบาย / กลาง / เยอะ=เร่ง) ตามแบบแผน SPEECH_RATES
export const NEW_PER_DAY_OPTIONS = [5, 10, 20] as const
export type NewPerDay = (typeof NEW_PER_DAY_OPTIONS)[number]

export const DEFAULT_NEW_PER_DAY: NewPerDay = 10

// localStorage โดนแกนมือ/ค่าเก่าไม่ตรง preset → คืน default (ค่าใช้ได้เสมอ)
export function normalizeStoredNewPerDay(v: unknown): NewPerDay {
  return typeof v === 'number' && (NEW_PER_DAY_OPTIONS as readonly number[]).includes(v)
    ? (v as NewPerDay)
    : DEFAULT_NEW_PER_DAY
}

// ป้ายตัวเลือกในเมนู — ตัวเลขล้วน ใช้ร่วมกันทั้ง en/th ไม่ต้องแปล
export function formatNewPerDay(n: NewPerDay): string {
  return `${n}`
}

// ---- เป้าทบทวนต่อวัน (done-screen: streak + "วันนี้ x/y") ----

export const DAILY_GOAL_KEY = 'riphsa:daily-goal'

// 3 ระดับตามแบบแผนเดียวกัน — 10 ใบ ≈ 5 นาที (เบาทุกวันดีกว่าหนักเป็นครั้งคราว)
export const DAILY_GOAL_OPTIONS = [10, 20, 50] as const
export type DailyGoal = (typeof DAILY_GOAL_OPTIONS)[number]

export const DEFAULT_DAILY_GOAL: DailyGoal = 10

export function normalizeStoredDailyGoal(v: unknown): DailyGoal {
  return typeof v === 'number' && (DAILY_GOAL_OPTIONS as readonly number[]).includes(v)
    ? (v as DailyGoal)
    : DEFAULT_DAILY_GOAL
}

export function formatDailyGoal(n: DailyGoal): string {
  return `${n}`
}
