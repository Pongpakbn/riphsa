# ARCHITECTURE_RULES

กฎโครงสร้างโค้ดของ RiPhSa — AI/agent ต้องทำตามทุกข้อ ก่อนแตะโค้ด

ทิศทาง dependency (ห้ามย้อนกลับ):

    app/ + components/  →  lib/ (actions · queries · hooks · business logic)  →  lib/db/ + lib/gemini-client.ts

1. **UI ห้ามเรียก API/DB โดยตรง** — client component ต้องเขียน/เรียก AI ผ่าน server actions เท่านั้น (`lib/db/actions.ts`, `lib/gemini.ts`, `lib/article-actions.ts`); อ่านข้อมูลตอน render ผ่าน `lib/db/queries.ts` จาก server component เท่านั้น
2. **Business rules อยู่ใน `lib/` เท่านั้น** — validation/domain logic ห้ามฝังใน `components/` หรือ `app/` (UI เก็บแค่ presentation + state)
3. **`fetch()` ห้ามปรากฏนอก `lib/gemini-client.ts`** — external API รวมจุดเดียว (timeout + error mapping อยู่ที่นี่แล้ว)
4. **`process.env.DATABASE_URL` ห้ามปรากฏนอก `lib/db/index.ts`** — ทุก query ผ่าน drizzle จากไฟล์นั้น (ข้อยกเว้นเดียว: สคริปต์ CLI ใน `scripts/` ที่รันด้วย tsx นอก Next — import `lib/db/index.ts` ไม่ได้เพราะ `server-only`)
5. **Server action ที่เขียน DB ทุกตัว** ต้องเรียก `assertAuthed()` ก่อน และ `revalidatePath` หลังเขียนเสร็จ
6. **`lib/db/` คือ DAL — ห้าม import อะไรจาก `components/` หรือ `app/`** (ในทางกลับกัน UI ก็ห้ามแตะ drizzle/schema โดยตรง ต้องผ่าน queries/actions)
7. **TypeScript strict** (บังคับโดย tsconfig อยู่แล้ว) — **ห้าม `any` ใน signature** ใช้ `unknown` แล้ว narrow แทน
8. **Respect server/client boundary** — ไฟล์ที่แตะ DB หรือ API key ต้องมี `import 'server-only'` หรือ `'use server'`; helper ทั่วไปห้ามอยู่ในไฟล์ `'use server'` เพราะทุก export กลายเป็น endpoint สาธารณะ

ก่อนจบงานเช็คตัวเอง: ไม่มี `fetch(` ใหม่นอก gemini-client · ไม่มี `any` ใหม่ใน signature · action ใหม่มี `assertAuthed` + `revalidatePath` · dependency ไม่ย้อนทาง

แนวทางครบชุด "สร้าง feature ใหม่/เปิดภาษาใหม่บนรางเดียวกัน" (layer map + checklist + กับดัก): ดู `docs/FEATURE_TEMPLATE.md`
