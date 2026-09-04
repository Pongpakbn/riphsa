import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SPEECH_RATE,
  SPEECH_RATES,
  formatSpeechRate,
  normalizeStoredRate,
  resolveRate,
} from './speech-rate'

describe('resolveRate', () => {
  it('ไม่ส่ง explicit → ได้ base เป๊ะ (แตะปุ่ม = ความเร็วที่ผู้ใช้ตั้ง)', () => {
    expect(resolveRate(undefined, 0.85)).toBe(0.85)
    expect(resolveRate(undefined, 1)).toBe(1)
  })

  it('explicit 1 → base เท่ากับไม่ส่งมา', () => {
    expect(resolveRate(1, 0.7)).toBe(0.7)
  })

  it('ช้า 0.7 กับ base 1 → 0.7 เท่าพฤติกรรมก่อนมี setting (ไม่เปลี่ยนค่าเริ่มต้น)', () => {
    expect(resolveRate(0.7, 1)).toBe(0.7)
  })

  it('ช้า 0.7 กับ base 0.85 → ~0.595 (ช้ากว่า base อีก)', () => {
    expect(resolveRate(0.7, 0.85)).toBeCloseTo(0.595, 10)
  })

  it('ช้า 0.7 กับ base 0.7 → clamp ล่างที่ 0.5', () => {
    expect(resolveRate(0.7, 0.7)).toBe(0.5)
  })

  it('ผลคูณเกิน 2 → clamp บนที่ 2', () => {
    expect(resolveRate(3, 1)).toBe(2)
  })
})

describe('normalizeStoredRate', () => {
  it('ค่าที่ตรง preset ทุกตัวผ่านเป๊ะ', () => {
    for (const r of SPEECH_RATES) expect(normalizeStoredRate(r)).toBe(r)
  })

  it('ค่าแปลกปลอม → กลับ default', () => {
    expect(normalizeStoredRate(0.8)).toBe(DEFAULT_SPEECH_RATE)
    expect(normalizeStoredRate('0.85')).toBe(DEFAULT_SPEECH_RATE)
    expect(normalizeStoredRate(null)).toBe(DEFAULT_SPEECH_RATE)
    expect(normalizeStoredRate(NaN)).toBe(DEFAULT_SPEECH_RATE)
    expect(normalizeStoredRate(0.70000001)).toBe(DEFAULT_SPEECH_RATE)
  })
})

describe('formatSpeechRate', () => {
  it('แสดงเป็น "0.7×", "0.85×", "1×"', () => {
    expect(formatSpeechRate(0.7)).toBe('0.7×')
    expect(formatSpeechRate(0.85)).toBe('0.85×')
    expect(formatSpeechRate(1)).toBe('1×')
  })
})
