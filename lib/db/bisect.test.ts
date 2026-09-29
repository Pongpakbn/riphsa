import { describe, it, expect, vi } from 'vitest'
import { bisectInsert } from '@/lib/db/bisect'

describe('bisectInsert (bulk insert ทนแถวเสีย)', () => {
  it('ชุดว่าง → 0 และไม่เรียก bulk', async () => {
    const bulk = vi.fn(async () => {})
    expect(await bisectInsert([], bulk)).toBe(0)
    expect(bulk).not.toHaveBeenCalled()
  })

  it('ลงสำเร็จครั้งเดียว → คืนจำนวนแถว ไม่ bisect', async () => {
    const bulk = vi.fn(async () => {})
    expect(await bisectInsert(['a', 'b', 'c'], bulk)).toBe(3)
    expect(bulk).toHaveBeenCalledTimes(1)
  })

  it('พังครั้งแรกแต่รอบสองสำเร็จ (เน็ตสะดุด) → retry ทั้ง chunk ไม่ตัดแถว', async () => {
    const bulk = vi.fn(async () => {}).mockRejectedValueOnce(new Error('network'))
    expect(await bisectInsert(['a', 'b'], bulk)).toBe(2)
    expect(bulk).toHaveBeenCalledTimes(2)
  })

  it('มีแถวเสียแถวเดียวในหลายแถว → ตัดเฉพาะแถวนั้น แถวดีลงครบ', async () => {
    // เก็บเฉพาะ batch ที่ลงสำเร็จจริง (call ที่ throw ไม่นับเป็นข้อมูลใน DB)
    const inserted: string[][] = []
    const bulk = vi.fn(async (rows: string[]) => {
      if (rows.includes('bad')) throw new Error('invalid row')
      inserted.push(rows)
    })
    expect(await bisectInsert(['a', 'bad', 'b'], bulk)).toBe(2)
    expect(inserted.flat().sort()).toEqual(['a', 'b'])
    // แถวเสียถูกลองเดี่ยวๆ จนยอมแพ้
    expect(bulk.mock.calls.some(([rows]) => rows.length === 1 && rows[0] === 'bad')).toBe(true)
  })

  it('แถวเดียวล้มสองรอบ → คืน 0 (ตัดทิ้ง)', async () => {
    const bulk = vi.fn(async () => {
      throw new Error('invalid')
    })
    expect(await bisectInsert(['bad'], bulk)).toBe(0)
    expect(bulk).toHaveBeenCalledTimes(2)
  })
})
