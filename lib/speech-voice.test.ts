import { describe, it, expect } from 'vitest'
import { pickVoice, voiceGender, voiceQuality } from '@/lib/speech-voice'

const v = (name: string, lang: string, localService = true) => ({ name, lang, localService })

describe('pickVoice', () => {
  it('เลือกเสียง Natural ของ Edge ก่อนเสียงระบบ แม้เสียงระบบจะมาก่อนในลิสต์', () => {
    const voices = [v('Microsoft David - English (United States)', 'en-US'), v('Microsoft Aria Online (Natural) - English (United States)', 'en-US', false)]
    expect(pickVoice(voices, 'en-US')?.name).toContain('Aria')
  })

  it('ตรงภาษาเป๊ะชนะ base เสมอ แม้ base จะมีเสียงคุณภาพสูงกว่า (สำเนียงสำคัญ)', () => {
    const voices = [v('Microsoft Xiaoxiao Online (Natural) - Chinese (Taiwan)', 'zh-TW', false), v('Ting-Ting', 'zh-CN')]
    expect(pickVoice(voices, 'zh-CN')?.name).toBe('Ting-Ting')
  })

  it('ไม่มีตรงเป๊ะ → ใช้ base ที่ดีที่สุด / ไม่มีเลย → undefined', () => {
    const voices = [v('Daniel', 'en-GB'), v('Google UK English Female', 'en_GB', false)]
    expect(pickVoice(voices, 'en-US')?.name).toBe('Google UK English Female')
    expect(pickVoice(voices, 'ja-JP')).toBeUndefined()
  })
})

describe('เลือกเสียงตามเพศ', () => {
  const aria = v('Microsoft Aria Online (Natural) - English (United States)', 'en-US', false)
  const david = v('Microsoft David - English (United States)', 'en-US')
  const ukMale = v('Google UK English Male', 'en-GB', false)

  it('เดาเพศจากชื่อ — "Female" ต้องไม่ถูกนับเป็น male', () => {
    expect(voiceGender(v('Google UK English Female', 'en-GB'))).toBe('female')
    expect(voiceGender(v('Google US English', 'en-US'))).toBe('female')
    expect(voiceGender(ukMale)).toBe('male')
    expect(voiceGender(v('English United States', 'en-US'))).toBeUndefined()
  })

  it('เพศมาก่อนคุณภาพและสำเนียง', () => {
    expect(pickVoice([aria, david], 'en-US', 'male')).toBe(david)
    expect(pickVoice([aria, david], 'en-US', 'female')).toBe(aria)
    expect(pickVoice([aria, ukMale], 'en-US', 'male')).toBe(ukMale)
  })

  it('ไม่มีเพศที่เลือก → เสียงไม่รู้เพศก่อนคนละเพศ และยังได้เสียงเสมอ', () => {
    const unknown = v('English United States', 'en-US')
    expect(pickVoice([aria, unknown], 'en-US', 'male')).toBe(unknown)
    expect(pickVoice([aria], 'en-US', 'male')).toBe(aria)
  })
})

describe('voiceQuality', () => {
  it('เสียง network ได้คะแนนมากกว่าเสียงในเครื่องที่ชื่อเหมือนกัน', () => {
    expect(voiceQuality(v('X', 'en-US', false))).toBeGreaterThan(voiceQuality(v('X', 'en-US', true)))
  })
})
