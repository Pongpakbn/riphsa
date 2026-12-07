import { describe, expect, it } from 'vitest'
import file from '../scripts/data/extra/en-patterns.json'
import { CHAPTER_ORDER } from './starter-path'
import { sanitizeSentence } from './db/validate'
import type { Sentence } from './types'

describe('บทเรียนเสริม en-patterns', () => {
  const list = file.data.en.sentences
  it('id และประโยคไม่ซ้ำ ทุกประโยคมีคำแปลและอยู่ในบทที่รู้จัก', () => {
    expect(new Set(list.map((s) => s.id)).size).toBe(list.length)
    expect(new Set(list.map((s) => s.sentence)).size).toBe(list.length)
    for (const s of list) {
      expect(s.thai).not.toBe('')
      expect(CHAPTER_ORDER).toContain(s.category)
      // ผ่านตัวตรวจเดียวกับการนำเข้าจริงโดยข้อความไม่ถูกตัด
      expect(sanitizeSentence(s as Sentence)).toMatchObject({ sentence: s.sentence, thai: s.thai, note: s.note, category: s.category })
    }
  })
})
