# HANDOFF — ผลวิเคราะห์โปรเจกต์ RiPhSa (2026-11-12)

สถานะตอนวิเคราะห์ (branch `master` @ `72e157b`, ยังไม่ได้แก้โค้ด):

- `npx tsc --noEmit` ✅ ผ่าน
- `npm test` ✅ 19 ไฟล์ / 255 เทสต์ผ่าน
- `npm run lint` ⚠️ 0 error, 1 warning (`components/ArticleReader.tsx:192` ขาด dep `fetchArticle`)
- ARCHITECTURE_RULES ทั้ง 8 ข้อ: ไม่พบการละเมิด (`fetch(` อยู่แค่ใน `lib/gemini-client.ts` + `public/sw.js`, ไม่มี `any`, action ที่เขียน DB มี `assertAuthed` + `revalidatePath` ครบ — ยกเว้น `ensureTodayArticle` ที่จงใจไม่ revalidate และมีคอมเมนต์อธิบายไว้)

ก่อนลงมือ อ่าน `ARCHITECTURE_RULES.md`, `docs/FEATURE_TEMPLATE.md` และ docs ของ Next ใน `node_modules/next/dist/docs/` (ตาม AGENTS.md)

## ความคืบหน้า

- ✅ ข้อ 1–2 (P0) — branch `fix/handoff-p0`
- ✅ ข้อ 3, 4, 5, 12, 13, 14 — branch `fix/handoff-p1` (ต่อจาก p0)
  - ข้อ 4: `shadcn` ถูก import ใน `app/globals.css` (`shadcn/tailwind.css`) ไม่ใช่แค่ CLI — ใช้ตอน build เท่านั้น อยู่ devDependencies ได้ (เหมือน `tailwindcss`)
  - ข้อ 5: เหลือ `react-hooks/set-state-in-effect` 1 จุดใน `OnlineLookup.tsx` (คนละกฎ — reset state ตอน query เปลี่ยน ไม่ใช่ stale closure)
- ✅ ข้อ 6 (เตรียมแล้ว — ยังไม่ได้แตะ DB จริง): `drizzle/0000_baseline.sql` + `npm run db:baseline -- --yes` (`scripts/mark-migration-baseline.ts`) + ขั้นตอนใน README หัวข้อ Migration — **ต้องรันกับ production เอง**: `db:push` ให้ขึ้น "No changes" แล้ว `db:baseline`
- ✅ ข้อ 8: logic ย้ายเข้า `lib/` — `lib/review-session.ts` (buildDeck + state machine แบบ pure มีเทสต์), `lib/use-today-article.ts`, `lib/use-hide-on-scroll.ts`, `lib/use-vault-shortcuts.ts`, `components/vault/LanguageSelect.tsx`
- ✅ ข้อ 10: Playwright smoke (`e2e/`, `npm run test:e2e`, job `e2e` ใน CI) — ไม่มี DB จึงคุมแค่ login/CSP/หน้า DB ล่ม; flow ค้นหา/ทบทวนจริงยังต้องมี DB ทดสอบ (Neon branch)
- ✅ ข้อ 11: CSP แบบ nonce ใน `proxy.ts` + `lib/csp.ts` (style ยังเป็น `'unsafe-inline'` โดยตั้งใจ — ดูหัวไฟล์)
- ➖ ไม่ทำโดยตั้งใจ: ข้อ 7 (rate limit in-memory — รับได้สำหรับ single-user), ข้อ 9 (แบ่งหน้าฝั่ง server — ยังไม่ถึง 10k แถว และแลกกับโหมดออฟไลน์)
- ✅ ที่เจอเพิ่มหลังวิเคราะห์ (แก้แล้ว):
  - ทบทวนก่อนถึงกำหนด (โหมดทั้งหมด/โปรด/คั่นหน้า) ไม่ขยาย interval อีก — `gradeSrs` ใน `lib/srs.ts`
  - ออกกลางรอบ → คะแนนเข้าคิว (`usePersistUnfinishedSession`) + ปุ่ม "จบตรงนี้"
  - session ที่คิวไว้ตอนออฟไลน์ส่ง `queuedAt` → server ลงปูม/คำนวณ dueAt ตามวันจริง (`resolveReviewedAt`) และข้ามคะแนนที่เก่ากว่า/ส่งซ้ำ (`isStaleReview`)
  - `applyReviewGrades` เขียนด้วย `db.batch` (HTTP transaction เดียวของ Neon) — สำเร็จหรือล้มทั้งก้อน

---

## 🔴 P0 — บั๊กจริง (แก้เร็ว)

### 1. ธงภาษาพังตอนออฟไลน์
- ไฟล์: `public/sw.js` → `const FLAG_PRECACHE = ['/flags/us.svg']`
- ปัญหา: `lib/languages.ts` เปิดใช้อยู่ 6 ภาษา (en, ja, ko, zh, id, de) แต่ precache ธงไว้แค่ `us` พอออฟไลน์แล้วเปิด dropdown ธงอีก 5 ภาษาจะขึ้นเป็นรูปเสีย (ธงเป็น `<img loading="lazy">`)
- แก้: เพิ่ม `/flags/jp.svg`, `/flags/kr.svg`, `/flags/cn.svg`, `/flags/id.svg`, `/flags/de.svg` แล้ว bump `VERSION` จาก `riphsa-v7` เป็น `riphsa-v8`
- ต่อยอด (ไม่บังคับ): เพิ่มเทสต์ที่เทียบ `FLAG_PRECACHE` กับ `LANGUAGES.filter(l => l.enabled)` คนจะได้ไม่ลืมเวลาเปิดภาษาใหม่

### 2. `isArticleLang` รับคีย์ของ prototype ด้วย
- ไฟล์: `lib/article.ts:27` → `return lang in ARTICLE_LANG_META`
- ปัญหา: ค่าอย่าง `'constructor'`, `'toString'`, `'__proto__'` ผ่านได้ ทำให้ `ensureTodayArticle` / `defineWord` เรียก Gemini (เผาโควตา) และเขียนแถว `articles` ด้วย lang ขยะลง DB ได้ ต้อง login ก่อนถึงทำได้ แต่ก็ยังเป็นช่องโหว่
- แก้: `return Object.hasOwn(ARTICLE_LANG_META, lang)` แล้วเพิ่มเคสใน `lib/article.test.ts`

---

## 🟡 P1 — ควรปรับ

3. **ใส่ `import 'server-only'`** ใน `lib/gemini-rate-limit.ts` และ `lib/auth-guard.ts` ให้ตรงกฎข้อ 8 (ตอนนี้ยังไม่พังเพราะใช้ `next/headers` อยู่)
4. **เก็บกวาด `package.json`:**
   - `shadcn` อยู่ใน `dependencies` แต่เป็น CLI → ย้ายไป `devDependencies`
   - `@types/node` เป็น `^20` แต่ `engines` เป็น `>=22` และ CI ใช้ Node 24 → ปรับให้ตรงกัน
5. **`eslint-disable react-hooks/exhaustive-deps` 5 จุด** รวมกับ lint warning อีก 1 จุด เสี่ยงเจอ stale closure (เช่น handler คีย์ลัดเรียก `handleGrade`/`goNext` ตัวเก่า) แนะนำให้ใช้ `useEffectEvent` (React 19.2) แทนการปิด lint
   - `components/ReviewSession.tsx:305`, `:321`
   - `components/lookup/OnlineLookup.tsx:139`, `:144`
   - `components/lookup/RephraseDialog.tsx:112`
   - `components/ArticleReader.tsx:192` (warning)
6. **ยังไม่มีไฟล์ migration**: ตอนนี้ใช้แค่ `db:push` ยังไม่มีโฟลเดอร์ `drizzle/` และมีคอลัมน์ที่ต้อง backfill เอง (`word_norm`) ทั้งที่ push ไป master = deploy production ทันที ควรเปลี่ยนไปใช้ `db:generate` + `db:migrate` เพื่อให้ตรวจย้อนหลังได้และ rollback ได้
7. **Rate limit อยู่ใน memory** (`app/login/actions.ts`, `lib/gemini-rate-limit.ts`): แยกกันคนละ instance บน Vercel ในคอมเมนต์ยอมรับข้อนี้ไว้แล้ว ยังรับได้สำหรับแอปผู้ใช้คนเดียว แต่ถ้าเปิดให้คนอื่นใช้เมื่อไหร่ ควรย้ายไปเก็บที่ Upstash/Redis หรือตารางใน Neon

## 🟡 P2 — Refactor ใหญ่ (แยก PR)

8. **Component ใหญ่เกินไป:**
   - `components/RiPhSaApp.tsx` 804 บรรทัด / 23 hooks → แยก header, ส่วนเลือกภาษา (`LANG_GROUPS`, `SELECT_ITEMS`) และ handler คีย์ลัด/scroll ออกมา
   - `components/ReviewSession.tsx` 686 บรรทัด → ย้าย logic ของ session (deck, index, revealed, grades, goNext/goPrev/handleGrade) ไปเป็น hook ใน `lib/` (ตามกฎข้อ 2)
   - `components/ArticleReader.tsx` 591 บรรทัด
9. **การโหลดคลังทั้งภาษาในครั้งเดียว**: `queryLangCorpus` (`lib/db/queries.ts`) ดึงทุกแถวมาที่ client ตอนนี้ไฟล์ seed ภาษาละราว 500KB ยังรับไหว แต่ถ้าถึง 10k+ แถวต่อภาษา ควรค้นและแบ่งหน้าฝั่ง server ข้อควรระวัง: โหมดออฟไลน์ (`use-offline-snapshot`, sw cache ของ "/") พึ่งการที่ฝังคลังไว้ใน RSC

## 🟢 ควรเพิ่ม

10. **เทสต์ฝั่ง component/E2E**: เทสต์ทั้งหมดอยู่ใน `lib/` ส่วน `components/` ไม่มีเลย อย่างน้อยควรมี Playwright smoke test (ค้นหาแล้วฟังเสียง, ทบทวนแล้วให้คะแนน, เปิด `/article`, login เมื่อตั้ง `APP_PASSWORD`)
11. **CSP header** ใน `next.config.ts` (จดไว้ว่า "จะทำรอบหน้า") ต้องใช้ nonce/hash กับ inline theme script ใน `app/layout.tsx`
12. **README**: เพิ่มคำสั่ง `db:merge`, `db:levels`, `db:backfill-norm`, `gen:corpus`, env `GEMINI_API_KEY` และลิงก์ไปที่ `ARCHITECTURE_RULES.md` / `docs/FEATURE_TEMPLATE.md`

## ➖ ควรลด

13. **`logo.jpg` (88KB) และ `meaning.jpg` (335KB) ที่ root**: ไม่มีโค้ดไหนใช้งาน (มีแค่คอมเมนต์ใน `RiPhSaApp.tsx:325` ที่อ้างถึง แอปใช้ `public/logo.png`) → ย้ายไป `docs/assets/` หรือลบ
14. **ค่าคงที่ rate limit ซ้ำ**: `lib/ai-budget.ts` (client) กับ `lib/gemini-rate-limit.ts` (server) ประกาศ `WINDOW_MS`, `MAX_PER_WINDOW`, `MAX_PER_DAY` ซ้ำกัน ควรย้ายไปไว้ในไฟล์ค่าคงที่ที่ใช้ร่วมกันไฟล์เดียว

---

## ลำดับที่แนะนำ

1. P0 ข้อ 1–2 → PR เดียว
2. ข้อ 3, 4, 13, 14 (งานจุกจิก) → PR เดียว
3. ข้อ 5 (hooks / `useEffectEvent`)
4. ข้อ 6 (migration) ต้องตกลงขั้นตอน deploy ก่อน
5. ข้อ 8 และ 10 (refactor + E2E) แยก PR ทีละ component

เช็คก่อนจบทุก PR: `npx tsc --noEmit && npm run lint && npm test` และ checklist ท้าย `ARCHITECTURE_RULES.md`
