// Query helpers — ฝั่ง server เท่านั้น (DAL)
// ทุก export เป็นแบบ strict: โยน error ตอน DB ล่ม — ให้ตัวเรียก (page/action) ตัดสินใจเอง
// ว่าจะโชว์การ์ด error + ปุ่มลองใหม่ หรือ toast ไม่ใช่กลืนเงียบๆ กลายเป็น "คลังว่าง" ปลอม

import 'server-only'
import { eq } from 'drizzle-orm'
import { getDb } from './index'
import { sentences, vocab } from './schema'
import type { LangData, Sentence, Vocab } from '@/lib/types'

// แปลง row ของ sentences → Sentence (createdAt ใน DB เป็น Date → แปลงเป็น ISO string ตาม type)
function rowToSentence(r: typeof sentences.$inferSelect): Sentence {
  return {
    id: r.id,
    sentence: r.sentence,
    reading: r.reading ?? '',
    thai: r.thai,
    note: r.note,
    category: r.category,
    tags: r.tags,
    favorite: r.favorite,
    toReview: r.toReview,
    createdAt: r.createdAt.toISOString(),
  }
}

function rowToVocab(r: typeof vocab.$inferSelect): Vocab {
  return {
    id: r.id,
    word: r.word,
    reading: r.reading ?? '',
    pos: r.pos,
    thai: r.thai,
    example: r.example,
    tags: r.tags,
    favorite: r.favorite,
    toReview: r.toReview,
    createdAt: r.createdAt.toISOString(),
  }
}

// แกนร่วม: SELECT จริงทั้งสองตาราง — โยน error ตรงๆ
async function queryAllCorpus(): Promise<Record<string, LangData>> {
  const db = getDb()
  const [sRows, vRows] = await Promise.all([
    db.select().from(sentences),
    db.select().from(vocab),
  ])

  const out: Record<string, LangData> = {}
  for (const r of sRows) {
    ;(out[r.lang] ??= { sentences: [], vocab: [] }).sentences.push(rowToSentence(r))
  }
  for (const r of vRows) {
    ;(out[r.lang] ??= { sentences: [], vocab: [] }).vocab.push(rowToVocab(r))
  }
  return out
}

// ใช้กับ exportAllCorpus — กัน "DB ล่มแต่ได้ไฟล์เปล่า + toast บอกสำเร็จ"
export async function getAllCorpusStrict(): Promise<Record<string, LangData>> {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL ยังไม่ได้ตั้ง — ดู .env.example')
  }
  return queryAllCorpus()
}

// อ่านคลังเฉพาะ 1 ภาษา — เพื่อไม่ให้ payload/memory บวมตามจำนวนภาษา (ที่ 10k+/ภาษา การโหลดทุกภาษาทุก request ไม่ไหว)
// คืน LangData เดียว (ไม่ใช่ Record) — เรียกตอนเลือกภาษา ไม่ใช่ตอนโหลดหน้าแรกทั้งหมด

// แกนร่วม: SELECT จริง — โยน error ตรงๆ
async function queryLangCorpus(lang: string): Promise<LangData> {
  const db = getDb()
  const [sRows, vRows] = await Promise.all([
    db.select().from(sentences).where(eq(sentences.lang, lang)),
    db.select().from(vocab).where(eq(vocab.lang, lang)),
  ])
  return {
    sentences: sRows.map(rowToSentence),
    vocab: vRows.map(rowToVocab),
  }
}

// แบบเข้ม: ไม่กลืน error — ให้ผู้เรียกแยก "คลังว่าง" ออกจาก "โหลดไม่สำเร็จ"
// (ใช้กับ loadLangCorpus action และ seed หน้าแรก เพื่อโชว์ปุ่ม "ลองใหม่" แทน empty state หลอน ๆ)
export async function getLangCorpusStrict(lang: string): Promise<LangData> {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL ยังไม่ได้ตั้ง — ดู .env.example')
  }
  return queryLangCorpus(lang)
}
