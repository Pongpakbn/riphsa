import { describe, it, expect } from 'vitest'
import { clampLevel, countUnits, guessLevel } from '@/lib/level'

describe('clampLevel', () => {
  it('จำนวนเต็ม 1-3 ผ่าน (ทั้ง number และ string จากไฟล์)', () => {
    expect(clampLevel(1)).toBe(1)
    expect(clampLevel(3)).toBe(3)
    expect(clampLevel('2')).toBe(2)
  })

  it('นอกขอบ / ทศนิยม / ขยะ → undefined (= ยังไม่ระบุ)', () => {
    for (const bad of [0, 4, -1, 2.5, 'x', '', null, undefined, {}]) {
      expect(clampLevel(bad)).toBeUndefined()
    }
  })
})

describe('countUnits — หน่วยคำต่างกันตามระบบเขียน', () => {
  it('ภาษาเว้นวรรค: นับ token ตรงๆ', () => {
    expect(countUnits('I am 11 years old')).toBe(5)
    expect(countUnits('Could you tell me where the station is?')).toBe(8)
  })

  it('มีคำอ่าน → ใช้คำอ่าน (โรมาจิ/พินอินเว้นวรรคตามคำ แม้ตัวจริงเป็น CJK)', () => {
    expect(countUnits('時間がありません', 'jikan ga arimasen')).toBe(3)
    expect(countUnits('你好吗', 'nǐ hǎo ma')).toBe(3)
  })

  it('CJK ไม่มีคำอ่าน → ประมาณ ~1.6 อักษร/คำ (สั้นสุด = 1)', () => {
    expect(countUnits('你好吗')).toBe(2) // 3 อักษร / 1.6 → ceil = 2
    expect(countUnits('今天天气很好')).toBe(4) // 6 อักษร → ceil(3.75) = 4
  })

  it('เกาหลีเว้นวรรคเอง → นับ token', () => {
    expect(countUnits('시간이 없어요')).toBe(2)
  })

  it('คำเดี่ยว = 1 · ว่าง = 0', () => {
    expect(countUnits('hello')).toBe(1)
    expect(countUnits('', '')).toBe(0)
  })
})

describe('guessLevel — ประโยค (แถบตามจำนวนหน่วยคำ)', () => {
  it('สั้น ≤5 → 1 · กลาง 6-9 → 2 · ยาว ≥10 → 3', () => {
    expect(guessLevel('sentence', 'Nice to meet you')).toBe(1)
    expect(guessLevel('sentence', 'Could you tell me where the station is?')).toBe(2)
    expect(guessLevel('sentence', 'I was wondering if you could tell me where the nearest train station is')).toBe(3)
  })

  it('ภาษา CJK วัดผ่านคำอ่านได้แถบเดียวกัน', () => {
    expect(guessLevel('sentence', '時間がありません', 'jikan ga arimasen')).toBe(1)
    expect(guessLevel('sentence', 'すみませんが、駅への行き方を教えていただけませんか', 'sumimasen ga eki e no ikikata o oshiete itadakemasen ka')).toBe(3)
  })
})

describe('guessLevel — คำศัพท์ (คำเดี่ยวดูความยาว วลีดูจำนวนหน่วย)', () => {
  it('คำสั้น → 1 · กลาง → 2 · ยาว → 3', () => {
    expect(guessLevel('vocab', 'hello')).toBe(1)
    expect(guessLevel('vocab', 'beautiful')).toBe(2)
    expect(guessLevel('vocab', 'entertainment')).toBe(3)
  })

  it('CJK คำเดี่ยวสั้น → 1 (นับอักษรแทนหน่วยคำ)', () => {
    expect(guessLevel('vocab', '時間', 'かんじ')).toBe(1)
  })

  it('2 หน่วย = คำประสม → 2 · ≥3 หน่วย = วลี → 3', () => {
    expect(guessLevel('vocab', 'train station')).toBe(2)
    expect(guessLevel('vocab', 'as soon as possible')).toBe(3)
  })
})
