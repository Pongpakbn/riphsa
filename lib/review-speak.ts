// โหมดทบทวนแบบพูด — pure logic: โหมดที่จำไว้, โหมดที่ใช้ได้จริงบนเครื่องนี้ และเกรดที่แนะนำจากคะแนนพูด
// คะแนนพูดแค่ "แนะนำ" ผู้เรียนกดเกรดอื่นได้เสมอ (speech recognition ฟังพลาดได้ ไม่ควรตัดสินแทน)

import type { Grade } from '@/lib/types'

export type ReviewMode = 'flip' | 'typing' | 'speak'

export const REVIEW_MODE_KEY = 'riphsa:review-mode'

export function normalizeReviewMode(v: unknown): ReviewMode {
  return v === 'typing' || v === 'speak' ? v : 'flip'
}

// เครื่องไม่รองรับ speech recognition → ใช้โหมดพิมพ์แทน โดยไม่ทับค่าที่จำไว้ (เครื่องอื่นยังได้โหมดพูด)
export function effectiveReviewMode(stored: ReviewMode, speechSupported: boolean): ReviewMode {
  return stored === 'speak' && !speechSupported ? 'typing' : stored
}

// เกณฑ์เดียวกับป้ายคะแนนพูด (speakScoreMeta): 80+ จำได้ · 50-79 ยาก · ต่ำกว่านั้น ลืม
export function suggestGrade(score: number): Grade {
  if (score >= 80) return 3
  if (score >= 50) return 2
  return 1
}
