import { describe, it, expect } from 'vitest'
import { extractTtsAudio } from '@/lib/gemini-client'

describe('extractTtsAudio', () => {
  it('ดึง base64 จาก step model_output → content type audio', () => {
    const json = {
      steps: [
        { type: 'user_input', content: [{ type: 'text', text: 'hi' }] },
        { type: 'model_output', content: [{ type: 'audio', data: 'UklGRg==' }] },
      ],
    }
    expect(extractTtsAudio(json)).toBe('UklGRg==')
  })

  it('รูปร่างผิด/ไม่มีเสียง → null ไม่ throw', () => {
    expect(extractTtsAudio(null)).toBeNull()
    expect(extractTtsAudio({ steps: 'x' })).toBeNull()
    expect(extractTtsAudio({ steps: [{ type: 'model_output', content: [{ type: 'text', text: 'no audio' }] }] })).toBeNull()
  })
})
