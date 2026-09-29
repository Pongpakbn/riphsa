import { describe, it, expect } from 'vitest'
import { srsFromRow, srsToRow, type SrsFlatRow } from '@/lib/db/srs-rows'
import { EASE_START } from '@/lib/srs'
import type { SrsState } from '@/lib/types'

const flat: SrsFlatRow = {
  srsIntervalDays: 4,
  srsEase: 2.65,
  srsDueAt: new Date('2026-09-20T03:00:00.000Z'),
  srsLapses: 2,
  srsLastReviewedAt: new Date('2026-09-16T03:00:00.000Z'),
}

const state: SrsState = {
  intervalDays: 4,
  ease: 2.65,
  dueAt: '2026-09-20T03:00:00.000Z',
  lapses: 2,
  lastReviewedAt: '2026-09-16T03:00:00.000Z',
}

describe('srsFromRow (แถวแบน → SrsState)', () => {
  it('แถวครบ → object เป๊ะ (Date → ISO string)', () => {
    expect(srsFromRow(flat)).toEqual(state)
  })

  it('ease/lapses หลุดเป็น null → เติม default ตามตัวจัดตาราง', () => {
    expect(srsFromRow({ ...flat, srsEase: null, srsLapses: null })).toEqual({ ...state, ease: EASE_START, lapses: 0 })
  })

  it('คอลัมน์หลักเป็น null = การ์ดใหม่ (undefined)', () => {
    expect(srsFromRow({ ...flat, srsIntervalDays: null })).toBeUndefined()
    expect(srsFromRow({ ...flat, srsDueAt: null })).toBeUndefined()
    expect(srsFromRow({ ...flat, srsLastReviewedAt: null })).toBeUndefined()
  })
})

describe('srsToRow (SrsState → แถวแบน)', () => {
  it('state เต็ม → Date ครบทุกคอลัมน์', () => {
    expect(srsToRow(state)).toEqual(flat)
  })

  it('ไม่มีสถานะ → null ทั้งชุด (INSERT รายการใหม่)', () => {
    expect(srsToRow(undefined)).toEqual({
      srsIntervalDays: null,
      srsEase: null,
      srsDueAt: null,
      srsLapses: null,
      srsLastReviewedAt: null,
    })
  })

  it('ไป-กลับได้: srsToRow → srsFromRow คืน state เดิม', () => {
    expect(srsFromRow(srsToRow(state))).toEqual(state)
  })
})
