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

describe('บทสนทนา (turns) ใน cache', () => {
  const dialogueArticle: Article = {
    ...article,
    type: 'dialogue',
    paragraphs: [],
    turns: [
      { speaker: 'Anna', text: 'Hi!' },
      { speaker: 'Bell', text: 'Hello there.' },
    ],
  }
  const dialogueEnvelope = { ...envelope, article: dialogueArticle }

  it('รับบทสนทนาที่ไม่มีย่อหน้าเลย (paragraphs ว่างแต่มี turns ครบ)', () => {
    expect(isUsableCachedArticle(dialogueEnvelope, 'en')).toBe(true)
  })

  it('รับบทความ prose ที่มี turns แนบมาด้วย (โมเดลให้ทั้งคู่)', () => {
    expect(
      isUsableCachedArticle({ ...envelope, article: { ...article, turns: [{ speaker: 'A', text: 'Hi' }] } }, 'en'),
    ).toBe(true)
  })

  it('ปฏิเสธ turns ที่เสีย — ไม่ใช่ array / speaker ไม่ใช่ string / text ว่าง / array เปล่า', () => {
    expect(isUsableCachedArticle({ ...envelope, article: { ...article, turns: 'nope' } })).toBe(false)
    expect(isUsableCachedArticle({ ...envelope, article: { ...article, turns: [{ speaker: 42, text: 'hi' }] } })).toBe(false)
    expect(
      isUsableCachedArticle({ ...envelope, article: { ...article, turns: [{ speaker: 'A', text: '' }] } }),
    ).toBe(false)
    expect(isUsableCachedArticle({ ...envelope, article: { ...article, turns: [] } })).toBe(false)
  })

  it('ปฏิเสธเมื่อไม่มีเนื้อเลย — paragraphs ว่างและไม่มี turns', () => {
    expect(isUsableCachedArticle({ ...envelope, article: { ...dialogueArticle, turns: undefined } })).toBe(false)
    expect(isUsableCachedArticle({ ...envelope, article: { ...article, paragraphs: [] } })).toBe(false)
  })
})
