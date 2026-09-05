// Seed script — โหลดคลังจาก scripts/data/riphsa-detailed-data.json ลง Postgres
// รัน: npm run db:seed  (ต้องมี DATABASE_URL ใน .env และ `npm run db:push` ก่อน)
//
// Idempotent: TRUNCATE ทั้งสองตารางก่อน insert ใหม่ → รันซ้ำได้โดยข้อมูลไม่ซ้ำ
// แหล่งข้อมูลคือ JSON ใน scripts/data/riphsa-detailed-data.json (ดูแลด้วยมือ — จำนวนรายการดูจาก log ตอน seed)
// ข้อควรระวัง: ห้ามใช้ id เดิมกับเนื้อหาใหม่ เพราะ id ผูกกับ favorite/toReview ของผู้ใช้ตอน import (upsert ตาม (lang, id))

import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { sql } from 'drizzle-orm'
import { sentences, vocab } from '../lib/db/schema'
import type { Sentence, Vocab } from '../lib/types'

// path ของไฟล์ seed อิงตำแหน่งสคริปต์ (ไม่ใช่ cwd) — รันจากโฟลเดอร์ไหนก็เจอ
const here = dirname(fileURLToPath(import.meta.url))
const SEED_FILE = join(here, 'data', 'riphsa-detailed-data.json')

function getDatabaseUrl(): string {
  const u = process.env.DATABASE_URL
  if (!u) {
    console.error('DATABASE_URL ยังไม่ได้ตั้ง — สร้าง .env ตาม .env.example ก่อน')
    process.exit(1)
  }
  return u
}

const url = getDatabaseUrl()

// รูปร่างของไฟล์ ExportFile (lib/data.ts) — สนใจแค่ data
type SeedFile = { data: Record<string, { sentences: Sentence[]; vocab: Vocab[] }> }

async function main() {
  const raw = await readFile(SEED_FILE, 'utf8')
  const parsed = JSON.parse(raw) as SeedFile
  const langs = Object.keys(parsed.data)
  console.log(`พบ ${langs.length} ภาษาในไฟล์ seed`)

  // แปลงเป็น row พร้อม field lang (createdAt ใน JSON เป็น ISO string → แปลงเป็น Date)
  const sRows: (typeof sentences.$inferInsert)[] = []
  const vRows: (typeof vocab.$inferInsert)[] = []

  for (const lang of langs) {
    const { sentences: ss, vocab: vs } = parsed.data[lang]
    for (const s of ss) {
      sRows.push({
        lang,
        id: String(s.id),
        sentence: s.sentence,
        reading: s.reading ?? null,
        thai: s.thai,
        note: s.note ?? '',
        category: s.category,
        tags: s.tags ?? [],
        favorite: s.favorite ?? false,
        toReview: s.toReview ?? false,
        createdAt: s.createdAt ? new Date(s.createdAt) : new Date(0),
      })
    }
    for (const v of vs) {
      vRows.push({
        lang,
        id: String(v.id),
        word: v.word,
        reading: v.reading ?? null,
        pos: v.pos,
        thai: v.thai,
        example: v.example,
        tags: v.tags ?? [],
        favorite: v.favorite ?? false,
        toReview: v.toReview ?? false,
        createdAt: v.createdAt ? new Date(v.createdAt) : new Date(0),
      })
    }
  }

  const db = drizzle({ client: neon(url), schema: { sentences, vocab } })

  console.log(`ล้างตารางเดิม...`)
  await db.execute(sql`TRUNCATE sentences, vocab`)

  console.log(`insert sentences ${sRows.length} แถว...`)
  await db.insert(sentences).values(sRows)
  console.log(`insert vocab ${vRows.length} แถว...`)
  await db.insert(vocab).values(vRows)

  console.log(`✅ เสร็จ: ${sRows.length} ประโยค + ${vRows.length} คำศัพท์ จาก ${langs.length} ภาษา`)
}

main().catch((err) => {
  console.error('seed ล้มเหลว:', err)
  process.exit(1)
})
