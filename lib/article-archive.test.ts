import { describe, expect, it } from 'vitest'
import { archiveSince, isArchiveId } from './article-archive'

describe('archiveSince', () => {
  it('ย้อน 7 วันนับรวมวันนี้ ข้ามเดือนและปีได้', () => {
    expect(archiveSince('2026-12-07')).toBe('2026-12-01')
    expect(archiveSince('2027-01-03')).toBe('2026-12-28')
  })
})

describe('isArchiveId', () => {
  it('รับเฉพาะ id ในช่วง 7 วันของระดับที่ถูก', () => {
    expect(isArchiveId('2026-12-01-easy', '2026-12-07', 'easy')).toBe(true)
    expect(isArchiveId('2026-11-30-easy', '2026-12-07', 'easy')).toBe(false)
    expect(isArchiveId('2026-12-08-easy', '2026-12-07', 'easy')).toBe(false)
    expect(isArchiveId('2026-12-02-hard', '2026-12-07', 'easy')).toBe(false)
    expect(isArchiveId('x', '2026-12-07', 'easy')).toBe(false)
  })
})
