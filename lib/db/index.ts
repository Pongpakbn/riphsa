// Data Access Layer — ฝั่ง server เท่านั้น
// `import 'server-only'` กันใคร import ไฟล์นี้ฝั่ง client โดยไม่ตั้งใจ (จะเป็น build error)
// เฉพาะไฟล์นี้เท่านั้นที่แตะ process.env.DATABASE_URL (ตาม data-security.md)

import 'server-only'
import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import * as schema from './schema'

type DB = ReturnType<typeof drizzle>

// สร้าง client แบบ lazy — ไม่ throw ตอน module load เพื่อให้ build/prerender ที่ไม่มี DATABASE_URL ยังผ่านได้
// (error โยนตอน getDb() ถูกเรียกจริง — queries.ts ปล่อยต่อให้ caller ตัดสินใจโชว์ error state เอง)
let _db: DB | null = null

export function getDb(): DB {
  if (_db) return _db
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL ยังไม่ได้ตั้ง — ดู .env.example')
  }
  _db = drizzle({ client: neon(process.env.DATABASE_URL), schema })
  return _db
}
