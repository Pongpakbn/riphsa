// นิยามคอลเลกชันสำหรับมุมมอง "ชั้นหนังสือ" (shelf) — แต่ละชั้น map ลงบน query ของคลังภาษาปัจจุบัน
// แยกจาก lib/languages.ts เพราะต้องใช้ LangData + predicate

import type { LangData, Sentence, Vocab } from "@/lib/types"

// รายการย่อที่ใช้แสดงในกระเบื้องหลังสือ (รวมทั้ง vocab และ sentence ใน type เดียว)
export type ShelfItem = {
  id: string
  kind: "vocab" | "sentence"
  primary: string // ข้อความต่างประเทศ (word | sentence)
  reading?: string
  thai: string
  category?: string
  tags?: string[]
}

export type CollectionId =
  | "vocabulary"
  | "sentences"
  | "movie-quotes"
  | "daily"
  | "to-review"

export type Collection = {
  id: CollectionId
  label: string // ชื่อชั้น (ไทย)
  subtitle?: string // คำบรรยาย (อังกฤษ)
  select: (data: LangData) => ShelfItem[]
}

const fromSentence = (s: Sentence): ShelfItem => ({
  id: s.id,
  kind: "sentence",
  primary: s.sentence,
  reading: s.reading,
  thai: s.thai,
  category: s.category,
  tags: s.tags,
})

const fromVocab = (v: Vocab): ShelfItem => ({
  id: v.id,
  kind: "vocab",
  primary: v.word,
  reading: v.reading,
  thai: v.thai,
  tags: v.tags,
})

const hasTag = (x: { tags?: string[] }, tag: string) => (x.tags ?? []).includes(tag)

// แท็กระบบที่ไม่โชว์บนการ์ด/dropdown กรอง — tag "online" เลิกใช้แล้ว แต่ข้อมูลเก่าใน DB ยังติดอยู่
const HIDDEN_TAGS = new Set(["online"])
export const visibleTags = (tags?: string[]) => (tags ?? []).filter((t) => !HIDDEN_TAGS.has(t))

// เรียงตามลำดับที่ผู้ใช้ตั้ง: Vocabulary, Sentences, Movie quotes, Daily, Words to review
export const COLLECTIONS: Collection[] = [
  {
    id: "vocabulary",
    label: "คำศัพท์",
    subtitle: "Vocabulary",
    select: (d) => d.vocab.map(fromVocab),
  },
  {
    id: "sentences",
    label: "ประโยค",
    subtitle: "Sentences",
    select: (d) => d.sentences.map(fromSentence),
  },
  {
    id: "movie-quotes",
    label: "บทพูดจากหนัง",
    subtitle: "Movie quotes",
    select: (d) => [
      ...d.sentences.filter((s) => hasTag(s, "movie-quote")).map(fromSentence),
      ...d.vocab.filter((v) => hasTag(v, "movie-quote")).map(fromVocab),
    ],
  },
  {
    id: "daily",
    label: "ประโยคประจำวัน",
    subtitle: "Daily expressions",
    select: (d) => d.sentences.filter((s) => s.category === "daily").map(fromSentence),
  },
  {
    id: "to-review",
    label: "คำที่จะทบทวน",
    subtitle: "Words to review",
    select: (d) => [
      ...d.sentences.filter((s) => s.toReview).map(fromSentence),
      ...d.vocab.filter((v) => v.toReview).map(fromVocab),
    ],
  },
]

// ที่มาของการ์ดที่เก็บระหว่างฝึก (แชต / บทความ)
export type SourceTag = 'chat' | 'reading'

export function countTag(data: { sentences: { tags?: string[] }[]; vocab: { tags?: string[] }[] }, tag: SourceTag): number {
  return [...data.sentences, ...data.vocab].filter((x) => x.tags?.includes(tag)).length
}
