import { describe, expect, it } from 'vitest'
import {
  applyThaiRegister,
  normalizeStoredThaiRegister,
  type ThaiRegister,
} from './thai-register'

// applyThaiRegister — แปลงคำแปลไทยรูปผู้ชายสุภาพ (canonical) เป็นรูปผู้หญิงตอนแสดงผล
describe('applyThaiRegister', () => {
  it('male (default) คืนข้อความเดิมทุกประการ', () => {
    const text = 'ผมอยากตัดผมครับ'
    expect(applyThaiRegister(text, 'male')).toBe(text)
  })

  it('ข้อความว่าง หรือไม่มีคำที่เกี่ยวกับ register คืนตามเดิม', () => {
    expect(applyThaiRegister('', 'female')).toBe('')
    expect(applyThaiRegister('สวัสดี', 'female')).toBe('สวัสดี')
  })

  it('ผม (สรรพนาม) → ฉัน', () => {
    expect(applyThaiRegister('ผมชื่อแม็กซ์', 'female')).toBe('ฉันชื่อแม็กซ์')
    expect(applyThaiRegister('ให้ผมช่วยไหม', 'female')).toBe('ให้ฉันช่วยไหม')
  })

  it('ครับ → ค่ะ ในประโยคบอกเล่า', () => {
    expect(applyThaiRegister('ขอบคุณครับ', 'female')).toBe('ขอบคุณค่ะ')
    expect(applyThaiRegister('ครับ ผมเข้าใจแล้ว', 'female')).toBe('ค่ะ ฉันเข้าใจแล้ว')
  })

  it('ครับ → คะ เมื่อจบคำถามด้วยคำถาม (ไหม/อะไร/เท่าไหร่…)', () => {
    expect(applyThaiRegister('สบายดีไหมครับ', 'female')).toBe('สบายดีไหมคะ')
    expect(applyThaiRegister('ราคาเท่าไหร่ครับ', 'female')).toBe('ราคาเท่าไหร่คะ')
    expect(applyThaiRegister('ไปกับใครครับ', 'female')).toBe('ไปกับใครคะ')
  })

  it('ครับ → คะ เมื่อประโยคมี ? ตามหลัง particle', () => {
    expect(applyThaiRegister('จะไปเที่ยวไหมครับ?', 'female')).toBe('จะไปเที่ยวไหมคะ?')
    expect(applyThaiRegister('จองโต๊ะได้ไหมครับ ?', 'female')).toBe('จองโต๊ะได้ไหมคะ ?')
  })

  it('ประโยคเดียวมีทั้งคำถามและคำตอบ — ตัดสินราย particle ไม่ใช่ทั้งประโยค', () => {
    expect(applyThaiRegister('สบายดีไหมครับ สบายดีครับ', 'female')).toBe('สบายดีไหมคะ สบายดีค่ะ')
  })

  it('ครับผม (คำตอบรับสั้น) → ค่ะฉัน', () => {
    expect(applyThaiRegister('ครับผม', 'female')).toBe('ค่ะฉัน')
  })

  it('กระผม (รูปทางการ) → ฉัน ไม่เหลือเป็น กระฉัน', () => {
    expect(applyThaiRegister('กระผมขออนุญาตครับ', 'female')).toBe('ฉันขออนุญาตค่ะ')
  })

  it('ผม ที่เป็นคำประสมเรื่องเส้นผม ไม่ถูกแปลง (ตัดผม/ย้อมผม/ผมยาว/สระผม)', () => {
    expect(applyThaiRegister('ผมอยากตัดผมครับ', 'female')).toBe('ฉันอยากตัดผมค่ะ')
    expect(applyThaiRegister('อยากย้อมผมสีน้ำตาลครับ', 'female')).toBe('อยากย้อมผมสีน้ำตาลค่ะ')
    expect(applyThaiRegister('ผมยาวไปหน่อยครับ', 'female')).toBe('ผมยาวไปหน่อยค่ะ')
    expect(applyThaiRegister('จะสระผมก่อนครับ', 'female')).toBe('จะสระผมก่อนค่ะ')
  })

  it('สระ/วรรณยุกต์ไทยรอบคำไม่พัง (ไม่ slice กลาง cluster)', () => {
    expect(applyThaiRegister('ผมชอบผัดไทยครับ', 'female')).toBe('ฉันชอบผัดไทยค่ะ')
    expect(applyThaiRegister('ผมจะไปประมาณสามโมงครับ', 'female')).toBe('ฉันจะไปประมาณสามโมงค่ะ')
  })

  it('ผมหลายตำแหน่ง + ครับหลายจุด แปลงครบทุกจุด', () => {
    expect(applyThaiRegister('ผมว่าผมน่าจะไปครับ ผมจะไปพรุ่งนี้ครับ', 'female')).toBe(
      'ฉันว่าฉันน่าจะไปค่ะ ฉันจะไปพรุ่งนี้ค่ะ',
    )
  })
})

// normalizeStoredThaiRegister — ค่าจาก localStorage ต้องได้ค่าใช้ได้เสมอ
describe('normalizeStoredThaiRegister', () => {
  it('ค่าที่ถูกต้องคืนตามเดิม', () => {
    expect(normalizeStoredThaiRegister('male')).toBe<ThaiRegister>('male')
    expect(normalizeStoredThaiRegister('female')).toBe<ThaiRegister>('female')
  })

  it('ค่าแปลกปลอม/เก่า/ว่าง คืน default (male)', () => {
    expect(normalizeStoredThaiRegister('ผู้หญิง')).toBe<ThaiRegister>('male')
    expect(normalizeStoredThaiRegister('')).toBe<ThaiRegister>('male')
    expect(normalizeStoredThaiRegister(1)).toBe<ThaiRegister>('male')
    expect(normalizeStoredThaiRegister(null)).toBe<ThaiRegister>('male')
  })
})
