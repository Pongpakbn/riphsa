// ชนิดข้อมูลของคลัง — แยกไว้ต่างหากเพื่อให้ page.tsx และ component ต่าง import ใช้ร่วมกัน

// field ใหม่ (tags/favorite/createdAt + ชุด SRS) ทำเป็น optional
// เพื่อให้ข้อมูลเก่าใน localStorage และโค้ดสร้างออบเจกต์เดิมยังใช้ได้ —
// ใช้ normalizeSentence/normalizeVocab (ใน lib/data.ts) เติม default ก่อนใช้งานจริง

// state การทบทวน (SRS) ของการ์ด — optional, ไม่มี = ยังไม่เข้าสู่รอบทบทวน
// แมปกับ snapshot ใน lib/srs.ts ผ่าน toSrsSnapshot / snapshotToFields
export type SrsFields = {
  srsDue?: string // ISO ts; ''/undefined = ยังไม่เคยเรียน
  srsInterval?: number
  srsEase?: number
  srsReps?: number
  srsLapses?: number
  srsState?: number | null // 1=learning, 2=review, 3=relearning; null=new
}

export type Sentence = SrsFields & {
  id: string
  sentence: string
  reading?: string // คำอ่าน/โรมาจิ (pinyin, furigana, romanization) — optional สำหรับภาษา non-Latin
  thai: string
  note: string
  category: string
  tags?: string[]
  favorite?: boolean
  createdAt?: string
}

export type Vocab = SrsFields & {
  id: string
  word: string
  reading?: string // คำอ่าน/โรมาจิ (pinyin, furigana, romanization) — optional สำหรับภาษา non-Latin
  pos: string
  thai: string
  example: string
  tags?: string[]
  favorite?: boolean
  createdAt?: string
}

export type LangData = { sentences: Sentence[]; vocab: Vocab[] }
