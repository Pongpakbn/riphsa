import { describe, it, expect } from 'vitest'
import { pickVoice, voiceQuality } from '@/lib/speech-voice'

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

describe('voiceQuality', () => {
  it('เสียง network ได้คะแนนมากกว่าเสียงในเครื่องที่ชื่อเหมือนกัน', () => {
    expect(voiceQuality(v('X', 'en-US', false))).toBeGreaterThan(voiceQuality(v('X', 'en-US', true)))
  })
})
