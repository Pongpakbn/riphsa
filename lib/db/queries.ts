// Query helpers — ฝั่ง server เท่านั้น (DAL)
// getAllCorpus() อ่านคลังทั้งหมด (seed + ของที่ผู้ใช้เพิ่ม) จากสองตาราง จัดกลุ่มเป็น Record<string, LangData>
// รูปร่างเดียวกับที่ app/page.tsx (Server Component) ส่งเป็น prop เข้า client app
// try/catch คืน {} เวลา DB ล่ม → app แสดง empty state (graceful degrade)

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

// กัน spam: warn ครั้งเดียวต่อ session ถ้ายังไม่ได้ตั้ง DB (เพราะ getAllCorpus ถูกเรียกทุก request)
let warnedNoDb = false

// แกนร่วม: SELECT จริงทั้งสองตาราง — โยน error ตรงๆ (ให้ตัวห่อด้านล่างตัดสินใจว่าจะกลืนหรือไม่)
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

export async function getAllCorpus(): Promise<Record<string, LangData>> {
  // ยังไม่ได้ตั้ง DATABASE_URL → คืนคลังว่างเงียบๆ (config issue ไม่ใช่ runtime error)
  if (!process.env.DATABASE_URL) {
    if (!warnedNoDb) {
      console.warn('[riphsa] ยังไม่ได้ตั้ง DATABASE_URL → คลังว่าง (สร้าง .env ตาม .env.example แล้ว `npm run db:push && npm run db:seed`)')
      warnedNoDb = true
    }
    return {}
  }
  try {
    return await queryAllCorpus()
  } catch (err) {
    // DB ล่ม/ยังไม่ได้ seed → คืนคลังว่าง ปล่อยให้ client แสดง empty state
    console.error('[riphsa] getAllCorpus ล้มเหลว:', err)
    return {}
  }
}

// แบบเข้ม: ไม่กลืน error — ใช้กับ exportAllCorpus เพื่อกัน "DB ล่มแต่ได้ไฟล์เปล่า + toast บอกสำเร็จ"
export async function getAllCorpusStrict(): Promise<Record<string, LangData>> {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL ยังไม่ได้ตั้ง — ดู .env.example')
  }
  return queryAllCorpus()
}

// อ่านคลังเฉพาะ 1 ภาษา — เพื่อไม่ให้ payload/memory บวมตามจำนวนภาษา (ที่ 10k+/ภาษา การโหลดทุกภาษาทุก request ไม่ไหว)
// คืน LangData เดียว (ไม่ใช่ Record) — เรียกตอนเลือกภาษา ไม่ใช่ตอนโหลดหน้าแรกทั้งหมด

// แกนร่วม: SELECT จริง — โยน error ตรงๆ (ให้ตัวห่อด้านล่างตัดสินใจว่าจะกลืนหรือไม่)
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

// แบบกลืน error (เดิม): DB ล่ม/ยังไม่ได้ตั้ง DATABASE_URL → คืน LangData ว่าง (graceful degrade เหมือน getAllCorpus)
export async function getLangCorpus(lang: string): Promise<LangData> {
  if (!process.env.DATABASE_URL) {
    return { sentences: [], vocab: [] }
  }
  try {
    return await queryLangCorpus(lang)
  } catch (err) {
    console.error('[riphsa] getLangCorpus ล้มเหลว:', err)
    return { sentences: [], vocab: [] }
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
