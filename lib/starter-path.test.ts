import { describe, expect, it } from 'vitest'
import { chapters, currentChapter, orderNewPool } from './starter-path'
import type { Sentence, SrsState, Vocab } from './types'

const srs: SrsState = { intervalDays: 1, ease: 2.5, dueAt: '2026-12-08T00:00:00.000Z', lapses: 0, lastReviewedAt: '2026-12-07T00:00:00.000Z' }
const sen = (id: string, category: string, extra: Partial<Sentence> = {}): Sentence => ({ id, sentence: id, thai: id, note: '', category, ...extra })
const voc = (id: string): Vocab => ({ id, word: id, pos: 'n.', thai: id, example: '', level: 1 })
const ids = (list: { id: string }[]) => list.map((x) => x.id)

const list = [sen('work1', 'work'), sen('rest2', 'restaurant', { level: 2 }), sen('rest1', 'restaurant', { level: 1 }), sen('intro1', 'intro'), sen('movie1', 'movie'), sen('none1', '')]

describe('chapters', () => {
  it('เรียงตามเส้นทาง หมวดไม่รู้จักต่อท้าย ไม่นับประโยคไม่มีหมวด', () => {
    expect(ids(chapters(list))).toEqual(['intro', 'restaurant', 'work', 'movie'])
  })
})

describe('currentChapter', () => {
  const done = chapters([sen('a', 'intro', { srs }), sen('b', 'daily'), sen('c', 'work')])
  it('ข้ามบทที่จบแล้ว', () => {
    expect(currentChapter(done, '')?.id).toBe('daily')
  })
  it('ใช้บทที่เลือกเอง แต่บทที่จบแล้วกลับเป็นอัตโนมัติ', () => {
    expect(currentChapter(done, 'work')?.id).toBe('work')
    expect(currentChapter(done, 'intro')?.id).toBe('daily')
  })
  it('จบทุกบทแล้วคืน null', () => {
    expect(currentChapter(chapters([sen('a', 'intro', { srs })]), '')).toBeNull()
  })
})

describe('orderNewPool', () => {
  it('ประโยคตามบทจากง่ายไปยาก แล้วค่อยคำศัพท์', () => {
    expect(ids(orderNewPool(list, [voc('v1')]))).toEqual(['intro1', 'rest1', 'rest2', 'work1', 'movie1', 'none1', 'v1'])
  })
  it('บทที่เลือกเองมาก่อน', () => {
    expect(ids(orderNewPool(list, [], 'restaurant')).slice(0, 3)).toEqual(['rest1', 'rest2', 'intro1'])
  })
})
