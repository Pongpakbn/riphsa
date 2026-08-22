# riphsa

แอปคลังประโยค/คำศัพท์สำหรับใช้ตอนคุยจริง — ค้นเจอแล้วกดฟังเสียงได้ทันที (TTS) พร้อมโหมดทบทวนแบบ flashcard และการฝึกออกเสียง

มุมมองหลัก: รายการ (ค้นหา/กรอง/แก้ไข) · ชั้นหนังสือ (ภาพรวมคอลเลกชัน) · แปลออนไลน์ผ่าน Gemini

## Stack

- [Next.js 16](https://nextjs.org) (App Router, Server Actions) + React 19 + Tailwind CSS 4
- [Drizzle ORM](https://orm.drizzle.team) + [Neon](https://neon.tech) Postgres (serverless)
- [Gemini API](https://ai.google.dev) สำหรับแปล/หาประโยคใหม่ · Vitest สำหรับเทสต์

## เริ่มต้น

```bash
npm install
cp .env.example .env          # ใส่ DATABASE_URL (+ GEMINI_API_KEY, APP_PASSWORD ถ้าใช้)
npm run db:push               # สร้างตารางตามสคีมา
npm run db:seed               # โหลดคลังเริ่มต้นจาก scripts/data/
npm run dev
```

ไม่ตั้ง `APP_PASSWORD` = ไม่มีหน้าล็อกอิน (เหมาะตอน dev ในเครื่อง)

## คำสั่งที่ใช้บ่อย

| คำสั่ง | ทำอะไร |
|---|---|
| `npm run dev` / `build` | รัน dev / build production |
| `npm test` | เทสต์ (Vitest) |
| `npm run lint` | ESLint |
| `npm run db:push` / `db:seed` | sync สคีมา / โหลดข้อมูล seed |
| `npm run csv:import` | แปลง CSV → JSON สำหรับ import (ดู `scripts/csv-to-json.ts`) |

สำรอง/ย้ายข้อมูล: ปุ่ม "จัดการข้อมูล" ในแอป (ส่งออก/นำเข้า JSON) — รูปแบบไฟล์ดู `scripts/data/riphsa-import-template.json`
