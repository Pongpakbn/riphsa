import { describe, it, expect } from 'vitest'
import {
  ARTICLE_TYPES,
  ARTICLE_LIMIT,
  TOPIC_POOL,
  articleIdFor,
  articleTypeForDate,
  buildArticleSystemPrompt,
  buildArticleUserPrompt,
  buildDefineSystemPrompt,
  coerceArticle,
  coerceDefinition,
  isArticleLang,
  todayBangkok,
  topicForDate,
} from '@/lib/article'
import { assertKey } from '@/lib/db/validate'

// สร้างวันที่ถัดไป n วันจากจุดตั้งต้น (UTC — ใช้ป้อนระบบหมุนหัวข้อที่รับ "YYYY-MM-DD" ตรงๆ)
const dateAfter = (start: string, days: number) =>
  new Date(new Date(`${start}T00:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10)

describe('todayBangkok', () => {
  it('ชั่วโมงกลางวัน UTC = วันเดิมในไทย', () => {
    expect(todayBangkok(new Date('2026-09-02T10:00:00Z'))).toBe('2026-09-02')
  })

  it('UTC 17:00 เป็นต้นไป (เที่ยงคืน+ ของไทย) = วันถัดไป', () => {
    expect(todayBangkok(new Date('2026-09-02T17:00:00Z'))).toBe('2026-09-03')
    expect(todayBangkok(new Date('2026-09-02T18:30:00Z'))).toBe('2026-09-03')
  })

  it('ก่อน 17:00 UTC ยังเป็นวันเดิม', () => {
    expect(todayBangkok(new Date('2026-09-02T16:59:59Z'))).toBe('2026-09-02')
  })
})

describe('articleIdFor', () => {
  it('รูปแบบ `${date}-${level}` และผ่าน assertKey (ใช้เป็น PK ได้)', () => {
    const id = articleIdFor('2026-09-02', 'easy')
    expect(id).toBe('2026-09-02-easy')
    expect(() => assertKey('id', id)).not.toThrow()
  })
})

describe('การหมุนประเภท/หัวข้อตามวันที่', () => {
  it('วันเดียวกันได้ค่าเดิมเสมอ (deterministic)', () => {
    expect(articleTypeForDate('2026-09-02')).toEqual(articleTypeForDate('2026-09-02'))
    expect(topicForDate('2026-09-02')).toBe(topicForDate('2026-09-02'))
  })

  it('4 วันต่อเนื่องครบทุกประเภท (วนตามวันในสัปดาห์)', () => {
    const ids = [0, 1, 2, 3].map((i) => articleTypeForDate(dateAfter('2026-09-02', i)).id)
    expect(new Set(ids).size).toBe(ARTICLE_TYPES.length)
    expect(ids.every((id) => ARTICLE_TYPES.some((t) => t.id === id))).toBe(true)
  })

  it('24 วันต่อเนื่องวนครบทั้ง pool และ pool ไม่มีหัวข้อซ้ำ', () => {
    const topics = Array.from({ length: TOPIC_POOL.length }, (_, i) => topicForDate(dateAfter('2026-09-01', i)))
    expect(new Set(topics).size).toBe(TOPIC_POOL.length)
    expect(new Set(TOPIC_POOL).size).toBe(TOPIC_POOL.length)
  })

  it('วันที่พัง → fallback ตัวแรก ไม่ throw', () => {
    expect(topicForDate('not-a-date')).toBe(TOPIC_POOL[0])
    expect(articleTypeForDate('not-a-date').id).toBe(ARTICLE_TYPES[0].id)
  })
})

describe('buildArticleUserPrompt', () => {
  const recent = [
    { title: 'A Rainy Morning in Chiang Mai', topic: 'Weather', date: '2026-09-01' },
    { title: 'How to Save Money', topic: 'Money & saving', date: '2026-08-31' },
  ]

  it('แปะชื่อเรื่องย้อนหลังทุกเรื่อง + hint ประเภท + หัวข้อ + วันที่', () => {
    const p = buildArticleUserPrompt('a short news-style report', 'Travel', '2026-09-02', recent)
    expect(p).toContain('A Rainy Morning in Chiang Mai')
    expect(p).toContain('How to Save Money')
    expect(p).toContain('a short news-style report')
    expect(p).toContain('Travel')
    expect(p).toContain('2026-09-02')
    expect(p).toContain('do NOT repeat')
  })

  it('ไม่มีประวัติ = ไม่มีบล็อกกันซ้ำ', () => {
    const p = buildArticleUserPrompt('a short story', 'Food & cooking', '2026-09-02', [])
    expect(p).not.toContain('do NOT repeat')
  })
})

describe('บทความหลายภาษา (isArticleLang + prompt ตามภาษา)', () => {
  it('whitelist ครบ 6 ภาษาที่เปิด และกันค่าอื่นทั้งหมด', () => {
    for (const l of ['en', 'ja', 'ko', 'zh', 'id', 'de']) expect(isArticleLang(l)).toBe(true)
    expect(isArticleLang('fr')).toBe(false) // มีในแอปแต่ยังไม่เปิดบทความ
    expect(isArticleLang('')).toBe(false)
    expect(isArticleLang('english')).toBe(false)
  })

  it('prompt ปรับตามภาษา: ชื่อภาษา + กติกาคำอ่านของภาษานั้น', () => {
    expect(buildArticleSystemPrompt('ja')).toContain('Japanese')
    expect(buildArticleSystemPrompt('ja')).toContain('Hepburn romaji')
    expect(buildArticleSystemPrompt('zh')).toContain('pinyin')
    expect(buildArticleSystemPrompt('ko')).toContain('Revised Romanization')
    expect(buildArticleSystemPrompt('en')).toContain('Thai learners of English')
    expect(buildArticleSystemPrompt('en')).not.toContain('Hepburn') // ภาษาอักษรละตินไม่มีคำอ่าน
  })

  it('ja/zh ขอความยาวเป็นจำนวนอักษร (ไม่มีช่องว่างคั่นคำ) — ภาษาอื่นเป็นคำ', () => {
    expect(buildArticleSystemPrompt('zh')).toContain('400–600 characters')
    expect(buildArticleSystemPrompt('de')).toContain('250–400 words')
  })

  it('buildDefineSystemPrompt ปรับตามภาษาเช่นกัน', () => {
    expect(buildDefineSystemPrompt('ja')).toContain('Japanese')
    expect(buildDefineSystemPrompt('ja')).toContain('Hepburn romaji')
    expect(buildDefineSystemPrompt('en')).not.toContain('Hepburn')
  })
})

describe('coerceArticle', () => {
  const raw = {
    title: 'The Missing Umbrella',
    topic: 'Weather',
    type: 'story',
    paragraphs: ['First paragraph.', 'Second paragraph.', 'Third one.'],
    keyVocab: [
      { word: 'umbrella', pos: 'n.', thai: 'ร่ม', example: 'I lost my umbrella.', exampleThai: 'ฉันทำร่มหาย' },
      { word: '', pos: 'n.', thai: 'ว่าง', example: '', exampleThai: '' }, // ไม่มี word → ทิ้ง
      { word: 'wet', pos: 'adj.', thai: '', example: '', exampleThai: '' }, // ไม่มี thai → ทิ้ง
    ],
  }

  it('สร้าง Article เต็มรูป + id จาก date/level + นับ wordCount จาก paragraphs จริง', () => {
    const a = coerceArticle(raw, '2026-09-02', 'easy')!
    expect(a.id).toBe('2026-09-02-easy')
    expect(a.title).toBe('The Missing Umbrella')
    expect(a.paragraphs).toHaveLength(3)
    expect(a.keyVocab).toHaveLength(1)
    expect(a.wordCount).toBe(6) // "First paragraph." ×2 + "Third one." = 2+2+2
  })

  it('clamp field ที่ยาวเกิน + ตัดย่อหน้า/คำเกิน cap', () => {
    const a = coerceArticle(
      {
        ...raw,
        title: 'x'.repeat(ARTICLE_LIMIT.title + 10),
        paragraphs: Array.from({ length: ARTICLE_LIMIT.maxParagraphs + 4 }, () => 'word word'),
        keyVocab: Array.from({ length: ARTICLE_LIMIT.maxKeyVocab + 5 }, () => ({ word: 'w', thai: 'ท' })),
      },
      '2026-09-02',
      'easy',
    )!
    expect(a.title).toHaveLength(ARTICLE_LIMIT.title)
    expect(a.paragraphs).toHaveLength(ARTICLE_LIMIT.maxParagraphs)
    expect(a.keyVocab).toHaveLength(ARTICLE_LIMIT.maxKeyVocab)
  })

  it('ทิ้งย่อหน้าว่างเปล่า', () => {
    const a = coerceArticle({ ...raw, paragraphs: ['First.', '   ', '', 'Last.'] }, '2026-09-02', 'easy')!
    expect(a.paragraphs).toEqual(['First.', 'Last.'])
  })

  it('ไม่มี title / ไม่มี paragraphs เลย → null (ไม่บันทึกของพัง)', () => {
    expect(coerceArticle({ ...raw, title: '   ' }, '2026-09-02', 'easy')).toBeNull()
    expect(coerceArticle({ ...raw, paragraphs: [] }, '2026-09-02', 'easy')).toBeNull()
    expect(coerceArticle({ ...raw, paragraphs: 'no-array' }, '2026-09-02', 'easy')).toBeNull()
    expect(coerceArticle(null, '2026-09-02', 'easy')).toBeNull()
  })

  it('ทนค่า non-string (coerce ด้วย String แบบเดียวกับ clamp ใน gemini)', () => {
    const a = coerceArticle({ ...raw, title: 123, topic: true }, '2026-09-02', 'easy')!
    expect(a.title).toBe('123')
    expect(a.topic).toBe('true')
  })

  it('ภาษา CJK: เก็บ reading ของ keyVocab + นับ wordCount ทีละอักษร (ไม่มีช่องว่างคั่นคำ)', () => {
    const a = coerceArticle(
      {
        title: '雨の朝',
        topic: 'Weather',
        type: 'story',
        paragraphs: ['私は雨が好きです。', '傘を忘れました。'],
        keyVocab: [{ word: '傘', reading: 'kasa', pos: 'n.', thai: 'ร่ม', example: '傘を買いました。', exampleThai: 'ฉันซื้อร่ม' }],
      },
      '2026-09-06',
      'easy',
    )!
    expect(a.keyVocab[0]!.reading).toBe('kasa')
    // 私は雨が好きです(8) + 傘を忘れました(7) — วรรคตอน 。 ไม่นับ
    expect(a.wordCount).toBe(15)
  })

  it('ปนอักษรละตินใน CJK → นับทั้งอักษร CJK และคำละติน', () => {
    const a = coerceArticle({ title: 'コーヒー', paragraphs: ['私は Cafe が好きです。'] }, '2026-09-06', 'easy')!
    expect(a.wordCount).toBe(8) // CJK 7 ตัว (私はが好きです) + "Cafe" 1 คำ
  })
})

describe('coerceDefinition', () => {
  const raw = { pos: 'n.', thai: 'ร่ม', example: 'I lost my umbrella.', exampleThai: 'ฉันทำร่มหาย' }

  it('สร้าง WordDefinition + echo คำที่ถาม + clamp ความยาว', () => {
    const d = coerceDefinition({ ...raw, thai: 'ย'.repeat(ARTICLE_LIMIT.thai + 10) }, 'umbrella')!
    expect(d.word).toBe('umbrella')
    expect(d.thai).toHaveLength(ARTICLE_LIMIT.thai)
    expect(d.example).toBe('I lost my umbrella.')
  })

  it('ความหมายไทยว่าง/ข้อมูลพัง → null (ผู้เรียกแปลงเป็น error)', () => {
    expect(coerceDefinition({ ...raw, thai: '' }, 'umbrella')).toBeNull()
    expect(coerceDefinition(undefined, 'umbrella')).toBeNull()
    expect(coerceDefinition('junk', 'umbrella')).toBeNull()
  })

  it('เก็บ reading ของคำที่ถาม (ภาษาที่ไม่ต้องมี = สตริงว่าง)', () => {
    expect(coerceDefinition({ ...raw, reading: 'kasa' }, '傘')!.reading).toBe('kasa')
    expect(coerceDefinition({ ...raw }, 'umbrella')!.reading).toBe('')
  })
})
