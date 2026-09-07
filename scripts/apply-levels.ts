// อัปเดต "เฉพาะคอลัมน์ level" ของแถวที่มีอยู่ให้ตรงกับไฟล์ seed (scripts/data/<lang>.json)
// รัน: npm run db:levels  (ต้องมี DATABASE_URL ใน .env และ `npm run db:push` ก่อน)
//
// นี่คือ "merge import แบบ field เดียว" — คู่ตรงข้ามของ db:seed โดยตั้งใจ:
//   ไม่ TRUNCATE · ไม่ INSERT · ไม่แตะคอลัมน์อื่น (คำแปล/คำอ่าน/SRS/favorite คงเดิมทั้งหมด)
//   แถวที่ไม่มีในไฟล์ seed (ผู้ใช้เพิ่มเอง) ไม่โดนแตะ → level ยังเป็น NULL ตามเดิม
// ค่า level มาจากไฟล์ seed (ผ่าน clampLevel) — ไม่มีค่านั้นค่อยคำนวณ guessLevel ใหม่
// → รัน `gen:corpus -- --assign-levels` ก่อน แล้ว hand-edit ในไฟล์ได้ สคริปต์นี้เคารพสิ่งที่อยู่ในไฟล์

import { readFile, readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { sql } from 'drizzle-orm'
import { clampLevel, guessLevel } from '../lib/level'
import type { LangData } from '../lib/types'

const here = dirname(fileURLToPath(import.meta.url))
const DATA_DIR = join(here, 'data')

// เงื่อนไขชื่อไฟล์เดียวกับ seed-db.ts (กรอง template/ไฟล์หล่นอื่นออก)
const LANG_STEM = /^[a-z]{2,3}(-[a-z]{2,8})?$/

const CHUNK = 500 // แถวต่อ 1 คำสั่ง UPDATE — กัน statement ยักษ์กับ VALUES พันกว่าแถว

function getDatabaseUrl(): string {
  const u = process.env.DATABASE_URL
  if (!u) {
    console.error('DATABASE_URL ยังไม่ได้ตั้ง — สร้าง .env ตาม .env.example ก่อน')
    process.exit(1)
  }
  return u
}

// UPDATE เฉพาะ level ... FROM (VALUES ...) — RETURNING 1 นับแถวที่ match จริง
// (แถวที่อยู่ในไฟล์แต่ไม่มีใน DB จะไม่ถูกนับและไม่ error — เป็นการ update ไม่ใช่ import)
async function applyChunk(
  db: ReturnType<typeof drizzle>,
  table: 'sentences' | 'vocab',
  rows: { lang: string; id: string; level: number }[],
): Promise<number> {
  const values = sql.join(
    rows.map((r) => sql`(${r.lang}::text, ${r.id}::text, ${r.level}::integer)`),
    sql`, `,
  )
  const ident = sql.raw(table)
  const res = await db.execute(
    sql`UPDATE ${ident} AS t SET level = v.level
        FROM (VALUES ${values}) AS v(lang, id, level)
        WHERE t.lang = v.lang AND t.id = v.id
        RETURNING 1`,
  )
  return res.rows.length
}

async function main() {
  const db = drizzle(neon(getDatabaseUrl()))

  const files = (await readdir(DATA_DIR)).filter(
    (f) => f.endsWith('.json') && LANG_STEM.test(f.slice(0, -'.json'.length)),
  )
  if (files.length === 0) {
    console.error(`ไม่พบไฟล์ seed รูปแบบ <lang>.json ใน ${DATA_DIR}`)
    process.exit(1)
  }

  let sTotal = 0
  let vTotal = 0
  for (const f of files) {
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

    // level จากไฟล์เป็นหลัก (hand-edit ได้) — ค่าหาย/ไม่ valid ค่อยคำนวณ heuristic ใหม่
    const sRows = data.sentences.map((s) => ({
      lang,
      id: s.id,
      level: clampLevel(s.level) ?? guessLevel('sentence', s.sentence, s.reading),
    }))
    const vRows = data.vocab.map((v) => ({
      lang,
      id: v.id,
      level: clampLevel(v.level) ?? guessLevel('vocab', v.word, v.reading),
    }))

    let sApplied = 0
    let vApplied = 0
    for (let i = 0; i < sRows.length; i += CHUNK) sApplied += await applyChunk(db, 'sentences', sRows.slice(i, i + CHUNK))
    for (let i = 0; i < vRows.length; i += CHUNK) vApplied += await applyChunk(db, 'vocab', vRows.slice(i, i + CHUNK))
    sTotal += sApplied
    vTotal += vApplied
    console.log(`${lang}: อัปเดต level ประโยค ${sApplied}/${sRows.length} · คำศัพท์ ${vApplied}/${vRows.length}`)
  }

  console.log(`\nรวม ${sTotal + vTotal} แถว (ประโยค ${sTotal} + คำศัพท์ ${vTotal}) — ไม่แตะคอลัมน์อื่น`)
}

main().catch((err) => {
  console.error('apply-levels ล้มเหลว:', err instanceof Error ? err.message : err)
  process.exit(1)
})
