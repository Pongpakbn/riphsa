import { describe, expect, it } from 'vitest'
import { articleReadKey, isArticleReadToday } from './article-read'

describe('article-read', () => {
  it('คีย์แยกตามภาษา', () => {
    expect(articleReadKey('en')).toBe('riphsa:article-read:en')
    expect(articleReadKey('ja')).not.toBe(articleReadKey('en'))
  })
  it('นับว่าอ่านแล้วเฉพาะเมื่อเป็นวันเดียวกับวันนี้', () => {
    expect(isArticleReadToday('2026-12-06', '2026-12-06')).toBe(true)
    expect(isArticleReadToday('2026-12-05', '2026-12-06')).toBe(false)
    expect(isArticleReadToday('', '2026-12-06')).toBe(false)
    expect(isArticleReadToday(null, '2026-12-06')).toBe(false)
    expect(isArticleReadToday(20261206, '2026-12-06')).toBe(false)
  })
})
