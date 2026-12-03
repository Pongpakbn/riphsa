import { describe, it, expect } from 'vitest'
import { cn, searchNorm } from '@/lib/utils'

describe('cn', () => {
  it('รวม class หลายตัวเป็น string เดียว', () => {
    expect(cn('a', 'b', 'c')).toBe('a b c')
  })

  it('ข้ามค่า falsy', () => {
    expect(cn('a', false, null, undefined, 'b')).toBe('a b')
  })

  it('tailwind-merge: class ที่ขัดแย้งกัน → เอาตัวหลังชนะ', () => {
    expect(cn('p-2', 'p-4')).toBe('p-4')
    expect(cn('text-text-primary', 'text-text-secondary')).toBe('text-text-secondary')
  })
})

describe('searchNorm', () => {
  it('lowercase', () => {
    expect(searchNorm('HeLLo')).toBe('hello')
  })

  it('ลบเครื่องหมายวรรคตอนทุกชนิด', () => {
    expect(searchNorm('Hello, World!')).toBe('hello world')
    expect(searchNorm("don't...")).toBe('dont')
    expect(searchNorm('¿Qué?')).toBe('que') // ¿ และ ? ถูกลบ ส่วน é → e → เหลือ "que"
  })

  it('ลบ diacritic ของอักษรละติน/กรีก (é→e, ñ→n)', () => {
    expect(searchNorm('café')).toBe('cafe')
    expect(searchNorm('niño')).toBe('nino')
    expect(searchNorm('über')).toBe('uber')
  })

  it('ลบ tone mark ของ pinyin (Wǒ hěn → wo hen)', () => {
    // NFD แยก ǒ→o+U+030C, ě→e+U+030C แล้วถูกตัดเพราะอยู่ในช่วง U+0300–U+036F
    expect(searchNorm('Wǒ hěn xǐhuān')).toBe('wo hen xihuan')
  })

  it('รักษาภาษาไทยครบ — สระ/วรรณยุกต์ไทยไม่ถูกตัด', () => {
    expect(searchNorm('สวัสดีครับ')).toBe('สวัสดีครับ')
    expect(searchNorm('ฉันอายุ 11 ปี')).toBe('ฉันอายุ 11 ปี')
  })

  it('ย่อช่องว่าง + trim', () => {
    expect(searchNorm('  a   b  ')).toBe('a b')
  })

  it('string ว่าง → string ว่าง', () => {
    expect(searchNorm('')).toBe('')
  })

  it('เทียบเสียงตรงแม้ต้นฉบับมีเครื่องหมาย (สำหรับ speech matching)', () => {
    expect(searchNorm('I am 11 years old.')).toBe(searchNorm('i am 11 years old'))
  })
})
