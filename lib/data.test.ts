import { describe, it, expect } from 'vitest'
import {
  normalizeSentence,
  normalizeVocab,
  normalizeLangData,
  buildExport,
  parseImport,
  uid,
} from '@/lib/data'
import type { Sentence, Vocab, LangData } from '@/lib/types'

// createdAt fallback สำหรับข้อมูลเก่า = epoch (1970) จะไปอยู่ท้ายสุดเวลาเรียงวันที่
const EPOCH = new Date(0).toISOString()

// default ของ field SRS เมื่อข้อมูลเก่าไม่มี — ใช้ซ้ำในหลาย assertion
const SRS_DEFAULTS = { srsDue: '', srsInterval: 0, srsEase: 0, srsReps: 0, srsLapses: 0, srsState: null }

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
  it('เติม field ใหม่ให้ครบเมื่อข้อมูลเก่าไม่มี (รวม SRS)', () => {
    expect(normalizeSentence(baseSentence)).toEqual({
      ...baseSentence,
      reading: '',
      tags: [],
      favorite: false,
      createdAt: EPOCH,
      ...SRS_DEFAULTS,
    })
  })

  it('คงค่าที่ส่งมา ไม่เขียนทับ (รวม SRS)', () => {
    const full: Sentence = {
      ...baseSentence,
      reading: 'həˈloʊ',
      tags: ['greeting'],
      favorite: true,
      createdAt: '2024-01-01T00:00:00.000Z',
      srsDue: '2024-06-01T00:00:00.000Z',
      srsInterval: 5.5,
      srsEase: 2.5,
      srsReps: 3,
      srsLapses: 1,
      srsState: 2,
    }
    expect(normalizeSentence(full)).toEqual(full)
  })
})

describe('normalizeVocab', () => {
  it('เติม field ใหม่ให้ครบ (รวม SRS)', () => {
    expect(normalizeVocab(baseVocab)).toEqual({
      ...baseVocab,
      reading: '',
      tags: [],
      favorite: false,
      createdAt: EPOCH,
      ...SRS_DEFAULTS,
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

describe('export / import round-trip', () => {
  const data: Record<string, LangData> = {
    en: {
      // ตั้งใจไม่ใส่ field ใหม่ (reading/tags/favorite/createdAt) เพื่อทดสอบว่า import จะ normalize ให้
      sentences: [baseSentence],
      vocab: [baseVocab],
    },
  }

  it('buildExport → JSON → parseImport กลับมาเป็นข้อมูลที่ normalize แล้ว', () => {
    const json = JSON.stringify(buildExport(data))
    const back = parseImport(json)
    expect(back).toEqual({
      en: {
        sentences: [{ ...baseSentence, reading: '', tags: [], favorite: false, createdAt: EPOCH, ...SRS_DEFAULTS }],
        vocab: [{ ...baseVocab, reading: '', tags: [], favorite: false, createdAt: EPOCH, ...SRS_DEFAULTS }],
      },
    })
  })

  it('buildExport ติดป้าย version: 2', () => {
    expect(buildExport(data).version).toBe(2)
  })

  it('รับไฟล์ v1 เก่า (ไม่มี field SRS) ได้ — normalize เติม default ให้', () => {
    const v1 = JSON.stringify({
      app: 'riphsa',
      version: 1,
      exportedAt: EPOCH,
      data: { en: { sentences: [baseSentence], vocab: [baseVocab] } },
    })
    const back = parseImport(v1)
    expect(back.en.sentences[0]).toMatchObject(SRS_DEFAULTS)
  })

  it('รักษา field SRS จากไฟล์ v2 (round-trip ครบ)', () => {
    const withSrs: Record<string, LangData> = {
      en: {
        sentences: [{ ...baseSentence, ...{ srsDue: '2024-06-01T00:00:00.000Z', srsInterval: 5.5, srsEase: 2.5, srsReps: 3, srsLapses: 1, srsState: 2 } }],
        vocab: [],
      },
    }
    const back = parseImport(JSON.stringify(buildExport(withSrs)))
    expect(back.en.sentences[0]).toMatchObject({
      srsInterval: 5.5,
      srsEase: 2.5,
      srsReps: 3,
      srsLapses: 1,
      srsState: 2,
    })
  })

  it('parseImport ทนข้อมูลหลายภาษา', () => {
    const multi: Record<string, LangData> = {
      en: { sentences: [baseSentence], vocab: [] },
      ja: { sentences: [], vocab: [baseVocab] },
    }
    const back = parseImport(JSON.stringify(buildExport(multi)))
    expect(Object.keys(back).sort()).toEqual(['en', 'ja'])
    expect(back.ja.vocab).toHaveLength(1)
  })
})

describe('parseImport ป้องกันไฟล์ผิดรูปแบบ', () => {
  it('throw เมื่อ app ไม่ใช่ riphsa', () => {
    expect(() => parseImport(JSON.stringify({ app: 'other', data: {} }))).toThrow()
  })

  it('throw เมื่อไม่มี data', () => {
    expect(() => parseImport(JSON.stringify({ app: 'riphsa' }))).toThrow()
  })

  it('throw เมื่อ data เป็น null', () => {
    expect(() => parseImport(JSON.stringify({ app: 'riphsa', data: null }))).toThrow()
  })

  it('throw เมื่อ JSON ไม่ valid', () => {
    expect(() => parseImport('{not json')).toThrow()
  })
})
