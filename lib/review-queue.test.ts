import { describe, it, expect } from 'vitest'
import { parseReviewQueue, serializeReviewQueue, type QueuedReviewSession } from '@/lib/review-queue'

describe('parseReviewQueue', () => {
  it('สายว่าง/null/ไม่ใช่ JSON → []', () => {
    expect(parseReviewQueue(null)).toEqual([])
    expect(parseReviewQueue('')).toEqual([])
    expect(parseReviewQueue('not-json{')).toEqual([])
    expect(parseReviewQueue('{"a":1}')).toEqual([]) // ไม่ใช่ array
  })

  it('รายการครบรูป → ผ่านพร้อม grades ที่สะอาด', () => {
    const raw = JSON.stringify([{ lang: 'ja', grades: [{ kind: 'sentence', id: '1', rating: 3 }], queuedAt: '2026-09-05T00:00:00.000Z' }])
    expect(parseReviewQueue(raw)).toEqual([{ lang: 'ja', grades: [{ kind: 'sentence', id: '1', rating: 3 }], queuedAt: '2026-09-05T00:00:00.000Z' }])
  })

  it('รายการเสีย (lang ผิดรูป / grades ว่าง / ไม่ใช่ object) → ตัดทิ้งเฉพาะรายการนั้น', () => {
    const raw = JSON.stringify([
      { lang: 'a b', grades: [{ kind: 'vocab', id: '1', rating: 2 }] }, // lang ผิดรูป
      { lang: 'en', grades: [] }, // grades ว่าง — ไม่มีประโยชน์ให้ส่ง
      { lang: 'en', grades: [{ kind: 'vocab', id: '1', rating: 9 }] }, // grades ตายหมดหลัง clean
      'nonsense',
      { lang: 'ko', grades: [{ kind: 'sentence', id: '5', rating: 1 }], queuedAt: 'x' }, // queuedAt เสียหาย — ยังใช้ได้
    ])
    const out = parseReviewQueue(raw)
    expect(out).toHaveLength(1)
    expect(out[0].lang).toBe('ko')
  })

  it('เกินเพดาน 20 session → เหลือ 20 รายการล่าสุด', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({
      lang: 'en',
      grades: [{ kind: 'sentence', id: String(i), rating: 3 }],
      queuedAt: '',
    }))
    const out = parseReviewQueue(JSON.stringify(many))
    expect(out).toHaveLength(20)
    expect(out[0].grades[0].id).toBe('10') // 10–29 คือ 20 รายการล่าสุด
  })
})

describe('serializeReviewQueue', () => {
  it('ไป-กลับ (roundtrip) ได้ค่าเดิม', () => {
    const queue: QueuedReviewSession[] = [
      { lang: 'de', grades: [{ kind: 'vocab', id: 'a-b', rating: 4 }], queuedAt: '2026-09-05T00:00:00.000Z' },
    ]
    expect(parseReviewQueue(serializeReviewQueue(queue))).toEqual(queue)
  })

  it('serialize เกินเพดาน → เขียนเฉพาะ 20 รายการล่าสุด', () => {
    const many: QueuedReviewSession[] = Array.from({ length: 25 }, (_, i) => ({
      lang: 'en',
      grades: [{ kind: 'sentence', id: String(i), rating: 2 }],
      queuedAt: '',
    }))
    expect(parseReviewQueue(serializeReviewQueue(many))).toHaveLength(20)
  })
})
