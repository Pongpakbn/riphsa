import { describe, it, expect } from 'vitest'
import { isUsableCachedArticle } from '@/lib/article-cache'
import type { Article } from '@/lib/types'

const article: Article = {
  id: '2026-09-03-easy',
  date: '2026-09-03',
  level: 'easy',
  title: 'A Tiny Morning',
  topic: 'Daily life',
  type: 'story',
  wordCount: 120,
  paragraphs: ['First paragraph.', 'Second paragraph.'],
  keyVocab: [
    { word: 'tiny', pos: 'adj.', thai: 'เล็กมาก', example: 'a tiny cat', exampleThai: 'แมวตัวเล็ก' },
  ],
}

const envelope = { v: 1, lang: 'en', date: article.date, savedAt: 1_700_000_000_000, article }

describe('isUsableCachedArticle', () => {
  it('รับซองที่สมบูรณ์', () => {
    expect(isUsableCachedArticle(envelope, 'en')).toBe(true)
    expect(isUsableCachedArticle(envelope)).toBe(true) // ไม่ระบุ lang = ไม่กรอง
  })

  it('ปฏิเสธ v ผิดรุ่น / ฟิลด์ซองหาย', () => {
    expect(isUsableCachedArticle({ ...envelope, v: 2 }, 'en')).toBe(false)
    expect(isUsableCachedArticle({ ...envelope, savedAt: 'yesterday' })).toBe(false)
    expect(isUsableCachedArticle(null)).toBe(false)
    expect(isUsableCachedArticle('junk')).toBe(false)
  })

  it('ปฏิเสธถ้า lang ไม่ตรงกับที่ขอ', () => {
    expect(isUsableCachedArticle(envelope, 'ja')).toBe(false)
  })

  it('ปฏิเสธเนื้อบทความที่เสีย — title หาย / paragraphs มี non-string / keyVocab ขยะ', () => {
    expect(isUsableCachedArticle({ ...envelope, article: { ...article, title: '' } })).toBe(false)
    expect(
      isUsableCachedArticle({ ...envelope, article: { ...article, paragraphs: ['ok', 42] } }),
    ).toBe(false)
    expect(
      isUsableCachedArticle({ ...envelope, article: { ...article, keyVocab: [{ word: 'x' }] } }),
    ).toBe(false)
    expect(isUsableCachedArticle({ ...envelope, article: { ...article, paragraphs: 'nope' } })).toBe(false)
  })
})
