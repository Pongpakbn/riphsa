import { describe, it, expect } from 'vitest'
import { toReading } from '@/lib/reading/ko'

describe('ko romanization (ตามเสียงจริง)', () => {
  it('안녕하세요 → annyeonghaseyo (ไม่มี assimilation)', async () => {
    expect(await toReading('안녕하세요')).toBe('annyeonghaseyo')
  })

  it('ละติน/ช่องว่าง/วรรคตอน ผ่านไปเลย', async () => {
    expect(await toReading('Hi! 안녕')).toBe('Hi! annyeong')
  })

  it('ว่าง → null', async () => {
    expect(await toReading('   ')).toBe(null)
  })

  // liaison + palatalization: ㅅ ท้ายพยางค์ขยับขึ้น onset ก่อน ㅣ → เปลี่ยนเป็น ㅊ
  it('같이 → gachi (palatalization ㅅ→ㅊ)', async () => {
    expect(await toReading('같이')).toBe('gachi')
  })

  // neutralization: ㅆ ท้าย + พยัญชนะต้นถัดไป → ลดรูปเป็น t
  it('있다 → itda (neutralization ㅆ→t)', async () => {
    expect(await toReading('있다')).toBe('itda')
  })

  // liaison: ㄱ ท้ายขยับขึ้น onset ของพยางค์ ㅇ ถัดไป
  it('먹어 → meogeo (liaison ㄱ→onset)', async () => {
    expect(await toReading('먹어')).toBe('meogeo')
  })

  // liaison กับกลุ่ม final: ㄺ → ㄹ ค้าง, ㄱ ขยับขึ้น onset
  it('닭이 → dalgi (liaison กลุ่ม ㄺ)', async () => {
    expect(await toReading('닭이')).toBe('dalgi')
  })

  // lateralization: ㄴ + ㄹ → ㄹㄹ (render 'll')
  it('신라 → silla (lateralization)', async () => {
    expect(await toReading('신라')).toBe('silla')
  })

  // nasalization: ㅍ ก่อน ㅁ → ㅁ
  it('앞마당 → ammadang (nasalization ㅍ→ㅁ)', async () => {
    expect(await toReading('앞마당')).toBe('ammadang')
  })

  // neutralization ท้ายประโยค
  it('일본 → ilbon (final ㄹ ท้าย + neutralize)', async () => {
    expect(await toReading('일본')).toBe('ilbon')
  })
})
