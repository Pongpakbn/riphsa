import { describe, it, expect } from 'vitest'
import {
  normalizeSentence,
  normalizeVocab,
  normalizeLangData,
  uid,
  isDuplicateSentence,
  isDuplicateVocab,
  hasNormalizedWord,
} from '@/lib/data'
import type { Sentence, Vocab } from '@/lib/types'

// createdAt fallback สำหรับข้อมูลเก่า = epoch (1970) จะไปอยู่ท้ายสุดเวลาเรียงวันที่
const EPOCH = new Date(0).toISOString()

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

describe('normalizeSentence', () => {
  it('เติม field ใหม่ให้ครบเมื่อข้อมูลเก่าไม่มี', () => {
    expect(normalizeSentence(baseSentence)).toEqual({
      ...baseSentence,
      reading: '',
      tags: [],
      favorite: false,
      toReview: false,
      createdAt: EPOCH,
    })
  })

  it('คงค่าที่ส่งมา ไม่เขียนทับ', () => {
    const full: Sentence = {
      ...baseSentence,
      reading: 'həˈloʊ',
      tags: ['greeting'],
      favorite: true,
      toReview: true,
      createdAt: '2024-01-01T00:00:00.000Z',
    }
    expect(normalizeSentence(full)).toEqual(full)
  })
})

describe('normalizeVocab', () => {
  it('เติม field ใหม่ให้ครบ', () => {
    expect(normalizeVocab(baseVocab)).toEqual({
      ...baseVocab,
      reading: '',
      exampleThai: '',
      tags: [],
      favorite: false,
      toReview: false,
      createdAt: EPOCH,
    })
  })
})

describe('normalizeLangData', () => {
  it('undefined → คลังว่าง (กัน crash ตอนยังไม่มีข้อมูลภาษานั้น)', () => {
    expect(normalizeLangData(undefined)).toEqual({ sentences: [], vocab: [] })
  })

  it('nullish arrays → []', () => {
    expect(normalizeLangData({ sentences: undefined as unknown as Sentence[], vocab: undefined as unknown as Vocab[] })).toEqual({ sentences: [], vocab: [] })
  })

  it('normalize ทุกรายการ', () => {
    const out = normalizeLangData({ sentences: [baseSentence], vocab: [baseVocab] })
    expect(out.sentences[0].tags).toEqual([])
    expect(out.vocab[0].favorite).toBe(false)
  })
})

describe('uid', () => {
  it('คืน string ที่ไม่ว่าง', () => {
    expect(typeof uid()).toBe('string')
    expect(uid().length).toBeGreaterThan(0)
  })
})

describe('isDuplicateSentence / isDuplicateVocab (กันบันทึกซ้ำ)', () => {
  const sentences: Sentence[] = [
    { ...baseSentence, id: '1', sentence: 'Hello there!' },
    { ...baseSentence, id: '2', sentence: 'Good morning' },
  ]
  const vocab: Vocab[] = [
    { ...baseVocab, id: '1', word: 'coffee' },
    { ...baseVocab, id: '2', word: 'tea' },
  ]

  it('ซ้ำเป๊ะ → ซ้ำ', () => {
    expect(isDuplicateSentence({ ...baseSentence, id: '9', sentence: 'Good morning' }, sentences)).toBe(true)
    expect(isDuplicateVocab({ ...baseVocab, id: '9', word: 'coffee' }, vocab)).toBe(true)
  })

  it('เทียบแบบ normalized — ต่างตัวพิมพ์/วรรคตอนก็ถือว่าซ้ำ', () => {
    expect(isDuplicateSentence({ ...baseSentence, id: '9', sentence: 'hello there' }, sentences)).toBe(true)
    expect(isDuplicateVocab({ ...baseVocab, id: '9', word: 'Coffee' }, vocab)).toBe(true)
  })

  it('ของใหม่ → ไม่ซ้ำ', () => {
    expect(isDuplicateSentence({ ...baseSentence, id: '9', sentence: 'Good evening' }, sentences)).toBe(false)
    expect(isDuplicateVocab({ ...baseVocab, id: '9', word: 'milk' }, vocab)).toBe(false)
  })

  it('โหมดแก้ (id เดิม) → ตัวเองไม่นับเป็นซ้ำ', () => {
    expect(isDuplicateSentence({ ...baseSentence, id: '1', sentence: 'HELLO THERE!!' }, sentences)).toBe(false)
    expect(isDuplicateVocab({ ...baseVocab, id: '1', word: 'COFFEE' }, vocab)).toBe(false)
  })
})

describe('hasNormalizedWord (guard ซ้ำแบบเบา — ใช้กับ {id, word} เท่านั้น)', () => {
  const rows = [
    { id: '1', word: 'coffee' },
    { id: '2', word: 'tea' },
  ]

  it('ต่างตัวพิมพ์/วรรคตอน → ถือว่ามีแล้ว', () => {
    expect(hasNormalizedWord('Coffee!', rows)).toBe(true)
  })

  it('ไม่มีคำนี้ → false', () => {
    expect(hasNormalizedWord('milk', rows)).toBe(false)
  })

  it('excludeId ข้ามรายการตัวเอง', () => {
    expect(hasNormalizedWord('COFFEE', rows, '1')).toBe(false)
    expect(hasNormalizedWord('COFFEE', rows, '2')).toBe(true)
  })
})
