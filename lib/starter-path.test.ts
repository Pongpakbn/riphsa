import { describe, expect, it } from 'vitest'
import { chapters, currentChapter, orderNewPool, unitNumber } from './starter-path'
import type { Sentence } from './types'

const s = (id: string, category: string, extra: Partial<Sentence> = {}): Sentence => ({
  id,
  sentence: id,
  thai: id,
  note: '',
  category,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...extra,
})
const srs = { dueAt: '2026-01-02T00:00:00.000Z', intervalDays: 1, ease: 2.5, reps: 1, lapses: 0, lastReviewedAt: '2026-01-01T00:00:00.000Z' }

describe('unitNumber', () => {
  it('รู้จักเฉพาะ u01 ถึง u12', () => {
    expect(unitNumber('u01')).toBe(1)
    expect(unitNumber('u12')).toBe(12)
    expect(unitNumber('u13')).toBeNull()
    expect(unitNumber('daily')).toBeNull()
  })
})

describe('chapters', () => {
  it('นับเฉพาะหน่วย เรียงตามเลขหน่วย', () => {
    const list = chapters([s('a', 'u02'), s('b', 'u01', { srs }), s('c', 'u01'), s('d', 'daily')])
    expect(list).toEqual([
      { id: 'u01', total: 2, learned: 1 },
      { id: 'u02', total: 1, learned: 0 },
    ])
  })
})

describe('currentChapter', () => {
  const list = [
    { id: 'u01', total: 2, learned: 2 },
    { id: 'u02', total: 2, learned: 0 },
    { id: 'u03', total: 2, learned: 0 },
  ]
  it('ข้ามหน่วยที่จบแล้ว และใช้หน่วยที่เลือกถ้ายังไม่จบ', () => {
    expect(currentChapter(list, '')?.id).toBe('u02')
    expect(currentChapter(list, 'u03')?.id).toBe('u03')
    expect(currentChapter(list, 'u01')?.id).toBe('u02')
  })
})

describe('orderNewPool', () => {
  const pool = [s('u02-001', 'u02'), s('u01-002', 'u01'), s('u01-001', 'u01'), s('mine', 'daily', { tags: ['chat'] })]
  const ids = (focus = '') => orderNewPool(pool, [], focus).map((x) => x.id)

  it('การ์ดที่ผู้ใช้เก็บเองมาก่อน แล้วตามหน่วย', () => {
    expect(ids()).toEqual(['mine', 'u01-001', 'u01-002', 'u02-001'])
  })

  it('หน่วยที่เลือกมาก่อนหน่วยอื่น แต่ยังหลังการ์ดของผู้ใช้', () => {
    expect(ids('u02')).toEqual(['mine', 'u02-001', 'u01-001', 'u01-002'])
  })
})
