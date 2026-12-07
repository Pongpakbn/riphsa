import { describe, expect, it } from 'vitest'
import { SAID_PREFIX, buildChatNote, saidBefore } from './chat-note'

describe('chat-note', () => {
  it('เก็บประโยคเดิมบรรทัดแรก ตามด้วยคำอธิบาย แล้วอ่านกลับได้', () => {
    const note = buildChatNote('I want go\nto cafe', 'ใช้รูปอดีต')
    expect(note).toBe(`${SAID_PREFIX}I want go to cafe\nใช้รูปอดีต`)
    expect(saidBefore(note)).toBe('I want go to cafe')
  })
  it('ไม่มีคำอธิบายก็ยังเก็บประโยคเดิม', () => {
    expect(saidBefore(buildChatNote('He go home', ''))).toBe('He go home')
  })
  it('พิมพ์ไทยมาถาม ไม่นับว่าพูดผิด', () => {
    expect(buildChatNote('ขอเมนูหน่อย', 'คำอธิบาย')).toBe('คำอธิบาย')
    expect(saidBefore(buildChatNote('ขอเมนูหน่อย', 'คำอธิบาย'))).toBeNull()
  })
  it('note ทั่วไป/ว่าง → null', () => {
    expect(saidBefore('Star Wars (1977)')).toBeNull()
    expect(saidBefore('')).toBeNull()
    expect(saidBefore(undefined)).toBeNull()
  })
})
