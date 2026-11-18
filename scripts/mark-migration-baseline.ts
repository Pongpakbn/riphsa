// ทำเครื่องหมายว่า migration "baseline" (drizzle/0000_baseline.sql) ถูกใช้ไปแล้ว — รันครั้งเดียวต่อ DB
// รัน: npm run db:baseline -- --status   (อ่านอย่างเดียว — ดูประวัติ migration ใน DB และ db:migrate จะทำอะไร)
//      npm run db:baseline -- --yes      (บันทึก baseline ถ้าจำเป็น)
//
// ทำไมต้องมี: DB เดิม (production) สร้างตารางด้วย `db:push` มาตลอด ไม่มีประวัติ migration ที่ตรงกับ drizzle/
// ถ้าสั่ง `db:migrate` ตรงๆ drizzle จะพยายาม CREATE TABLE ซ้ำแล้วพัง — สคริปต์นี้บันทึกแถวของ baseline
// ลงตาราง drizzle.__drizzle_migrations (โครงเดียวกับที่ drizzle-orm/migrator สร้าง) ให้ migrate ข้ามไป
// แล้วเริ่มใช้ migration ตัวถัดไป (0001_...) ได้ตามปกติ
//
// drizzle-orm/migrator ตัดสินจาก created_at ของแถวล่าสุดเท่านั้น: migration ไหนมี `when` (ใน _journal.json)
// มากกว่าแถวล่าสุด = ยังไม่ได้ใช้ → ถ้า DB มีประวัติเก่า (จาก migration ชุดเก่าที่ไม่อยู่ใน drizzle/ แล้ว)
// ที่เก่ากว่า baseline ก็ยังต้องบันทึก baseline เพิ่ม ไม่งั้น migrate จะรัน 0000_baseline (CREATE TABLE) ซ้ำ
//
// ก่อนรัน: `npx drizzle-kit push --strict --verbose` ต้องไม่มีคำสั่งอื่นนอกจากข้อยกเว้นที่รู้แล้วใน README
//
// กันพลาด: เขียนต้องส่ง --yes · ตรวจว่าตารางหลักมีอยู่จริงก่อน (กันรันกับ DB เปล่า — DB เปล่าให้ใช้ db:migrate เลย)
// · มีแถวที่ใหม่เท่ากับ/กว่า baseline อยู่แล้ว = ไม่ทำอะไร (รันซ้ำได้)

import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { sql } from 'drizzle-orm'

const here = dirname(fileURLToPath(import.meta.url))
const MIGRATIONS_DIR = join(here, '..', 'drizzle')
const REQUIRED_TABLES = ['sentences', 'vocab', 'review_log', 'articles']

type JournalEntry = { idx: number; when: number; tag: string }
type MigrationRow = { id: number; hash: string; created_at: string | null }

const fmt = (ms: number) => (Number.isFinite(ms) ? new Date(ms).toISOString() : 'ไม่ทราบ')

async function main() {
  const status = process.argv.includes('--status')
  const write = process.argv.includes('--yes')
  if (!status && !write) {
    console.error('ระบุ --status (อ่านอย่างเดียว) หรือ --yes (บันทึก baseline) — อ่านหัวไฟล์ก่อน')
    process.exit(1)
  }
  const url = process.env.DATABASE_URL
  if (!url) {
    console.error('DATABASE_URL ยังไม่ได้ตั้ง — สร้าง .env ตาม .env.example ก่อน')
    process.exit(1)
  }
  // คัดลอก .env.example มาแล้วยังไม่ได้แก้ → host ปลอม (fetch failed ที่อ่านไม่รู้เรื่อง) — บอกตรงๆ แทน
  if (url.includes('ep-xxxxxx')) {
    console.error('DATABASE_URL ใน .env ยังเป็นค่าตัวอย่าง — ใส่ connection string จริงของ Neon (pooled) ก่อน')
    process.exit(1)
  }

  const journal = JSON.parse(await readFile(join(MIGRATIONS_DIR, 'meta', '_journal.json'), 'utf8')) as { entries: JournalEntry[] }
  const baseline = journal.entries.find((e) => e.idx === 0)
  if (!baseline) throw new Error('ไม่เจอ migration idx 0 ใน drizzle/meta/_journal.json')
  // hash แบบเดียวกับ drizzle-orm/migrator (sha256 ของไฟล์ SQL ทั้งไฟล์) — migrator ใช้ created_at ตัดสิน แต่เก็บให้ครบ
  const hash = createHash('sha256').update(await readFile(join(MIGRATIONS_DIR, `${baseline.tag}.sql`), 'utf8')).digest('hex')

  const db = drizzle({ client: neon(url) })

  const found = await db.execute<{ table_name: string }>(sql`
    select table_name from information_schema.tables
    where table_schema = 'public' and table_name in (${sql.join(REQUIRED_TABLES.map((t) => sql`${t}`), sql`, `)})
  `)
  const have = new Set(found.rows.map((r) => r.table_name))
  const missing = REQUIRED_TABLES.filter((t) => !have.has(t))
  if (missing.length) {
    console.error(`DB นี้ยังไม่มีตาราง ${missing.join(', ')} — ไม่ใช่ DB ที่สร้างด้วย db:push · DB เปล่าให้ใช้ \`npm run db:migrate\` ตรงๆ`)
    process.exit(1)
  }

  // ตารางประวัติอาจยังไม่มี (DB ที่ไม่เคย migrate) — เช็คก่อนอ่าน ไม่สร้างในโหมด --status
  const hasTable = await db.execute<{ ok: boolean }>(sql`select to_regclass('drizzle.__drizzle_migrations') is not null as ok`)
  const rows: MigrationRow[] = hasTable.rows[0]?.ok
    ? (await db.execute<MigrationRow>(sql`select id, hash, created_at::text as created_at from drizzle.__drizzle_migrations order by created_at asc nulls first`)).rows
    : []
  const latest = rows.reduce((m, r) => Math.max(m, Number(r.created_at ?? -Infinity)), -Infinity)
  const covered = latest >= baseline.when // migrator จะถือว่า baseline ใช้แล้ว

  console.log(`baseline: ${baseline.tag} (when ${baseline.when} = ${fmt(baseline.when)})`)
  console.log(rows.length ? `ประวัติใน DB ${rows.length} แถว:` : 'ประวัติใน DB: ไม่มี')
  for (const r of rows) {
    const t = Number(r.created_at)
    const same = r.hash === hash ? ' ← baseline นี้' : ''
    console.log(`  #${r.id}  created_at ${r.created_at ?? 'null'} (${fmt(t)})  hash ${r.hash.slice(0, 12)}…${same}`)
  }
  console.log(
    covered
      ? '→ db:migrate จะข้าม 0000_baseline (ไม่ต้องทำอะไรเพิ่ม)'
      : '→ db:migrate จะพยายามรัน 0000_baseline (CREATE TABLE ซ้ำ = พัง) — ต้องบันทึก baseline ด้วย --yes',
  )

  if (status || covered) return

  await db.execute(sql`create schema if not exists drizzle`)
  await db.execute(sql`
    create table if not exists drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint)
  `)
  await db.execute(sql`insert into drizzle.__drizzle_migrations (hash, created_at) values (${hash}, ${baseline.when})`)
  console.log(`บันทึก baseline ${baseline.tag} แล้ว — ต่อจากนี้ใช้ db:generate + db:migrate`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
