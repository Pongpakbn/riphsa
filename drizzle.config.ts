// drizzle-kit config — สำหรับ `npm run db:push` (สร้าง/อัปเดตตาราง) และ `db:generate`/`db:migrate`
import { existsSync } from 'node:fs'
import { defineConfig } from 'drizzle-kit'

// drizzle-kit ไม่โหลด .env เอง (ต่างจาก `next dev`) — โหลดเองแบบเดียวกับ `tsx --env-file=.env` ของสคริปต์อื่น
// (process.loadEnvFile มีใน Node ≥ 20.12; ไม่มีไฟล์ = ใช้ env ของ shell ตามเดิม เช่นใน CI)
if (existsSync('.env')) process.loadEnvFile('.env')

export default defineConfig({
  schema: './lib/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: { url: process.env.DATABASE_URL! },
})
