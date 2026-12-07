# riphsa

แอปฝึกพูดภาษาประจำวัน — ซ้อมพูดการ์ดแบบ SRS คุยกับ AI แล้วพูดประโยคที่ถูกซ้ำ และอ่านบทความรายวัน ประโยคที่เก็บไว้ยังค้นและกดฟังเสียง (TTS) ได้ตอนคุยจริง

หน้า `/` มีสองมุมมอง: **ฝึก** (ค่าเริ่มต้น: ซ้อมพูด · คุย · บทความ พร้อมตัวเลขการพูดของวันนี้) และ **คลัง** (`/?view=library`: รายการ/ชั้นหนังสือ ค้นหา แก้ไข แปลออนไลน์ผ่าน Gemini)

การรู้จำเสียงใช้ได้บน Chrome, Edge และ Safari (Firefox ไม่มี จะเหลือโหมดพลิกการ์ดและพิมพ์ตอบ) คะแนนพูดวัดว่าพูดคำถูกไหม ไม่ได้วัดสำเนียง

## เนื้อหา

ภาษาอังกฤษภาษาเดียว 12 หน่วย (หน่วยละราว 60 คำ เรียงตามความถี่) การ์ดใหม่เป็นประโยคเสมอ ประโยคในหน่วยใช้เฉพาะคำของหน่วยนั้นและก่อนหน้า ส่วนการ์ดที่เก็บเองมาก่อนการ์ดของหน่วย

- รายการคำ: [NGSL-Spoken 1.2](https://newgeneralservicelist.com/ngsl-spoken) โดย Browne และ Culligan สัญญาอนุญาต [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- ประโยคใน `scripts/data/en.json` สร้างจากรายการนี้ (ร่างด้วย Gemini แล้วคัดและเขียนเพิ่ม) เผยแพร่ภายใต้สัญญาเดียวกัน
- `npm run gen:units -- --check` ตรวจกติกาของหน่วย ไม่เรียก Gemini

## Stack

- [Next.js 16](https://nextjs.org) (App Router, Server Actions) + React 19 + Tailwind CSS 4
- [Drizzle ORM](https://orm.drizzle.team) + [Neon](https://neon.tech) Postgres (serverless)
- [Gemini API](https://ai.google.dev) สำหรับแปล/หาประโยคใหม่ · Vitest สำหรับเทสต์

## เริ่มต้น

design system (`@pongpakbn/{fonts,icons,tokens,ui}`) ติดตั้งจาก GitHub Packages (private) — `.npmrc` ของ repo มีแค่บรรทัดชี้ scope `@pongpakbn` ไป `https://npm.pkg.github.com` (ห้ามใส่ token หรือบรรทัด auth ลงไฟล์นี้) ส่วนสิทธิ์อ่านมาจากแต่ละที่ดังนี้:

- **เครื่อง dev**: token แบบ classic ที่มีสิทธิ์ `read:packages` ใน `~/.npmrc` — `//npm.pkg.github.com/:_authToken=<token>`
- **CI (GitHub Actions)**: ไม่ใช้ token ส่วนตัว — แต่ละ package (`ui`, `tokens`, `icons`, `fonts`) ให้สิทธิ์ Actions (Read) กับ repo นี้ workflow จึงใช้ `GITHUB_TOKEN` ได้เลย (ถ้ามี secret `GH_PACKAGES_TOKEN` จะใช้ตัวนั้นก่อน) — เพิ่ม package ใหม่ต้องเพิ่ม repo นี้ใน "Manage Actions access" ของ package นั้นด้วย
- **Vercel**: env `NPM_RC` (Production + Preview) ซึ่งค่าคือ `.npmrc` ทั้งไฟล์ — Vercel ไม่อ่าน `NODE_AUTH_TOKEN`:

  ```ini
  registry=https://registry.npmjs.org
  @pongpakbn:registry=https://npm.pkg.github.com/
  //npm.pkg.github.com/:_authToken=<token ที่มีสิทธิ์ read:packages>
  ```

อัปเดต dependency โดย Dependabot (`.github/dependabot.yml`): เปิด PR ทุกวันจันทร์ 09:00 (เวลาไทย) — `@pongpakbn/*` มาเป็น PR เดียวแบบ group และไม่ต้องรอ, ตัวอื่นรอ 3 วันหลังออกเวอร์ชัน, major แยก PR ละ package, GitHub Actions รวมเป็น PR เดียว · Dependabot อ่าน GitHub Packages ด้วย token ของตัวเองผ่านสิทธิ์ Actions (Read) ของแต่ละ package ไม่ต้องเก็บ token ส่วนตัว · ไม่มี auto-merge: push ไป master = deploy production ต้องมีคนเช็ค Vercel preview แล้ว merge เอง

```bash
npm install
cp .env.example .env          # ใส่ DATABASE_URL (+ GEMINI_API_KEY; WDS_AUTH_* ถ้าจะทดสอบล็อกอินจริง)
npm run db:push               # สร้างตารางตามสคีมา
npm run db:seed               # โหลดคลังเริ่มต้นจาก scripts/data/
npm run dev
```

### ตัวแปร env (`.env`)

| ตัวแปร | จำเป็น | ใช้ทำอะไร |
|---|---|---|
| `DATABASE_URL` | ใช่ | Neon Postgres (pooled connection string + `?sslmode=require`) |
| `GEMINI_API_KEY` | – | แปลออนไลน์ / พูดอีกแบบ / บทความรายวัน / `gen:corpus` — ไม่ตั้ง = ฟีเจอร์ AI แจ้งว่ายังไม่ได้ตั้งคีย์ |
| `WDS_AUTH_APP_URL`, `WDS_AUTH_HUB_URL`, `WDS_AUTH_ISSUER_URL`, `WDS_AUTH_CLIENT_ID`, `WDS_AUTH_CLIENT_SECRET` | production | ล็อกอินผ่าน Workspace (SSO) — ไม่ตั้งตอน dev = ไม่ล็อก, ไม่ตั้งบน production = ตอบ 503 |
| `WDS_AUTH_ALLOWED_USER_IDS` | – | user id ที่เข้าได้ คั่นด้วย comma — ไม่ตั้ง = ทุกบัญชี Workspace เข้าได้ |

## คำสั่งที่ใช้บ่อย

| คำสั่ง | ทำอะไร |
|---|---|
| `npm run dev` / `build` | รัน dev / build production |
| `npm test` | เทสต์ (Vitest) |
| `npm run lint` | ESLint |
| `npm run db:push` | sync สคีมาขึ้น DB ตรงๆ (dev ในเครื่อง — production ใช้ migration ด้านล่าง) |
| `npm run db:generate` / `db:migrate` | สร้างไฟล์ migration จาก `lib/db/schema.ts` ลง `drizzle/` / ใช้ migration ที่ยังไม่ได้ใช้กับ DB |
| `npm run db:baseline -- --status` / `--yes` | ดูประวัติ migration ใน DB (อ่านอย่างเดียว) / บันทึกว่า `0000_baseline` ใช้แล้ว — สำหรับ DB เดิมที่สร้างด้วย `db:push` (ดูหัวข้อ Migration) |
| `npm run db:seed` | โหลดคลังจาก `scripts/data/` — คำเตือน: **ล้างตาราง (TRUNCATE) ก่อน** สถานะ SRS/โปรด/คั่นหน้าหายหมด |
| `npm run db:merge [lang…]` | ขึ้นคลังจากไฟล์ seed แบบ upsert ไม่ล้างตาราง — แก้เฉพาะเนื้อหา สถานะผู้ใช้อยู่ครบ |
| `npm run db:levels` | อัปเดตเฉพาะคอลัมน์ `level` ให้ตรงกับไฟล์ seed |
| `npm run db:backfill-norm` | เติม `word_norm` ของ vocab (รันครั้งเดียวหลัง `db:push` ที่เพิ่มคอลัมน์นี้) |
| `npm run gen:corpus -- <lang>` | ผลิตเนื้อหาเพิ่มด้วย Gemini ลง `scripts/data/<lang>.json` (มี `--dry-run` / `--assign-levels` ฯลฯ ดูหัวไฟล์ `scripts/gen-corpus.ts`) |
| `npm run csv:import` | แปลง CSV → JSON สำหรับ import (ดู `scripts/csv-to-json.ts`) |

สำรอง/ย้ายข้อมูล: ปุ่ม "จัดการข้อมูล" ในแอป (ส่งออก/นำเข้า JSON) — รูปแบบไฟล์ดู `scripts/data/riphsa-import-template.json`

## Migration (สคีมา DB)

ไฟล์ migration อยู่ใน `drizzle/` และ commit เข้า git — ตรวจย้อนหลังได้ว่าสคีมาเปลี่ยนเมื่อไหร่

**ตั้งค่าครั้งแรกกับ DB เดิม (production ที่สร้างด้วย `db:push`)** — ทำครั้งเดียว:

1. `npx drizzle-kit push --strict --verbose` → ต้องขึ้น "No changes detected" (สคีมาจริงตรงกับ `lib/db/schema.ts`)
   — ข้อยกเว้นที่รู้แล้ว: `ALTER TABLE "sentences"/"vocab" ALTER COLUMN "tags" SET DEFAULT '{}'` โผล่ทุกครั้ง
   (บั๊ก drizzle-kit เทียบ default ของคอลัมน์ array ไม่เป็น — `'{}'` กับ `'{}'::text[]`) ยืนยันได้ ไม่แตะข้อมูล
   ถ้ามีคำสั่งอื่นนอกจากสองบรรทัดนี้ = สคีมาไม่ตรงจริง หยุดก่อน
2. `npm run db:baseline -- --status` → ดูว่า `db:migrate` จะข้าม baseline หรือไม่ (อ่านอย่างเดียว)
3. ถ้าบอกว่าต้องบันทึก: `npm run db:baseline -- --yes` → บันทึกว่า `0000_baseline` ใช้แล้ว (ไม่ CREATE TABLE ซ้ำ)

**แก้สคีมาครั้งถัดไป:**

1. แก้ `lib/db/schema.ts`
2. `npm run db:generate -- --name <ชื่อสั้นๆ>` → ตรวจไฟล์ SQL ที่ได้ (โดยเฉพาะ DROP / เปลี่ยน type)
3. `npm run db:migrate` กับ DB production **ก่อน** push โค้ดที่ใช้คอลัมน์ใหม่ไป `master` (push = deploy ทันที)
4. ถ้าต้อง backfill ข้อมูล (แบบ `db:backfill-norm`) รันหลัง migrate

DB ใหม่เปล่าๆ: `npm run db:migrate` ได้เลย ไม่ต้องใช้ `db:baseline`

## ก่อนแก้โค้ด

- [`ARCHITECTURE_RULES.md`](ARCHITECTURE_RULES.md) — กฎโครงสร้าง (ทิศทาง dependency, server/client boundary, auth ใน action)
- [`docs/FEATURE_TEMPLATE.md`](docs/FEATURE_TEMPLATE.md) — แนวทางเพิ่ม feature / เปิดภาษาใหม่
- เช็คก่อน push: `npx tsc --noEmit && npm run lint && npm test` (CI รันชุดเดียวกัน — push ไป `master` = deploy production ทันที)
