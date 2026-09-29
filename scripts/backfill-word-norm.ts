// Backfill word_norm ของตาราง vocab — รันครั้งเดียวหลัง `npm run db:push` ที่เพิ่มคอลัมน์เข้ามา
// รัน: npm run db:backfill-norm
//
// word_norm = searchNorm(word) (lib/utils.ts — lowercase + ตัด diacritic ละติน + ตัดวรรคตอน)
// คอลัมน์นี้ให้ vocabWordExists (lib/db/actions.ts) จับคู่ซ้ำแบบ normalized ใน SQL ตรงๆ
// แถวเก่าก่อน migration มีค่า NULL → จับคู่ไม่เจอ จนกว่าสคริปต์นี้เติมให้ครบ
//
// เขียนทีละ chunk ด้วย UPDATE ... FROM (VALUES) — โครงเดียวกับ applyReviewGrades
// (แถวละ 1 UPDATE = หลายพัน round trip บน Neon HTTP ไม่ไหว)

import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { isNull, sql } from 'drizzle-orm'
import { vocab } from '../lib/db/schema'
import { searchNorm } from '../lib/utils'

// 3 คอลัมน์ × 500 = 1,500 params ต่อ statement — ไกลจากขอบ 65,535 ของ Postgres
const CHUNK = 500

function getDatabaseUrl(): string {
  const u = process.env.DATABASE_URL
  if (!u) {
    console.error('DATABASE_URL ยังไม่ได้ตั้ง — สร้าง .env ตาม .env.example ก่อน')
    process.exit(1)
  }
  return u
}

async function main() {
  const db = drizzle(neon(getDatabaseUrl()), { schema: { vocab } })

  const rows = await db
    .select({ lang: vocab.lang, id: vocab.id, word: vocab.word })
    .from(vocab)
    .where(isNull(vocab.wordNorm))

  if (rows.length === 0) {
    console.log('ไม่มีแถวที่ word_norm เป็น NULL — ไม่ต้องทำอะไร')
    return
  }
  console.log(`พบ ${rows.length} แถวรอ backfill...`)

  let done = 0
  for (let i = 0; i < rows.length; i += CHUNK) {
    const slice = rows.slice(i, i + CHUNK).map((r) => sql`(${r.lang}::text, ${r.id}::text, ${searchNorm(r.word)}::text)`)
    await db.execute(sql`
      UPDATE vocab AS t SET word_norm = v.word_norm
      FROM (VALUES ${sql.join(slice, sql`, `)}) AS v(lang, id, word_norm)
      WHERE t.lang = v.lang AND t.id = v.id
    `)
    done += slice.length
    console.log(`  ${done}/${rows.length}`)
  }

  const remaining = await db.select({ id: vocab.id }).from(vocab).where(isNull(vocab.wordNorm))
  if (remaining.length > 0) {
    throw new Error(`ยังเหลือ ${remaining.length} แถวที่ NULL — ลองรันใหม่`)
  }
  console.log(`✅ เสร็จ: เติม word_norm ${done} แถว`)
}

main().catch((err) => {
  console.error('backfill ล้มเหลว:', err instanceof Error ? err.message : err)
  process.exit(1)
})
