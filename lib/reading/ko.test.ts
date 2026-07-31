import { describe, it, expect } from 'vitest'
import { toReading } from '@/lib/reading/ko'

describe('ko romanization (Revised Romanization)', () => {
  it('안녕하세요 → annyeonghaseyo', async () => {
    expect(await toReading('안녕하세요')).toBe('annyeonghaseyo')
  })

  it('ละติน/ช่องว่าง/วรรคตอน ผ่านไปเลย', async () => {
    expect(await toReading('Hi! 안녕')).toBe('Hi! annyeong')
  })

  it('ว่าง → null', async () => {
    expect(await toReading('   ')).toBe(null)
  })
})
