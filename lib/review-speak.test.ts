import { describe, expect, it } from 'vitest'
import { effectiveReviewMode, normalizeReviewMode, suggestGrade } from './review-speak'

describe('review-speak', () => {
  it('ค่าโหมดเพี้ยนกลับเป็นพลิก', () => {
    expect(normalizeReviewMode('speak')).toBe('speak')
    expect(normalizeReviewMode('typing')).toBe('typing')
    expect(normalizeReviewMode('x')).toBe('flip')
    expect(normalizeReviewMode(null)).toBe('flip')
  })
  it('ไม่รองรับไมค์ โหมดพูดตกไปโหมดพิมพ์ โหมดอื่นไม่เปลี่ยน', () => {
    expect(effectiveReviewMode('speak', false)).toBe('typing')
    expect(effectiveReviewMode('speak', true)).toBe('speak')
    expect(effectiveReviewMode('flip', false)).toBe('flip')
  })
  it('แนะนำเกรดตามช่วงคะแนน', () => {
    expect([100, 80].map(suggestGrade)).toEqual([3, 3])
    expect([79, 50].map(suggestGrade)).toEqual([2, 2])
    expect([49, 0].map(suggestGrade)).toEqual([1, 1])
  })
})
