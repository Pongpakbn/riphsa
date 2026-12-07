import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import seed from '../scripts/data/en.json'
import { buildLexicon, checkContent, checkSentence, tokenize, UNIT_COUNT } from './unit-content'

const dir = join(__dirname, '..', 'scripts', 'data', 'wordlists')
const lex = buildLexicon(
  readFileSync(join(dir, 'NGSL-Spoken_12_stats.csv'), 'utf8'),
  readFileSync(join(dir, 'NGSL-Spoken_12_lemmatized_for_teaching.csv'), 'utf8'),
)

describe('buildLexicon', () => {
  it('แบ่ง 721 คำเป็น 12 หน่วยตามอันดับความถี่ ไม่มีคำตกหล่น', () => {
    expect(lex.units).toHaveLength(UNIT_COUNT)
    expect(lex.units.flat()).toHaveLength(721)
    expect(new Set(lex.units.flat()).size).toBe(721)
    expect(lex.units[0][0]).toBe('be')
  })
})

describe('checkSentence', () => {
  it('รูปย่อและรูปผันนับเป็นคำหลักเดียวกัน', () => {
    expect(tokenize("I don't know.")).toEqual(['i', 'don', 't', 'know'])
    expect(checkSentence(lex, "I don't know what they want.", 0).ok).toBe(true)
  })

  it('ปฏิเสธคำที่ยังไม่ถึงหน่วย', () => {
    const r = checkSentence(lex, 'I want to go to the hospital.', 0)
    expect(r.problems).toContain('word not taught yet: hospital')
  })

  it('ประโยคต้องมีคำของหน่วยตัวเองอย่างน้อยหนึ่งคำ', () => {
    expect(checkSentence(lex, 'I want to go.', 11).problems).toContain('no word from this unit')
  })

  it('จำกัดความยาว 3 ถึง 12 คำ', () => {
    expect(checkSentence(lex, 'You know.', 0).problems).toContain('too short')
    const long = 'I think that you know that I want to go and see it.'
    expect(checkSentence(lex, long, 0).problems).toContain('too long')
  })

  it('ชื่อและวันที่ใช้ได้ทุกหน่วย', () => {
    expect(checkSentence(lex, 'I think Max will come on Monday.', 0).ok).toBe(true)
  })
})

describe('scripts/data/en.json', () => {
  it('ผ่านกติกาหน่วยทั้ง 12 หน่วย และไม่มีการ์ดคำศัพท์', () => {
    expect(checkContent(lex, seed.data.en.sentences)).toEqual([])
    expect(seed.data.en.vocab).toEqual([])
  })
})
