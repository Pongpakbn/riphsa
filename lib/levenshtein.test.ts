import { describe, it, expect } from 'vitest'
import { levenshtein, similarity, wordDiff, scoreSpeech } from '@/lib/levenshtein'

describe('levenshtein', () => {
  it('ระยะแก้ไขแบบคลาสสิก', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3)
    expect(levenshtein('flaw', 'lawn')).toBe(2)
    expect(levenshtein('', 'abc')).toBe(3)
    expect(levenshtein('abc', '')).toBe(3)
  })

  it('เหมือนกันทุกตัว → 0', () => {
    expect(levenshtein('same', 'same')).toBe(0)
  })
})

describe('similarity', () => {
  it('ทั้งคู่ว่าง → 1', () => {
    expect(similarity('', '')).toBe(1)
  })

  it('เหมือนกัน → 1', () => {
    expect(similarity('hello', 'hello')).toBe(1)
  })

  it('ค่าลดลงตามความต่าง (0–1)', () => {
    expect(similarity('cat', 'cap')).toBeGreaterThan(0)
    expect(similarity('cat', 'cap')).toBeLessThan(1)
  })
})

describe('wordDiff', () => {
  it('ตรงทั้งหมด → ok หมด', () => {
    expect(wordDiff(['i', 'like', 'cats'], ['i', 'like', 'cats'])).toEqual([
      { value: 'i', type: 'ok' },
      { value: 'like', type: 'ok' },
      { value: 'cats', type: 'ok' },
    ])
  })

  it('substitution → miss (จับได้ ซึ่ง word-overlap เดิมพลาด)', () => {
    const diff = wordDiff(['i', 'like', 'cats'], ['i', 'like', 'dogs'])
    const types = diff.map((d) => d.type)
    // สองคำแรกตรง (ok) คำสุดท้ายพูดผิด (miss) — เดิม word-overlap อาจให้คะแนนเต็ม
    expect(types.filter((t) => t === 'ok')).toHaveLength(2)
    expect(types.filter((t) => t === 'miss')).toHaveLength(1)
  })

  it('พูดเกิน → extra', () => {
    const diff = wordDiff(['hi'], ['hi', 'there'])
    expect(diff.map((d) => d.type)).toContain('extra')
  })

  it('พูดไม่ครบ → miss', () => {
    const diff = wordDiff(['i', 'like', 'cats'], ['i'])
    const miss = diff.filter((d) => d.type === 'miss')
    expect(miss.length).toBe(2)
  })

  it('ทั้งคู่ว่าง → []', () => {
    expect(wordDiff([], [])).toEqual([])
  })
})

describe('scoreSpeech', () => {
  it('เหมือนกันทุกคำ → 100', () => {
    expect(scoreSpeech('I like cats.', 'I like cats').score).toBe(100)
  })

  it('ละเว้นวรรคตอน/ตัวพิมพ์ (normalize)', () => {
    expect(scoreSpeech('Hello, world!', 'hello world').score).toBe(100)
  })

  it('substitution คำเดียว → < 80 (case ที่ word-overlap เดิมพลาด)', () => {
    const r = scoreSpeech('I like cats', 'I like dogs')
    expect(r.score).toBeLessThan(80)
    expect(r.score).toBeGreaterThan(0)
  })

  it('พูดว่าง → 0', () => {
    expect(scoreSpeech('I like cats', '').score).toBe(0)
  })

  it('diff สะท้อนผลจริง', () => {
    const { diff } = scoreSpeech('I like cats', 'I like dogs')
    expect(diff.find((d) => d.value === 'cats')?.type).toBe('miss')
  })

  // ภาษาไร้ช่องว่าง (จีน/ญี่ปุ่น/เกาหลี) — เดิมทั้งประโยคเป็น token เดียว พูดผิด 1 ตัวก็ 0%
  it('CJK (ไร้ช่องว่าง): ตรงทุกตัว → 100', () => {
    expect(scoreSpeech('你好吗', '你好吗').score).toBe(100)
  })

  it('CJK: ผิด 1 ตัวอักษร → ได้เครดิตบางส่วน ไม่ใช่ 0 (เทียบระดับตัวอักษร)', () => {
    const r = scoreSpeech('你好吗', '你好嗎') // 吗 vs 嗎
    expect(r.score).toBeGreaterThan(0)
    expect(r.score).toBeLessThan(100)
  })

  it('CJK: STT แทรกช่องว่างมา → ยังถือว่าตรง (โยนช่องว่างทิ้ง)', () => {
    expect(scoreSpeech('你好吗', '你 好 吗').score).toBe(100)
  })

  // เกาหลี: searchNorm ใช้ NFD ซึ่งแตกพยางค์ฮันกึล 시간 → 시간 (jamo) ต้อง compose กลับเป็นพยางค์
  it('เกาหลี: ตรงทุกพยางค์ → 100 (NFD ไม่ทำให้พัง)', () => {
    expect(scoreSpeech('시간', '시간').score).toBe(100)
  })

  it('เกาหลี: diff เป็นพยางค์ 시/간 ไม่ใช่ jamo แยก ᄉ/ᅵ/ᄀ', () => {
    const { diff } = scoreSpeech('시간', '시간')
    expect(diff).toEqual([
      { value: '시', type: 'ok' },
      { value: '간', type: 'ok' },
    ])
  })

  // charMode ตรวจด้วยสคริปต์ CJK — ประโยคผสมละตินที่มีช่องว่างต้องยังเข้า charMode ไม่ใช่ word mode
  it('ผสมละติน+CJK: charMode ยังทำงาน (ไม่หลุด word mode)', () => {
    expect(scoreSpeech('iPhone 很好用', 'iPhone 很好用').score).toBe(100)
  })
})
