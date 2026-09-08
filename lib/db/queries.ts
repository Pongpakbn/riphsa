// Query helpers — ฝั่ง server เท่านั้น (DAL)
// ทุก export เป็นแบบ strict: โยน error ตอน DB ล่ม — ให้ตัวเรียก (page/action) ตัดสินใจเอง
// ว่าจะโชว์การ์ด error + ปุ่มลองใหม่ หรือ toast ไม่ใช่กลืนเงียบๆ กลายเป็น "คลังว่าง" ปลอม

import 'server-only'
import { and, desc, eq } from 'drizzle-orm'
import { getDb } from './index'
import { articles, reviewLog, sentences, vocab } from './schema'
import { EASE_START } from '@/lib/srs'
import { clampLevel } from '@/lib/level'
import type { ReviewLogEntry } from '@/lib/streak'
import type { Article, LangData, Sentence, SrsState, Vocab } from '@/lib/types'

// คอลัมน์ SRS 5 ตัว (แบน) → SrsState object เดียว — แถวที่ยังไม่เคยให้คะแนน srs_interval_days เป็น null
// ค่าอื่นที่หลุดเป็น null ทั้งที่ interval มีค่า (ย้าย DB มาครึ่งทาง ฯลฯ) → เติม default ตามตัวจัดตาราง ดีกว่าทิ้งทั้งสถานะ
function rowToSrs(r: { srsIntervalDays: number | null; srsEase: number | null; srsDueAt: Date | null; srsLapses: number | null; srsLastReviewedAt: Date | null }): SrsState | undefined {
  if (r.srsIntervalDays === null || r.srsDueAt === null || r.srsLastReviewedAt === null) return undefined
  return {
    intervalDays: r.srsIntervalDays,
    ease: r.srsEase ?? EASE_START,
    dueAt: r.srsDueAt.toISOString(),
    lapses: r.srsLapses ?? 0,
    lastReviewedAt: r.srsLastReviewedAt.toISOString(),
  }
}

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
    level: clampLevel(r.level),
    srs: rowToSrs(r),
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
    exampleThai: r.exampleThai ?? '',
    tags: r.tags,
    favorite: r.favorite,
    toReview: r.toReview,
    createdAt: r.createdAt.toISOString(),
    level: clampLevel(r.level),
    srs: rowToSrs(r),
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

// ---- บทความอ่านรายวัน ----

function rowToArticle(r: typeof articles.$inferSelect): Article {
  return {
    id: r.id,
    date: r.date,
    level: r.level,
    title: r.title,
    topic: r.topic,
    type: r.type,
    wordCount: r.wordCount,
    paragraphs: Array.isArray(r.paragraphs) ? r.paragraphs : [],
    // dialogue รุ่นใหม่เท่านั้น — row เก่า/prose เป็น NULL → undefined → render เป็นย่อหน้า
    turns: Array.isArray(r.turns) ? r.turns : undefined,
    keyVocab: Array.isArray(r.keyVocab) ? r.keyVocab : [],
    createdAt: r.createdAt.toISOString(),
  }
}

// บทความของวัน (ค้นด้วย PK) — null = ยังไม่มีของวันนี้ (คนละความหมายกับ DB ล่ม ซึ่งจะ throw)
export async function getArticleStrict(lang: string, id: string): Promise<Article | null> {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL ยังไม่ได้ตั้ง — ดู .env.example')
  }
  const db = getDb()
  const rows = await db
    .select()
    .from(articles)
    .where(and(eq(articles.lang, lang), eq(articles.id, id)))
    .limit(1)
  return rows[0] ? rowToArticle(rows[0]) : null
}

// ชื่อ+หัวข้อของบทความล่าสุด — สำหรับแปะเข้า prompt กัน Gemini เขียนเรื่องซ้ำ (ดู lib/article-actions.ts)
export async function getRecentArticleMetaStrict(
  lang: string,
  limit = 14,
): Promise<{ title: string; topic: string; date: string }[]> {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL ยังไม่ได้ตั้ง — ดู .env.example')
  }
  const db = getDb()
  const rows = await db
    .select({ title: articles.title, topic: articles.topic, date: articles.date })
    .from(articles)
    .where(eq(articles.lang, lang))
    .orderBy(desc(articles.date))
    .limit(limit)
  return rows
}

// ประวัติทบทวนรายวันทุกภาษา — สำหรับ streak + เป้าประจำวันใน done-screen (ดู lib/streak.ts)
// โตช้ามาก (ภาษาละ 1 แถว/วัน) จึงดึงทั้งหมดได้ไม่ต้อง limit
export async function getReviewLogStrict(): Promise<ReviewLogEntry[]> {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL ยังไม่ได้ตั้ง — ดู .env.example')
  }
  const db = getDb()
  return db.select({ date: reviewLog.date, reviewCount: reviewLog.reviewCount }).from(reviewLog)
}
