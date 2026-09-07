import { describe, it, expect } from 'vitest'
import { scoreTyping } from '@/lib/text-diff'

describe('scoreTyping — ภาษาละติน', () => {
  it('ตรงเป๊ะ (ต่างแค่วรรคตอน) → 100 เทียบกับ target', () => {
    const r = scoreTyping('I am 11 years old', 'I am 11 years old.')
    expect(r.score).toBe(100)
    expect(r.matchedAgainst).toBe('target')
  })

  it('ต่างตัวพิมพ์/เครื่องหมายวรรคตอน → ยัง 100 (searchNorm)', () => {
    const r = scoreTyping('HELLO WORLD', 'Hello, World!')
    expect(r.score).toBe(100)
  })

  it('ผิดหนึ่งคำ → คะแนนตกพอดี + diff มี miss', () => {
    const r = scoreTyping('I am ten years old', 'I am eleven years old')
    expect(r.score).toBe(80) // 4/5 คำ
    expect(r.diff.some((d) => d.type === 'miss')).toBe(true)
  })

  it('อัมเลาท์: พิมพ์แบบไม่มีเครื่องหมายตรงกับฐานอักษร (schön ≡ schon)', () => {
    const r = scoreTyping('Ich bin schon hier', 'Ich bin schön hier')
    expect(r.score).toBe(100)
  })
})

describe('scoreTyping — เทียบคำอ่าน (reading)', () => {
  it('ญี่ปุ่น: พิมพ์โรมาจิ → เทียบกับ reading ได้ 100 แทนที่จะ 0 จากอักษรคันจิ', () => {
    const r = scoreTyping('jikan ga arimasen', '時間がありません。', 'jikan ga arimasen')
    expect(r.score).toBe(100)
    expect(r.matchedAgainst).toBe('reading')
  })

  it('จีน: pinyin ไม่มีวรรณยุกต์ตรงกับ reading ที่มีวรรณยุกต์', () => {
    const r = scoreTyping('ni hao', '你好', 'nǐ hǎo')
    expect(r.score).toBe(100)
    expect(r.matchedAgainst).toBe('reading')
  })

  it('โรมาจิผิดตัวสะกด → คะแนนต่อกว่าแบบถูก (diff ทำงานระดับคำ)', () => {
    const r = scoreTyping('jikan ga arimasen', '時間がありません。', 'jikan ga arimasen desu')
    expect(r.score).toBeLessThan(100)
    expect(r.score).toBeGreaterThan(0)
  })

  it('เกาหลี: พิมพ์ฮันกึลตรงๆ → ชนะทาง target ไม่ใช่ reading', () => {
    const r = scoreTyping('시간이 없어요', '시간이 없어요', 'sigan-i eopseoyo')
    expect(r.score).toBe(100)
    expect(r.matchedAgainst).toBe('target')
  })

  it('ไม่มี reading ให้เทียบ → เทียบ target เสมอ', () => {
    const r = scoreTyping('hello', 'hello')
    expect(r.matchedAgainst).toBe('target')
  })
})

describe('scoreTyping — ขอบ', () => {
  it('พิมพ์ว่าง → 0 คะแนน', () => {
    const r = scoreTyping('', 'hello world')
    expect(r.score).toBe(0)
  })

  it('reading ว่างเปล่า → ไม่ถูกใช้เทียบ', () => {
    const r = scoreTyping('hello', 'hello', '   ')
    expect(r.matchedAgainst).toBe('target')
    expect(r.score).toBe(100)
  })
})
