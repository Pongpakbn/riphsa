import { describe, it, expect } from 'vitest'
import { compactCorpus } from '@/lib/compact-corpus'
import type { Sentence, Vocab } from '@/lib/types'

const sentence: Sentence = {
  id: '11',
  sentence: 'My favorite subject is English.',
  reading: '',
  thai: 'วิชาที่ผมชอบที่สุดคือภาษาอังกฤษครับ',
  note: '',
  category: 'intro',
  tags: [],
  favorite: false,
  toReview: false,
  createdAt: '2026-01-11T00:00:00.000Z',
  level: undefined,
  srs: undefined,
}

const vocab: Vocab = {
  id: '101',
  word: 'lost',
  reading: '/lɒst/',
  pos: 'adj.',
  thai: 'หลงทาง',
  example: 'We got lost in the old town.',
  exampleThai: '',
  tags: ['travel'],
  favorite: true,
  toReview: false,
  createdAt: '2026-04-11T12:00:00.000Z',
  level: 1,
  srs: { intervalDays: 1, ease: 2.5, dueAt: '2026-11-27T14:25:26.695Z', lapses: 0, lastReviewedAt: '2026-11-26T14:25:26.695Z' },
}

describe('compactCorpus', () => {
  it('drops empty and default fields but keeps required ones even when empty', () => {
    const { sentences } = compactCorpus({ sentences: [sentence], vocab: [] })
    expect(sentences[0]).toEqual({
      id: '11',
      sentence: 'My favorite subject is English.',
      thai: 'วิชาที่ผมชอบที่สุดคือภาษาอังกฤษครับ',
      note: '',
      category: 'intro',
      createdAt: '2026-01-11T00:00:00.000Z',
    })
    expect('srs' in sentences[0]).toBe(false)
  })

  it('keeps values that carry meaning', () => {
    const { vocab: [v] } = compactCorpus({ sentences: [], vocab: [vocab] })
    expect(v).toEqual({
      id: '101',
      word: 'lost',
      reading: '/lɒst/',
      pos: 'adj.',
      thai: 'หลงทาง',
      example: 'We got lost in the old town.',
      tags: ['travel'],
      favorite: true,
      createdAt: '2026-04-11T12:00:00.000Z',
      level: 1,
      srs: vocab.srs,
    })
  })

  it('reads back the same through the client defaults (?? false, ?? "", ?? [])', () => {
    const { sentences: [s] } = compactCorpus({ sentences: [sentence], vocab: [] })
    expect(s.favorite ?? false).toBe(false)
    expect(s.toReview ?? false).toBe(false)
    expect(s.reading ?? '').toBe('')
    expect(s.tags ?? []).toEqual([])
  })
})
