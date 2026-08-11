// ชนิดข้อมูลของคลัง — แยกไว้ต่างหากเพื่อให้ page.tsx และ component ต่าง import ใช้ร่วมกัน

// field ใหม่ (tags/favorite/createdAt) ทำเป็น optional
// เพื่อให้ข้อมูลเก่าใน localStorage และโค้ดสร้างออบเจกต์เดิมยังใช้ได้ —
// ใช้ normalizeSentence/normalizeVocab (ใน lib/data.ts) เติม default ก่อนใช้งานจริง

export type Sentence = {
  id: string
  sentence: string
  reading?: string // คำอ่าน/โรมาจิ (pinyin, furigana, romanization) — optional สำหรับภาษา non-Latin
  thai: string
  note: string
  category: string
  tags?: string[]
  favorite?: boolean
  toReview?: boolean
  createdAt?: string
}

export type Vocab = {
  id: string
  word: string
  reading?: string // คำอ่าน/โรมาจิ (pinyin, furigana, romanization) — optional สำหรับภาษา non-Latin
  pos: string
  thai: string
  example: string
  tags?: string[]
  favorite?: boolean
  toReview?: boolean
  createdAt?: string
}

export type LangData = { sentences: Sentence[]; vocab: Vocab[] }
