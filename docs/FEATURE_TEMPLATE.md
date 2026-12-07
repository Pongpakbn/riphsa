# FEATURE_TEMPLATE — แม่แบบของ feature ใน RiPhSa

คู่มือ "จะสร้าง feature ใหม่บนรางเดิม ต้องทำอะไรบ้าง" — ใช้ **Vocab Vault (คลังคำศัพท์/ประโยค)** เป็น
reference feature เพราะเป็นเส้นทางเดียวในแอปที่วิ่งครบทุกชั้นในทิศทางเดียวโดยไม่มีข้อยกเว้น
(ฝั่ง sentences กับ vocab เป็น mirror ของกันเอง — โครงเดียว ต่างกันแค่ field)

กฎเหล็ก (layering, auth, การห้าม fetch นอก gemini-client) อยู่ที่ [ARCHITECTURE_RULES.md](../ARCHITECTURE_RULES.md) —
เอกสารนี้คือ "วิธีเดินบนราง" เชิงปฏิบัติ ไม่ใช่กฎใหม่

## 1) แผนที่ชั้น (layer map) — อ่านจากบนลงล่าง

| ชั้น | ไฟล์ต้นแบบ | หน้าที่ |
|---|---|---|
| Route (server) | `app/page.tsx` | Server Component, `force-dynamic`, อ่านข้อมูลตอน render ผ่าน strict query แล้วส่งเป็น prop `seed` |
| Schema | `lib/db/schema.ts` | ตาราง drizzle — PK composite `(lang, id)` + index ที่ `lang` |
| DAL อ่าน | `lib/db/queries.ts` | `getLangCorpusStrict` ฯลฯ — ชื่อลงท้าย `Strict` = **โยน error ไม่กลืน** ให้ caller แยก "ไม่มีข้อมูล" ออกจาก "DB ล่ม"; `rowTo*` แปลง `Date → ISO string` |
| DAL เขียน | `lib/db/actions.ts` | `'use server'` — ทุก export: `assertAuthed()` → validate/sanitize (`lib/db/validate.ts`) → **query ด้วยค่าที่สะอาด** → `revalidatePath('/')` |
| Validation | `lib/db/validate.ts` | sanitize/clamp pure function — แยกไฟล์เพื่อเทสต์ได้ (ไม่มี `'use server'`) |
| Hook โหลด | `lib/use-lang-corpus.ts` | cache รายภาษา: ภาษา default มาจาก SSR seed, ภาษาอื่นโหลดผ่าน action แบบ race-guard + error/retry |
| Hook เขียน | `lib/use-corpus-writes.ts` | `runWrite`: `useOptimistic` → server action → `refreshAfterWrite` → toast; คืน `Promise<boolean>` ให้ caller await ก่อนปิด dialog |
| Guard | `lib/use-guarded-saves.ts` + `isDuplicate*` (`lib/data.ts`) | กันบันทึกซ้ำก่อนเขียน — ทุกทางเข้าบันทึก (ฟอร์ม/Lookup/Rephrase) ผ่านทางเดียวกัน |
| Logic ดิบ | `lib/vault-search.ts`, `lib/vault-query.ts` | pure function: ดัชนีค้นหา, ตัวกรอง/เรียง/แบ่งหน้า — ไม่มี React เลย เทสต์ node env ได้ |
| Hook มุมมอง | `lib/use-vault-search.ts`, `lib/use-vault-query.ts` | debounce + memo + state ของ "การดู" (กรอง/เรียง/หน้า) ครอบ pure logic ด้านบน |
| UI ประกอบ | `components/RiPhSaApp.tsx` | composition + render เท่านั้น — แทบไม่มี business logic |
| UI ชิ้นเดี่ยว | `components/vault/VocabCard.tsx`, `components/vault/VaultTabs.tsx`, ... | การ์ด/ปุ่ม/ไดอะล็อก — รับ props + callback ไม่รู้จัก DB; จัดโฟลเดอร์ตาม feature (`vault/ review/ speak/ lookup/ settings/ shared/`) — หน้า composition เท่านั้นที่อยู่ root |

## 2) เดินเส้นทางจริง

**อ่าน (ตอน render):** `app/page.tsx` → `getLangCorpusStrict('en')` (throw ถ้า DB ล่ม → ส่ง `seedFailed` ให้ client เปิด snapshot/การ์ด error) → prop `seed` → `useLangCorpus` → `normalizeLangData` → `current`

**อ่าน (สลับภาษา):** `loadLangCorpus(lang)` action (ก็ `assertAuthed` เหมือนเขียน) → ใส่ cache ใน state → `refreshAfterWrite` หลังทุก write ของภาษาที่ไม่ใช่ default

**เขียน:** UI เรียก guarded saver → `runWrite(op, () => upsertVocab(...))` → optimistic โผล่ทันที → server: `assertAuthed` → `sanitizeVocab` → upsert (preserve `favorite/toReview/createdAt` ตอนแก้เนื้อหา) → `revalidatePath('/')` → seed ใหม่มาถึงพอดี

## 3) ธรรมเนียมที่ต้องถือ

- **strict ตั้งชื่อ `*Strict`** เมื่อ query ต้องโยน error — และ "กลืน error" ต้องเป็นการตัดสินใจที่เขียนคอมเมนต์ไว้ ไม่ใช่ default
- **validate แล้วใช้ค่าที่สะอาด**: ห้าม sanitize "สำเนา" แล้วไป query ด้วยค่าดิบ (ค่ายาวเกิน limit จะหลุดการตรวจ — ดูคอมเมนต์ใน `lib/db/actions.ts`)
- **write ทุกตัววิ่งผ่าน `runWrite`** — ห้ามเรียก action เขียน DB ตรงๆ จาก UI (เสีย optimistic/toast/offline latch ทั้งชุด)
- **`Promise<boolean>` จาก saver** — caller (dialog) ต้อง await ก่อนปิดฟอร์ม/ติ๊ก "บันทึกแล้ว" ไม่งั้น latch สำเร็จทั้งที่ write ล้ม
- **pure logic แยกไฟล์เพื่อเทส**: ไฟล์ `lib/*.ts` ธรรมดา (ไม่มี directive) = pure/testable; `'use server'`/`'server-only'` = รันฝั่ง server เท่านั้น; hook = `"use client"` + ชื่อ `use-*.ts`
- **lib ห้าม import จาก `components/`** — hook ที่ต้องใช้ i18n ให้รับ `t: TFunction` เป็นพารามิเตอร์ (ตัวอย่าง: `use-guarded-saves.ts`)
- **i18n เพิ่มพร้อมกันสองพจนานุกรม** (`lib/i18n/en.ts` + `th.ts`) — template literal type ทำให้ชื่อ `{var}` ผิดเป็น compile error; เทส parity จะจับ key หาย
- **ปรับ state ตอน render แทน effect** เมื่อ sync กับ prop/ค่าอื่น ("prevKey" pattern เช่น filterKey ใน `use-vault-query.ts`) — หลีก setState-in-effect/cascading render
- **debounce ของหนัก**: ค้นหา 250ms + คำค้น "นิ่ง" (ซ้อนอีกชั้น 300ms) สำหรับ gate ปุ่ม CTA
- **คอมเมนต์อธิบาย "ทำไม" เป็นภาษาไทย** — เหตุผล/ข้อจำกัด/edge case ที่โค้ดมองไม่เห็น ตามสไตล์ repo

### ธรรมเนียมจากงานฝึกพูด (หน้า `/` สองมุมมอง)

- `/` มีมุมมอง `practice` (เริ่มต้น) และ `library` (`/?view=library`) ผ่าน `lib/home-view.ts` — สลับด้วย history API ไม่เพิ่ม route เพื่อให้ออฟไลน์ยังเปิดคลังได้
- สถานะรายวันที่หายได้ (ติ๊กขั้นของวัน, ตัวเลขการพูด) เก็บใน localStorage พร้อมวันที่จาก `todayBangkok()` แทนการเพิ่มตาราง ค่าเริ่มต้นที่เป็น object ต้องเป็น reference คงที่ (ดู `lib/use-speaking-stats.ts`)
- ทุกฟีเจอร์ที่ใช้ไมค์ต้องมีทางสำรองเมื่อไม่มี speech recognition (`useSpeechSupported`) และให้คะแนนในเครื่องด้วย `scoreSpeech`
- จุดใหม่ที่ผู้เรียนพูด ให้เรียก `record` จาก `useSpeakingStats` ที่จุดเรียก ไม่ใส่ใน `useSpeechRecognition` เพราะช่องค้นหาก็ใช้ hook นั้น
- ลำดับการ์ดใหม่มาจาก `orderNewPool` (`lib/starter-path.ts`) ที่เดียว ห้ามสุ่มหรือเรียงเองที่อื่น

## 4) Checklist: สร้าง feature ใหม่บนรางนี้ (12 ขั้น)

1. นิยามข้อมูล: เพิ่ม type ใน `lib/types.ts` (field ใหม่ทำเป็น optional + มี normalizer เติม default)
2. เพิ่มตารางใน `lib/db/schema.ts` (PK composite `(lang, id)` + index `lang`) → `npm run db:push`
3. เขียน sanitizer ใน `lib/db/validate.ts` (pure) + เทสใน `validate.test.ts`
4. เขียน query อ่านใน `lib/db/queries.ts` — ชื่อ `get*Strict` + mapper `rowTo*`
5. เขียน action ใน `lib/db/actions.ts` — `assertAuthed` → sanitize → เขียนด้วยค่าสะอาด → `revalidatePath`
6. อ่านตอน render ใน server component ของหน้า (ส่ง seed เข้า client เป็น prop)
7. pure logic ของ feature แยกเป็น `lib/<feature>.ts` + เทส collocated
8. hook ของ feature เป็น `lib/use-<feature>.ts` (`"use client"` ครอบ pure logic)
9. UI: การ์ด/ไดอะล็อกเป็น component เดี่ยว รับ props; หน้าหลักทำหน้าที่ประกอบเท่านั้น
10. เพิ่มคำศัพท์ UI ใน `lib/i18n/en.ts` + `th.ts` พร้อมกัน
11. เช็คเส้นทาง offline ของ feature (ปุ่ม AI disable ออฟไลน์ / snapshot / SW cache — ดู `public/sw.js`, `lib/use-online-status.ts`)
12. เดิน self-check ท้ายไฟล์ ARCHITECTURE_RULES.md ทุกครั้งก่อนจบงาน

## 5) สูตร: เปิดใช้ภาษาใหม่

โครง 11 ภาษามีอยู่แล้วทั้งหมด — เปิดจริงเมื่อ "มีเนื้อหาจริง" เท่านั้น:

1. **`enabled: true`** ที่ภาษานั้นใน `lib/languages.ts` — ธงจะโผล่ใน dropdown ทันที (แค่ visibility เท่านั้น:
   `LANG_CODES` ใน `lib/db/actions.ts` มาจาก `LANGUAGES` ทั้งตัว จึงเขียน/อ่าน DB ได้ทุกภาษาอยู่แล้ว)
2. **เตรียมเนื้อหา**: ทำ CSV แล้ว `npm run csv:import` (ดู `scripts/csv-to-json.ts` — tags คั่นด้วย `|` —
   ใช้ผลิต*ไฟล์นำเข้า*เท่านั้น; seed หลักคือ `scripts/data/<lang>.json` หนึ่งไฟล์ต่อภาษา ดูแลด้วยมือ —
   ชื่อไฟล์ต้องตรง key เดียวใน `data` และห่อรูป ExportFile จึงนำเข้าเดี่ยวๆ ผ่านแอปได้ด้วย) →
   **นำเข้าแบบ merge ผ่านหน้าแอป (ManageDataDialog → import)** = แนะนำ: upsert ตาม `(lang, id)` ไม่ลบของเดิม
   คำเตือน: `npm run db:seed` จะ **TRUNCATE** `sentences`+`vocab` ทั้งตารางก่อน insert — ใช้เฉพาะ dev DB เท่านั้น
3. **คำอ่านอัตโนมัติ**: มีให้ zh/ja/ko แล้ว (`lib/reading.ts` กระจายไป `lib/reading/{zh,ja,ko}.ts` แบบ dynamic import —
   ภาษาอื่นคืน null ผู้ใช้กรอกเอง) ถ้าเพิ่มภาษาใหม่ที่ไม่ใช่ Latin ให้ทำตามแพทเทิร์น `lib/reading/ko.ts` + เทส
4. **TTS/STT**: ใช้รหัส BCP-47 ที่ตั้งไว้ใน `lib/languages.ts` (`tts`) — `useSpeak` เลือกเสียง exact ก่อน fallback base lang
5. **ค้นหา**: ยืนยัน `searchNorm` (`lib/utils.ts`) กับตัวอักษรของภาษานั้น — ตัดเฉพาะ diacritic ละติน/กรีก
   (U+0300–036F) เท่านั้น ไทย/เกาหลี (เพราะ NFD สลายเป็น jamo แล้ว query ก็ normalize ทางเดียวกัน)/ซีริลลิกคงเส้นคงวา
6. **ฝึกออกเสียง**: `scoreSpeech` (`lib/levenshtein.ts`) สลับเป็น diff ระดับตัวอักษรอัตโนมัติเมื่อเจอ CJK —
   ภาษาใหม่ที่ไม่มีช่องว่างควรเช็ค charMode ครอบ script ของตัวเองด้วย
7. **เทสที่ควรมีเมื่อแตะ per-language behavior**: เพิ่มเคสใน `lib/utils.test.ts` (searchNorm) / `lib/levenshtein.test.ts` (scoring)

## 6) ธรรมเนียมการเทส

- vitest, node env, alias `@` — รัน `npm test`
- **เทสเฉพาะ pure logic** (lib/*.ts ที่ไม่มี directive) — ไม่มี component/DB test
- colocated: `<ไฟล์>.test.ts` อยู่ข้าง source; คำอธิบาย `it()` เป็นภาษาไทย บอกพฤติกรรมไม่ใช่ชื่อฟังก์ชัน
- CI (`.github/workflows/ci.yml`): `tsc --noEmit` + eslint + vitest — ผ่านทั้งสามก่อนจบงานเสมอ

## 7) กับดักที่เคยโดน (อ่านก่อนแตะ vault)

- **ลำดับ hook ห้ามเปลี่ยนตามเงื่อนไข** — ทุก hook (รวม useVaultSearch/useVaultQuery/useGuardedSaves)
  ต้องถูกเรียกก่อน early-return ของ seedFailed ใน RiPhSaApp
- **filterKey ใช้คำค้น raw ไม่ใช่ค่า debounce** — พิมพ์ปุ๊บต้อง reset หน้าทันที ไม่รอหน่วง
- **อย่ากลืน error ใน query ใหม่โดยไม่ตั้งใจ** — "คลังว่าง" กับ "DB ล่ม" ต้องแยกได้ใน UI
- **อย่าเรียก action เขียน DB ตรงๆ จาก UI** — เสีย optimistic + dedupe + offline latch (feature อื่นที่ยังเบี่ยง:
  ArticleReader เรียก `upsertVocab` ตรงๆ และ ChatSession เรียก `upsertSentence` ตรงๆ — สองหน้านี้ไม่ได้ถือคลังจึงใช้ `runWrite` ไม่ได้
  ชดเชย dedupe ด้วยการถาม server ก่อนเขียน (`vocabWordExists` / `sentenceExists`) — ไว้ปรับเข้าแม่แบบในภายหลัง)
- **Thai combining marks**: ตัดข้อความยาวด้วย CSS truncate ไม่ใช่ `slice()` ใน JS (ตัดกลางสระ/วรรณยุกต์พัง)
