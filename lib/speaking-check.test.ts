import { describe, expect, it } from 'vitest'
import { daysUntilNextCheck } from './speaking-check'

describe('daysUntilNextCheck', () => {
  it('ยังไม่เคยอัด = ถึงรอบแล้ว', () => {
    expect(daysUntilNextCheck([], '2026-12-07')).toBe(0)
  })
  it('นับจากครั้งล่าสุด ครบ 30 วันถึงรอบใหม่', () => {
    expect(daysUntilNextCheck(['2026-11-01', '2026-12-01'], '2026-12-07')).toBe(24)
    expect(daysUntilNextCheck(['2026-11-07'], '2026-12-07')).toBe(0)
  })
})
