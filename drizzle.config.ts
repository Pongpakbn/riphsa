// drizzle-kit config — สำหรับ `npm run db:push` (สร้าง/อัปเดตตาราง) และ `db:generate`/`db:migrate`
import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  schema: './lib/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: { url: process.env.DATABASE_URL! },
})
