import { describe, it, expect } from 'vitest'
import {
  LIMIT,
  cleanStr,
  assertKey,
  cleanTags,
  safeToDate,
  sanitizeSentence,
  sanitizeVocab,
} from '@/lib/db/validate'
import type { Sentence, Vocab } from '@/lib/types'

const baseSentence: Sentence = {
  id: '1',
  sentence: 'Hello',
  thai: 'สวัสดี',
  note: '',
  category: 'daily',
}

const baseVocab: Vocab = {
  id: '1',
  word: 'Hi',
  pos: 'intj.',
  thai: 'สวัสดี',
  example: 'Hi there',
}

describe('assertKey', () => {
  it('รับ key ที่เป็น alnum/dash/underscore', () => {
    expect(() => assertKey('lang', 'en')).not.toThrow()
    expect(() => assertKey('id', 'a-b_C1')).not.toThrow()
  })

  it('ปฏิเสธค่าว่างและอักขระพิเศษ', () => {
    expect(() => assertKey('lang', '')).toThrow()
    expect(() => assertKey('id', 'a b')).toThrow() // เว้นวรรค
    expect(() => assertKey('id', 'a/b')).toThrow() // path traversal
    expect(() => assertKey('id', '../x')).toThrow()
    expect(() => assertKey('id', 'a.b')).toThrow()
  })
})

describe('cleanStr', () => {
  it('null/undefined → สตริงว่าง', () => {
    expect(cleanStr(null, 10)).toBe('')
    expect(cleanStr(undefined, 10)).toBe('')
  })

  it('coerce ค่าไม่ใช่ string ด้วย String()', () => {
    expect(cleanStr(123, 10)).toBe('123')
  })

  it('clamp ความยาวตาม max', () => {
    expect(cleanStr('abcdef', 3)).toBe('abc')
  })
})

describe('cleanTags', () => {
  it('ไม่ใช่ array → []', () => {
    expect(cleanTags(undefined)).toEqual([])
    expect(cleanTags('not-array')).toEqual([])
    expect(cleanTags(null)).toEqual([])
  })

  it('trim + ตัดตัวว่าง', () => {
    expect(cleanTags([' a ', '', 'b', '   '])).toEqual(['a', 'b'])
  })

  it('จำกัดจำนวนตาม maxTags', () => {
    const many = Array.from({ length: LIMIT.maxTags + 10 }, (_, i) => `t${i}`)
    expect(cleanTags(many)).toHaveLength(LIMIT.maxTags)
  })
})

describe('safeToDate', () => {
  it('ว่าง → เวลาปัจจุบัน', () => {
    const before = Date.now()
    const d = safeToDate(undefined).getTime()
    expect(d).toBeGreaterThanOrEqual(before - 1000)
    expect(d).toBeLessThanOrEqual(Date.now() + 1000)
  })

  it('ISO ที่พัง → เวลาปัจจุบัน', () => {
    const d = safeToDate('not-a-date')
    expect(Number.isNaN(d.getTime())).toBe(false)
  })

  it('ISO ที่ถูกต้อง → คงค่าเดิม', () => {
    expect(safeToDate('2024-06-01T00:00:00.000Z').toISOString()).toBe('2024-06-01T00:00:00.000Z')
  })
})

describe('sanitizeSentence', () => {
  it('category ว่าง → default "daily"', () => {
    const out = sanitizeSentence({ ...baseSentence, category: '' })
    expect(out.category).toBe('daily')
  })

  it('coerce favorite/toReview เป็น boolean', () => {
    const out = sanitizeSentence({ ...baseSentence, favorite: 1 as unknown as boolean, toReview: undefined })
    expect(out.favorite).toBe(true)
    expect(out.toReview).toBe(false)
  })

  it('id รูปแบบไม่ถูกต้อง → throw', () => {
    expect(() => sanitizeSentence({ ...baseSentence, id: 'a b' })).toThrow()
    expect(() => sanitizeSentence({ ...baseSentence, id: '' })).toThrow()
  })

  it('clamp field ที่ยาวเกิน limit', () => {
    const long = 'x'.repeat(LIMIT.sentence + 10)
    expect(sanitizeSentence({ ...baseSentence, sentence: long }).sentence).toHaveLength(LIMIT.sentence)
  })

  it('คำแปลไทยว่าง/เว้นวรรคล้วน → throw (คำแปลคือสิ่งที่ผู้ใช้ตามหา)', () => {
    expect(() => sanitizeSentence({ ...baseSentence, thai: '' })).toThrow()
    expect(() => sanitizeSentence({ ...baseSentence, thai: '   ' })).toThrow()
  })
})

describe('sanitizeVocab', () => {
  it('coerce boolean + tags สะอาด', () => {
    const out = sanitizeVocab({ ...baseVocab, tags: [' a ', ''], favorite: 0 as unknown as boolean })
    expect(out.tags).toEqual(['a'])
    expect(out.favorite).toBe(false)
  })

  it('id รูปแบบไม่ถูกต้อง → throw', () => {
    expect(() => sanitizeVocab({ ...baseVocab, id: '../x' })).toThrow()
  })

  it('คำแปลไทยว่าง → throw', () => {
    expect(() => sanitizeVocab({ ...baseVocab, thai: '  ' })).toThrow()
  })
})
