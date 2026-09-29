// Seed script — โหลดคลังจาก scripts/data/<lang>.json (ไฟล์เดียว = ภาษาเดียว) ลง Postgres
// รัน: npm run db:seed  (ต้องมี DATABASE_URL ใน .env และ `npm run db:push` ก่อน)
//
// Idempotent: TRUNCATE ทั้งสองตารางก่อน insert ใหม่ → รันซ้ำได้โดยข้อมูลไม่ซ้ำ
// ไฟล์ seed ดูแลด้วยมือทีละภาษา — ชื่อไฟล์คือรหัสภาษา และต้องตรงกับ key เดียวใน data ของไฟล์นั้น
// ไฟล์แต่ละภาษาห่อรูป ExportFile (นำเข้าผ่านเมนูข้อมูลของแอปได้ทีละภาษาเลย)
// ข้อควรระวัง: ห้ามใช้ id เดิมกับเนื้อหาใหม่ เพราะ id ผูกกับ favorite/toReview ของผู้ใช้ตอน import (upsert ตาม (lang, id))

import { readFile, readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { sql } from 'drizzle-orm'
import { sentences, vocab } from '../lib/db/schema'
import { searchNorm } from '../lib/utils'
import type { LangData } from '../lib/types'

// path ของโฟลเดอร์ seed อิงตำแหน่งสคริปต์ (ไม่ใช่ cwd) — รันจากโฟลเดอร์ไหนก็เจอ
const here = dirname(fileURLToPath(import.meta.url))
const DATA_DIR = join(here, 'data')

// ไฟล์ที่เป็น seed = ชื่อเป็นรหัสภาษาเท่านั้น (en.json, ja.json, รองรับ zh-TW.json ในอนาคต)
// — กรอง riphsa-import-template.json และไฟล์อื่นที่อาจหล่นมาในโฟลเดอร์นี้ออกโดยอัตโนมัติ
const LANG_STEM = /^[a-z]{2,3}(-[a-z]{2,8})?$/

function getDatabaseUrl(): string {
  const u = process.env.DATABASE_URL
  if (!u) {
    console.error('DATABASE_URL ยังไม่ได้ตั้ง — สร้าง .env ตาม .env.example ก่อน')
    process.exit(1)
  }
  return u
}

const url = getDatabaseUrl()

// อ่านทุกไฟล์ scripts/data/<lang>.json → คลังรายภาษา
// validate เคร่ง: ไฟล์ผิดรูป / ชื่อไฟล์ไม่ตรง key / lang ซ้ำข้ามไฟล์ → throw ก่อนถึงมือ TRUNCATE
// (สคริปต์นี้ล้างตารางก่อนเสียบ ข้อมูลเสียต้องตายตั้งแต่ตรงนี้ ไม่ใช่ล้าง DB แล้วเผอิญ)
async function loadSeedLangs(): Promise<Record<string, LangData>> {
  const files = (await readdir(DATA_DIR)).filter(
    (f) => f.endsWith('.json') && LANG_STEM.test(f.slice(0, -'.json'.length)),
  )
  if (files.length === 0) {
    throw new Error(`ไม่พบไฟล์ seed รูปแบบ <lang>.json ใน ${DATA_DIR}`)
  }

  const out: Record<string, LangData> = {}
  for (const f of files) {
    const stem = f.slice(0, -'.json'.length)
    const parsed = JSON.parse(await readFile(join(DATA_DIR, f), 'utf8')) as {
      app?: string
      data?: Record<string, LangData>
    }
    if (parsed.app !== 'riphsa' || !parsed.data || typeof parsed.data !== 'object') {
      throw new Error(`${f}: ไม่ใช่ไฟล์สำรอง riphsa (app/data ผิดรูปแบบ)`)
    }
    const keys = Object.keys(parsed.data)
    if (keys.length !== 1) {
      throw new Error(`${f}: seed หนึ่งไฟล์ = หนึ่งภาษา แต่พบ ${keys.length} ภาษา (${keys.join(', ')})`)
    }
    if (keys[0] !== stem) {
      throw new Error(`${f}: key "${keys[0]}" ไม่ตรงชื่อไฟล์ — ย้ายข้อมูลไปอยู่ใน ${keys[0]}.json`)
    }
    if (out[stem]) {
      throw new Error(`ภาษา "${stem}" ปรากฏซ้ำในหลายไฟล์`)
    }
    out[stem] = parsed.data[stem]
  }
  return out
}

async function main() {
  const langs = await loadSeedLangs()
  const langCodes = Object.keys(langs)
  console.log(`พบ ${langCodes.length} ภาษา: ${langCodes.join(', ')}`)

  // แปลงเป็น row พร้อม field lang (createdAt ใน JSON เป็น ISO string → แปลงเป็น Date)
  const sRows: (typeof sentences.$inferInsert)[] = []
  const vRows: (typeof vocab.$inferInsert)[] = []

  for (const lang of langCodes) {
    const { sentences: ss, vocab: vs } = langs[lang]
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
        wordNorm: searchNorm(v.word),
        reading: v.reading ?? null,
        pos: v.pos,
        thai: v.thai,
        example: v.example,
        exampleThai: v.exampleThai ?? null,
        tags: v.tags ?? [],
        favorite: v.favorite ?? false,
        toReview: v.toReview ?? false,
        createdAt: v.createdAt ? new Date(v.createdAt) : new Date(0),
      })
    }
  }

  // กันเช็ดข้อมูล: 0 แถว = โฟลเดอร์ผิด/parse เพี้ยน — ยกเลิกก่อน TRUNCATE ไม่ให้ล้าง DB แล้วเสียบค่าว่าง
  if (sRows.length + vRows.length === 0) {
    throw new Error('ไม่มีรายการเลยแม้แต่แถวเดียว — ยกเลิกก่อนล้างตาราง')
  }

  const db = drizzle({ client: neon(url), schema: { sentences, vocab } })

  console.log(`ล้างตารางเดิม...`)
  await db.execute(sql`TRUNCATE sentences, vocab`)

  // insert เป็น chunk — ประโยค 11 / คำศัพท์ 13 คอลัมน์/แถว ขอบ Postgres 65,535 params ต่อ statement
  // (11 ภาษา × 500+500 = 5,500 แถว/ตาราง ≈ 60,500 params เกาะเพดานพอดี → แบ่ง chunk ตามแบบ IMPORT_CHUNK ใน lib/db/actions.ts)
  const SEED_CHUNK = 500
  console.log(`insert sentences ${sRows.length} แถว...`)
  for (let i = 0; i < sRows.length; i += SEED_CHUNK) {
    await db.insert(sentences).values(sRows.slice(i, i + SEED_CHUNK))
  }
  console.log(`insert vocab ${vRows.length} แถว...`)
  for (let i = 0; i < vRows.length; i += SEED_CHUNK) {
    await db.insert(vocab).values(vRows.slice(i, i + SEED_CHUNK))
  }

  console.log(`✅ เสร็จ: ${sRows.length} ประโยค + ${vRows.length} คำศัพท์ จาก ${langCodes.length} ภาษา`)
}

main().catch((err) => {
  console.error('seed ล้มเหลว:', err)
  process.exit(1)
})
