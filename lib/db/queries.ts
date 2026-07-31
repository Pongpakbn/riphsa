// Query helpers — ฝั่ง server เท่านั้น (DAL)
// getAllCorpus() อ่านคลังทั้งหมด (seed + ของที่ผู้ใช้เพิ่ม) จากสองตาราง จัดกลุ่มเป็น Record<string, LangData>
// รูปร่างเดียวกับที่ app/page.tsx (Server Component) ส่งเป็น prop เข้า client app
// try/catch คืน {} เวลา DB ล่ม → app แสดง empty state (graceful degrade)

import 'server-only'
import { gte, desc } from 'drizzle-orm'
import { getDb } from './index'
import { sentences, vocab, reviews } from './schema'
import type { LangData, Sentence, Vocab } from '@/lib/types'

// field SRS จาก row → type แอป: due (Date|null) → ISO string ('' = ไม่มี), ตัวเลข null → 0, state null → null
function srsFromRow(r: { srsDue: Date | null; srsInterval: number | null; srsEase: number | null; srsReps: number | null; srsLapses: number | null; srsState: number | null }) {
  return {
    srsDue: r.srsDue ? r.srsDue.toISOString() : '',
    srsInterval: r.srsInterval ?? 0,
    srsEase: r.srsEase ?? 0,
    srsReps: r.srsReps ?? 0,
    srsLapses: r.srsLapses ?? 0,
    srsState: r.srsState ?? null,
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
    createdAt: r.createdAt.toISOString(),
    ...srsFromRow(r),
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
    createdAt: r.createdAt.toISOString(),
    ...srsFromRow(r),
  }
}

// กัน spam: warn ครั้งเดียวต่อ session ถ้ายังไม่ได้ตั้ง DB (เพราะ getAllCorpus ถูกเรียกทุก request)
let warnedNoDb = false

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
  } catch (err) {
    // DB ล่ม/ยังไม่ได้ seed → คืนคลังว่าง ปล่อยให้ client แสดง empty state
    console.error('[riphsa] getAllCorpus ล้มเหลว:', err)
    return {}
  }
}

// ---- ประวัติการทบทวน (เลี้ยง dashboard/streak/accuracy) ----
// คืน raw rows; การคำนวณ stat (streak/รายวัน/ความแม่น) ทำฝั่ง client ใน lib/stats.ts
export type ReviewLog = {
  id: string
  ts: string
  kind: string
  lang: string
  cardId: string
  mode: string
  grade: string | null
  score: number | null
  transcript: string | null
}

export async function getReviewHistory(days = 90): Promise<ReviewLog[]> {
  if (!process.env.DATABASE_URL) return []
  const span = Math.max(1, Math.min(3650, Math.floor(days)))
  try {
    const db = getDb()
    const cutoff = new Date(Date.now() - span * 86_400_000)
    const rows = await db
      .select()
      .from(reviews)
      .where(gte(reviews.ts, cutoff))
      .orderBy(desc(reviews.ts))
    return rows.map((r) => ({
      id: r.id,
      ts: r.ts.toISOString(),
      kind: r.kind,
      lang: r.lang,
      cardId: r.cardId,
      mode: r.mode,
      grade: r.grade,
      score: r.score,
      transcript: r.transcript,
    }))
  } catch (err) {
    console.error('[riphsa] getReviewHistory ล้มเหลว:', err)
    return []
  }
}
