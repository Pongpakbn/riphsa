// เพดานการเรียก Gemini — ค่าชุดเดียวที่ใช้ร่วมกันทั้ง cap ฝั่ง client (lib/ai-budget.ts, localStorage)
// และ limiter ฝั่ง server (lib/gemini-rate-limit.ts, ต่อ IP) — สองฝั่งต้องเท่ากันเสมอ
// pure ล้วน (ไม่มี 'use client' / 'server-only' / next/*) จึง import ได้ทั้งสองฝั่ง
// ป้ายข้อความเกินเพดานใช้ errors.rateWindow / errors.rateDay ชุดเดียวกัน

export const AI_WINDOW_MS = 60_000 // หน้าต่าง 1 นาที
export const AI_MAX_PER_WINDOW = 20 // สูงสุด 20 ครั้ง/นาที (กันกดรัว)
export const AI_DAY_MS = 86_400_000
export const AI_MAX_PER_DAY = 300 // สูงสุด 300 ครั้ง/วัน (กันลูป)
