// merge import — ขึ้นคลังจากไฟล์ seed ขึ้น DB แบบ "ไม่ TRUNCATE" (คู่ตรงข้ามของ db:seed ที่ล้างทั้งตาราง)
// รัน: npm run db:merge            (ทุกไฟล์ใน scripts/data/)
//      npm run db:merge ja ko      (เฉพาะภาษาที่ระบุ)
//
// upsert ON CONFLICT (lang, id) DO UPDATE เฉพาะคอลัมน์ "เนื้อหา":
//   sentences: sentence/reading/thai/note/category/tags/level
//   vocab:     word/reading/pos/thai/example/exampleThai/tags/level
// favorite/toReview/createdAt/SRS ทั้ง 5 คอลัมน์ไม่อยู่ใน set-list → สถานะผู้ใช้ที่สะสมไว้อยู่ครบทุกครั้งที่แก้เนื้อหา
// ทุกแถวผ่าน sanitizeSentence/sanitizeVocab ตัวจริงของแอปก่อน (ไฟล์ seed ผ่านด่านเดียวกับที่ UI ใช้)
// แถวที่ seed มีแต่ DB ไม่มี = แถวใหม่ (insert) · แถวที่ DB มีแต่ seed ไม่มี = ไม่โดนแตะ (เป็น merge ไม่ใช่ replace)

import { readFile, readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { sql } from 'drizzle-orm'
import { sentences, vocab } from '../lib/db/schema'
import { sanitizeSentence, sanitizeVocab } from '../lib/db/validate'
import type { LangData } from '../lib/types'

const here = dirname(fileURLToPath(import.meta.url))
const DATA_DIR = join(here, 'data')

// เงื่อนไขชื่อไฟล์เดียวกับ seed-db.ts / apply-levels.ts
const LANG_STEM = /^[a-z]{2,3}(-[a-z]{2,8})?$/

// แถวต่อ statement เดียวกับ importCorpus ใน lib/db/actions.ts (16 คอลัมน์ × 200 << ขอบ 65,535 params)
const CHUNK = 200

function getDatabaseUrl(): string {
  const u = process.env.DATABASE_URL
  if (!u) {
    console.error('DATABASE_URL ยังไม่ได้ตั้ง — สร้าง .env ตาม .env.example ก่อน')
    process.exit(1)
  }
  return u
}

type SRow = typeof sentences.$inferInsert
type VRow = typeof vocab.$inferInsert

// แถวใหม่เริ่มที่ค่า default (favorite/toReview = false) — แถวเดิมไม่โดนแตะเพราะไม่อยู่ใน ON CONFLICT set-list
function sentenceRow(lang: string, s: LangData['sentences'][number]): SRow {
  return {
    lang,
    id: s.id,
    sentence: s.sentence,
    reading: s.reading || null,
    thai: s.thai,
    note: s.note,
    category: s.category,
    tags: s.tags ?? [],
    favorite: false,
    toReview: false,
    createdAt: s.createdAt ? new Date(s.createdAt) : new Date(),
    level: s.level ?? null,
  }
}

function vocabRow(lang: string, v: LangData['vocab'][number]): VRow {
  return {
    lang,
    id: v.id,
    word: v.word,
    reading: v.reading || null,
    pos: v.pos,
    thai: v.thai,
    example: v.example,
    exampleThai: v.exampleThai || null,
    tags: v.tags ?? [],
    favorite: false,
    toReview: false,
    createdAt: v.createdAt ? new Date(v.createdAt) : new Date(),
    level: v.level ?? null,
  }
}

// chunk ล้ม → ลองซ้ำทั้ง chunk หนึ่งครั้ง (เน็ตสะดุด) แล้วค่อย bisect ลงไปจนแถวเดียว (ล้มสองรอบ = แถวนั้นเสีย)
// โครงเดียวกับ bisectInsert ใน lib/db/actions.ts — คัดลอกมาเพราะของนั่นอยู่ใน 'use server' (ติด assertAuthed)
async function bisectInsert<T>(items: T[], bulk: (rows: T[]) => Promise<void>): Promise<number> {
  if (items.length === 0) return 0
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await bulk(items)
      return items.length
    } catch {
      /* ครั้งแรก = ลองซ้ำ / ครั้งที่สอง = ไป bisect หรือตัดทิ้งข้างล่าง */
    }
  }
  if (items.length === 1) return 0
  const mid = Math.floor(items.length / 2)
  return (await bisectInsert(items.slice(0, mid), bulk)) + (await bisectInsert(items.slice(mid), bulk))
}

async function main() {
  const wanted = process.argv.slice(2).filter((a) => !a.startsWith('--'))
  const db = drizzle(neon(getDatabaseUrl()), { schema: { sentences, vocab } })

  const files = (await readdir(DATA_DIR)).filter(
    (f) => f.endsWith('.json') && LANG_STEM.test(f.slice(0, -'.json'.length)),
  )
  const picked = wanted.length ? files.filter((f) => wanted.includes(f.slice(0, -'.json'.length))) : files
  if (picked.length === 0) {
    console.error(wanted.length ? `ไม่พบไฟล์ seed ของ: ${wanted.join(', ')}` : `ไม่พบไฟล์ seed ใน ${DATA_DIR}`)
    process.exit(1)
  }

  const sBulk = async (rows: SRow[]) => {
    await db.insert(sentences).values(rows).onConflictDoUpdate({
      target: [sentences.lang, sentences.id],
      set: {
        sentence: sql`excluded.sentence`,
        reading: sql`excluded.reading`,
        thai: sql`excluded.thai`,
        note: sql`excluded.note`,
        category: sql`excluded.category`,
        tags: sql`excluded.tags`,
        level: sql`excluded.level`,
        // ⚠️ ห้าม set favorite/toReview/createdAt/SRS — แก้เนื้อหาต้องไม่ล้างสถานะผู้ใช้/ตารางทบทวน
      },
    })
  }
  const vBulk = async (rows: VRow[]) => {
    await db.insert(vocab).values(rows).onConflictDoUpdate({
      target: [vocab.lang, vocab.id],
      set: {
        word: sql`excluded.word`,
        reading: sql`excluded.reading`,
        pos: sql`excluded.pos`,
        thai: sql`excluded.thai`,
        example: sql`excluded.example`,
        exampleThai: sql`excluded.example_thai`,
        tags: sql`excluded.tags`,
        level: sql`excluded.level`,
      },
    })
  }

  let sTotal = 0
  let vTotal = 0
  let skippedTotal = 0
  for (const f of picked) {
    const lang = f.slice(0, -'.json'.length)
    const parsed = JSON.parse(await readFile(join(DATA_DIR, f), 'utf8')) as {
      app?: string
      data?: Record<string, LangData>
    }
    const data = parsed.data?.[lang]
    if (parsed.app !== 'riphsa' || !data) {
      console.error(`${f}: ไม่ใช่ไฟล์สำรอง riphsa ที่มีภาษา "${lang}" — ข้าม`)
      continue
    }

    // sanitize ก่อนทุกแถว — ตัวกรองเดียวกับที่ UI ใช้ตอนเขียน DB (แถวเสียตัดทิ้ง นับเป็น skipped)
    const sRows: SRow[] = []
    const vRows: VRow[] = []
    let skipped = 0
    for (const s of data.sentences) {
      try {
        sRows.push(sentenceRow(lang, sanitizeSentence(s)))
      } catch {
        skipped++
      }
    }
    for (const v of data.vocab) {
      try {
        vRows.push(vocabRow(lang, sanitizeVocab(v)))
      } catch {
        skipped++
      }
    }

    let sOk = 0
    let vOk = 0
    for (let i = 0; i < sRows.length; i += CHUNK) sOk += await bisectInsert(sRows.slice(i, i + CHUNK), sBulk)
    for (let i = 0; i < vRows.length; i += CHUNK) vOk += await bisectInsert(vRows.slice(i, i + CHUNK), vBulk)
    skipped += sRows.length - sOk + vRows.length - vOk
    sTotal += sOk
    vTotal += vOk
    skippedTotal += skipped
    console.log(`${lang}: merge ประโยค ${sOk}/${data.sentences.length} · คำศัพท์ ${vOk}/${data.vocab.length}${skipped ? ` · เสีย/ตัดทิ้ง ${skipped}` : ''}`)
  }

  console.log(`\nรวม merge ${sTotal + vTotal} แถว (ประโยค ${sTotal} + คำศัพท์ ${vTotal})${skippedTotal ? ` · skipped ${skippedTotal}` : ''} — ไม่ TRUNCATE, สถานะผู้ใช้คงเดิม`)
}

main().catch((err) => {
  console.error('merge-import ล้มเหลว:', err instanceof Error ? err.message : err)
  process.exit(1)
})
