import { describe, it, expect } from 'vitest'
import { buildSearchIndex, corpusForShelves, hasQMatch, suggestTypos } from '@/lib/vault-search'
import { searchNorm } from '@/lib/utils'
import type { LangData } from '@/lib/types'

const corpus: LangData = {
  sentences: [
    { id: 's1', sentence: 'Hello there!', thai: 'สวัสดี', note: 'ทักทายทั่วไป', category: 'daily' },
    { id: 's2', sentence: 'Good morning', thai: 'อรุณสวัสดิ์', note: '', category: 'daily' },
  ],
  vocab: [
    { id: 'v1', word: 'greeting', pos: 'n.', thai: 'การทักทาย', example: 'a warm greeting' },
    { id: 'v2', word: 'coffee', pos: 'n.', thai: 'กาแฟ', example: 'coffee please' },
  ],
}

describe('buildSearchIndex', () => {
  it('normalize ทุก field (ตัวพิมพ์/วรรคตอน) แล้วต่อด้วย newline ต่อรายการ', () => {
    const idx = buildSearchIndex(corpus)
    expect(idx.sentences.get('s1')).toContain('hello there')
    expect(idx.sentences.get('s1')).not.toContain('!')
    expect(idx.sentences.get('s1')).toContain('สวัสดี')
    expect(idx.sentences.get('s1')).toContain('ทักทายทั่วไป') // note ก็ค้นได้
  })

  it('รวมช่อง reading กับ example ของคำศัพท์', () => {
    const idx = buildSearchIndex({
      sentences: [],
      vocab: [{ id: 'v1', word: '안녕', reading: 'annyeong', pos: 'intj.', thai: 'สวัสดี', example: '안녕하세요' }],
    })
    expect(idx.vocab.get('v1')).toContain('annyeong') // reading
    // เกาหลีถูก NFD สลายเป็น jamo ใน haystack — query ก็ normalize ทางเดียวกันจึงยังค้นเจอ
    expect(idx.vocab.get('v1')).toContain(searchNorm('안녕하세요')) // example
  })
})

describe('corpusForShelves', () => {
  it('q ว่าง → คืนข้อมูลเดิมทั้งก้อน (shelves = ภาพรวมทั้งหมด)', () => {
    const idx = buildSearchIndex(corpus)
    expect(corpusForShelves(corpus, idx, '')).toBe(corpus)
  })

  it('มี q → เห็นเฉพาะรายการที่ haystack มี q (ค้นข้าม field ได้)', () => {
    const idx = buildSearchIndex(corpus)
    const out = corpusForShelves(corpus, idx, 'hello')
    expect(out.sentences.map((s) => s.id)).toEqual(['s1'])
    expect(out.vocab).toEqual([])
  })

  it('ค้นคำไทยเจอผ่านช่อง thai', () => {
    const idx = buildSearchIndex(corpus)
    const out = corpusForShelves(corpus, idx, 'กาแฟ')
    expect(out.vocab.map((v) => v.id)).toEqual(['v2'])
  })
})

describe('hasQMatch', () => {
  it('q ว่าง → true เสมอ (ไม่มีคำค้น = ไม่ต้องเสนอ typo)', () => {
    expect(hasQMatch(corpus, buildSearchIndex(corpus), '')).toBe(true)
  })

  it('เจอในคลัง → true แม้รายการนั้นจะโดนตัวกรองการ์ด (โปรด/คั่นหน้า/แท็ก) กีดออก — hasMatch ดูแค่ q', () => {
    // regression: เดิม hasMatch คิดจาก list ที่กรองแล้ว → ค้นคำที่มีจริงตอนเปิดกรองเฉพาะโปรด โดนเสนอ typo ผิด ๆ
    const idx = buildSearchIndex(corpus)
    expect(hasQMatch(corpus, idx, searchNorm('good'))).toBe(true)
  })

  it('ไม่มีจริง → false', () => {
    const idx = buildSearchIndex(corpus)
    expect(hasQMatch(corpus, idx, searchNorm('zzz'))).toBe(false)
  })
})

describe('suggestTypos', () => {
  it('คำค้นสั้นกว่า 3 → ไม่เสนอ (noise สูง)', () => {
    expect(suggestTypos('he', corpus, false)).toEqual([])
  })

  it('ผลค้นปกติเจออยู่แล้ว → ไม่เสนอ', () => {
    expect(suggestTypos('helo', corpus, true)).toEqual([])
  })

  it('พิมพ์ผิดเล็กน้อย → เสนอ token ใกล้สุด (คืนคำ original ไม่ใช่คำ normalize)', () => {
    // 'helo' (len 4, maxD 1) ใกล้ 'Hello' (d=1)
    expect(suggestTypos('helo', corpus, false)).toEqual(['Hello'])
  })

  it('ตัดที่ 3 ข้อเสนอ', () => {
    const many: LangData = {
      sentences: [
        { id: '1', sentence: 'cat', thai: 'แมว', note: '', category: 'animal' },
        { id: '2', sentence: 'bat', thai: 'ค้างคาว', note: '', category: 'animal' },
        { id: '3', sentence: 'hat', thai: 'หมวก', note: '', category: 'thing' },
        { id: '4', sentence: 'rat', thai: 'หนู', note: '', category: 'animal' },
      ],
      vocab: [],
    }
    expect(suggestTypos('aat', many, false)).toEqual(['cat', 'bat', 'hat'])
  })

  it('token ที่ normalize แล้วตรงคำค้นเป๊ะ → ข้าม (เพราะค้นปกติควรเจอ)', () => {
    expect(suggestTypos('hello', corpus, false)).toEqual([])
  })

  it('คำซ้ำ (normalize แล้วเหมือนกัน) เสนอครั้งเดียว', () => {
    const dup: LangData = {
      sentences: [{ id: '1', sentence: 'Hello world', thai: '', note: '', category: 'x' }],
      vocab: [{ id: '2', word: 'hello', pos: '', thai: '', example: '' }],
    }
    expect(suggestTypos('helo', dup, false)).toEqual(['Hello'])
  })

  it('คำไทยพิมพ์ผิดก็เสนอได้', () => {
    const thai: LangData = {
      sentences: [{ id: '1', sentence: 'สวัสดี', thai: 'hello', note: '', category: 'x' }],
      vocab: [],
    }
    expect(suggestTypos('สวัสดีคับ', thai, false)).toEqual(['สวัสดี'])
  })

  it('คำค้นยาวระดับย่อหน้า (>60) → ไม่เสนอ (did-you-mean ไม่มีความหมาย + เลี่ยง DP ฟรีทั้งคลัง)', () => {
    const longQ = searchNorm('hello world this is a long pasted lyric verse line one more time '.repeat(3))
    expect(longQ.length).toBeGreaterThan(60)
    expect(suggestTypos(longQ, corpus, false)).toEqual([])
  })
})
