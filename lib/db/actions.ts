// Server Actions — ทุกการเขียน (เพิ่ม/แก้/ลบ/โปรด) ผ่านทางนี้
// 'use server' → ทุก export เป็น async function ที่รันฝั่ง server เท่านั้น (client เรียกผ่าน RPC)
// หลังเขียนเสร็จ revalidatePath('/') ให้ Next render หน้าใหม่ด้วยข้อมูลล่าสุด
//
// สิทธิ์: ทุก export เรียก assertAuthed() ก่อน (เช็ค cookie ที่ proxy ใช้เดียวกัน) —
// ไม่พึ่ง proxy อย่างเดียว เพราะ Server Action คือจุดเข้าที่ใคร POST มาได้
// ถึงกระนั้น ทุก input จาก client ถือว่า "ไม่น่าเชื่อถือ" → ผ่าน sanitize/validate ก่อนเขียน DB เสมอ
// (validation helpers อยู่ที่ ./validate — แยกไว้ให้เทสต์ได้)

'use server'
import { revalidatePath } from 'next/cache'
import { and, eq, sql } from 'drizzle-orm'
import { getDb } from './index'
import { sentences, vocab } from './schema'
import { getLangCorpusStrict, getAllCorpusStrict } from './queries'
import { assertAuthed } from '@/lib/auth-guard'
import { LIMIT, cleanStr, assertKey, safeToDate, sanitizeSentence, sanitizeVocab } from './validate'
import { hasNormalizedWord } from '@/lib/data'
import { LANGUAGES } from '@/lib/languages'
import type { LangData, Sentence, Vocab } from '@/lib/types'

// เขียน/อ่าน DB ได้เฉพาะภาษาที่แอปรู้จัก — กัน import มุดสร้าง lang partition กวนๆ (regex อย่างเดียวไม่พอ)
const LANG_CODES = new Set(LANGUAGES.map((l) => l.code))

// ---- helper: type แอป → row DB (createdAt string → Date) ----
// หมายเหตุ: upsert ชนของเดิม (ON CONFLICT) แก้เฉพาะเนื้อหา — ไม่แตะ favorite/toReview/createdAt เพื่อ preserve ค่าเดิมตอนแก้เนื้อหา
function sentenceToRow(lang: string, s: Sentence) {
  return {
    lang,
    id: s.id,
    sentence: s.sentence,
    reading: s.reading || null,
    thai: s.thai,
    note: s.note ?? '',
    category: s.category,
    tags: s.tags ?? [],
    favorite: s.favorite ?? false,
    toReview: s.toReview ?? false,
    createdAt: safeToDate(s.createdAt),
  }
}

function vocabToRow(lang: string, v: Vocab) {
  return {
    lang,
    id: v.id,
    word: v.word,
    reading: v.reading || null,
    pos: v.pos,
    thai: v.thai,
    example: v.example,
    tags: v.tags ?? [],
    favorite: v.favorite ?? false,
    toReview: v.toReview ?? false,
    createdAt: safeToDate(v.createdAt),
  }
}

// ---- sentence CRUD ----
// internal: upsert ไม่ revalidate (ใช้ใน importCorpus ที่เขียนหลายรายการ → revalidate ครั้งเดียวตอนท้าย)
// INSERT ... ON CONFLICT DO UPDATE statement เดียว — เดิม SELECT แล้วค่อยเลือก insert/update มี race
// ตอนกดบันทึกซ้ำเร็วๆ (สองทางเห็น "ยังไม่มี" พร้อมกัน → ตัวหลังชน PK) — โครงเดียวกับ sBulk ใน importCorpus
async function _upsertSentence(lang: string, s: Sentence) {
  const clean = sanitizeSentence(s)
  await getDb().insert(sentences).values(sentenceToRow(lang, clean)).onConflictDoUpdate({
    target: [sentences.lang, sentences.id],
    set: {
      sentence: sql`excluded.sentence`,
      reading: sql`excluded.reading`,
      thai: sql`excluded.thai`,
      note: sql`excluded.note`,
      category: sql`excluded.category`,
      tags: sql`excluded.tags`,
      // ไม่ set favorite/toReview/createdAt — preserve ของเดิม
    },
  })
}

// clamp + validate key แล้วคืน "ค่าที่สะอาด" กลับไปใช้จริง
// (ห้าม validate ของสำเนาแล้วไป query ด้วยของดิบ — ค่าที่ยาวเกิน limit จะหลุดการตรวจ)
function keyOrThrow(field: string, v: string, max: number): string {
  const clean = cleanStr(v, max)
  assertKey(field, clean)
  return clean
}

// lang เฉพาะ: ผ่าน key validation + ต้องอยู่ใน LANG_CODES เท่านั้น
function langOrThrow(v: string): string {
  const lc = keyOrThrow('lang', v, LIMIT.lang)
  if (!LANG_CODES.has(lc)) throw new Error('ภาษาไม่ถูกต้อง')
  return lc
}

// upsert: มี id อยู่ → update, ไม่มี → insert (เช็คด้วย composite key lang+id)
export async function upsertSentence(lang: string, s: Sentence) {
  await assertAuthed()
  const lc = langOrThrow(lang)
  await _upsertSentence(lc, s)
  revalidatePath('/')
}

export async function deleteSentence(lang: string, id: string) {
  await assertAuthed()
  const lc = langOrThrow(lang)
  const cid = keyOrThrow('id', id, LIMIT.id)
  const db = getDb()
  await db.delete(sentences).where(and(eq(sentences.lang, lc), eq(sentences.id, cid)))
  revalidatePath('/')
}

// ---- vocab CRUD ----
// โครงเดียวกับ _upsertSentence — statement เดียว ไม่มี read-then-write race
async function _upsertVocab(lang: string, v: Vocab) {
  const clean = sanitizeVocab(v)
  await getDb().insert(vocab).values(vocabToRow(lang, clean)).onConflictDoUpdate({
    target: [vocab.lang, vocab.id],
    set: {
      word: sql`excluded.word`,
      reading: sql`excluded.reading`,
      pos: sql`excluded.pos`,
      thai: sql`excluded.thai`,
      example: sql`excluded.example`,
      tags: sql`excluded.tags`,
    },
  })
}

export async function upsertVocab(lang: string, v: Vocab) {
  await assertAuthed()
  const lc = langOrThrow(lang)
  await _upsertVocab(lc, v)
  revalidatePath('/')
}

export async function deleteVocab(lang: string, id: string) {
  await assertAuthed()
  const lc = langOrThrow(lang)
  const cid = keyOrThrow('id', id, LIMIT.id)
  const db = getDb()
  await db.delete(vocab).where(and(eq(vocab.lang, lc), eq(vocab.id, cid)))
  revalidatePath('/')
}

// ---- favorite toggle ----
// UPDATE เดียวพลิกค่าใน SQL เลย — 1 query ไม่มี read-then-write race ตอนกดรัวๆ
// (แถวไม่มีอยู่ = update 0 แถว = no-op ให้ผลเหมือนเดิม)
export async function toggleSentenceFavorite(lang: string, id: string) {
  await assertAuthed()
  const lc = langOrThrow(lang)
  const cid = keyOrThrow('id', id, LIMIT.id)
  const db = getDb()
  await db
    .update(sentences)
    .set({ favorite: sql`not ${sentences.favorite}` })
    .where(and(eq(sentences.lang, lc), eq(sentences.id, cid)))
  revalidatePath('/')
}

export async function toggleVocabFavorite(lang: string, id: string) {
  await assertAuthed()
  const lc = langOrThrow(lang)
  const cid = keyOrThrow('id', id, LIMIT.id)
  const db = getDb()
  await db
    .update(vocab)
    .set({ favorite: sql`not ${vocab.favorite}` })
    .where(and(eq(vocab.lang, lc), eq(vocab.id, cid)))
  revalidatePath('/')
}

// ---- to-review toggle ----
export async function toggleSentenceToReview(lang: string, id: string) {
  await assertAuthed()
  const lc = langOrThrow(lang)
  const cid = keyOrThrow('id', id, LIMIT.id)
  const db = getDb()
  await db
    .update(sentences)
    .set({ toReview: sql`not ${sentences.toReview}` })
    .where(and(eq(sentences.lang, lc), eq(sentences.id, cid)))
  revalidatePath('/')
}

export async function toggleVocabToReview(lang: string, id: string) {
  await assertAuthed()
  const lc = langOrThrow(lang)
  const cid = keyOrThrow('id', id, LIMIT.id)
  const db = getDb()
  await db
    .update(vocab)
    .set({ toReview: sql`not ${vocab.toReview}` })
    .where(and(eq(vocab.lang, lc), eq(vocab.id, cid)))
  revalidatePath('/')
}

// ---- โหลดคลังเฉพาะภาษา (read) ----
// ใช้ตอนผู้ใช้สลับภาษา — คืน LangData เดียว ไม่ใช่ Record (กัน payload บวม)
// validation เหมือน write: lang ต้องผ่าน assertKey
// ใช้แบบ strict (ไม่กลืน error) — ให้ client แยก "คลังว่าง" ออกจาก "โหลดไม่สำเร็จ" แล้วโชว์ปุ่มลองใหม่
export async function loadLangCorpus(lang: string): Promise<LangData> {
  await assertAuthed()
  const lc = langOrThrow(lang)
  return getLangCorpusStrict(lc)
}

// ---- guard ซ้ำให้หน้า article (read) ----
// หน้า article ไม่ได้ถือคลังทั้งก้อนเหมือนหน้าหลัก (useGuardedSaves) → ถามคำถามเดียว "คำนี้มีในคลังแล้วหรือยัง"
// ดึงเฉพาะคอลัมน์ id+word แล้วเทียบ normalized ฝั่ง JS (searchNorm ทำใน SQL ไม่ได้) — ไม่ใช่ action เขียน จึงไม่ revalidate
export async function vocabWordExists(lang: string, word: string): Promise<boolean> {
  await assertAuthed()
  const lc = langOrThrow(lang)
  const w = cleanStr(word, LIMIT.word).trim()
  if (!w) return false
  const rows = await getDb().select({ id: vocab.id, word: vocab.word }).from(vocab).where(eq(vocab.lang, lc))
  return hasNormalizedWord(w, rows)
}

// ---- ส่งออก/นำเข้าคลังทั้งหมด (Export/Import JSON) ----
// exportAllCorpus: อ่านคลังทุกภาษา → ใช้ตอนดาวน์โหลดสำรองข้อมูล
export async function exportAllCorpus(): Promise<Record<string, LangData>> {
  await assertAuthed()
  // ใช้แบบ strict — DB ล่มตอนกดส่งออก ต้องโยน error ให้ toast "ส่งออกไม่สำเร็จ"
  // (แทนที่จะกลืนแล้วดาวน์โหลดไฟล์เปล่าทั้งที่คิดว่าสำเร็จ)
  return getAllCorpusStrict()
}

const IMPORT_MAX_ITEMS = 5000 // กัน payload ขนาดเกินจริต

// แถวต่อ statement เดียว — ตารางมี 11 คอลัมน์ × 200 ≈ 2,200 bind params ต่ำกว่าขอบ 65,535 ของ Postgres มาก
const IMPORT_CHUNK = 200

// importCorpus: นำเข้าแบบ merge — upsert รายการที่ตรง (lang+id) + เพิ่มของใหม่ (ไม่ลบของเดิม)
// ใช้ INSERT ... ON CONFLICT DO UPDATE เป็นชุดใหญ่ (แทน SELECT+INSERT/UPDATE ทีละแถว = 2 queries/แถว)
// chunk ไหนล้ม → เล่นทีละแถวเฉพาะ chunk นั้นเพื่อแยกแถวเสียออก แล้วนับเฉพาะที่สำเร็จ
// คืน skipped = แถวที่ validate ไม่ผ่าน + แถวที่ DB ปฏิเสธ (แยกออกจาก duplicate ที่ถูก merge)
export async function importCorpus(input: unknown): Promise<{ langs: number; sentences: number; vocab: number; skipped: number }> {
  await assertAuthed()
  if (!input || typeof input !== 'object') throw new Error('รูปแบบไฟล์ไม่ถูกต้อง')
  const data = input as Record<string, unknown>
  const sItems: { lang: string; s: Sentence }[] = []
  const vItems: { lang: string; v: Vocab }[] = []

  let overflow = false
  for (const [lang, langData] of Object.entries(data)) {
    const lc = cleanStr(lang, LIMIT.lang)
    try {
      assertKey('lang', lc)
    } catch {
      continue // ข้าม key ที่ไม่ใช่รหัสภาษาที่ถูกต้อง
    }
    if (!LANG_CODES.has(lc)) continue // ข้ามภาษาที่แอปไม่รู้จัก — ไม่ให้ไฟล์ทั้งก้อนพังเพราะ lang เดียว
    const ld = (langData ?? {}) as { sentences?: unknown[]; vocab?: unknown[] }
    // นับระหว่างเดิน — เลิกสะสมทันทีพอถึงเพดาน (กัน payload ยักษ์สะสม array ก่อนค่อยเช็ค)
    if (Array.isArray(ld.sentences)) for (const s of ld.sentences) {
      if (sItems.length + vItems.length >= IMPORT_MAX_ITEMS) { overflow = true; break }
      sItems.push({ lang: lc, s: s as Sentence })
    }
    if (!overflow && Array.isArray(ld.vocab)) for (const v of ld.vocab) {
      if (sItems.length + vItems.length >= IMPORT_MAX_ITEMS) { overflow = true; break }
      vItems.push({ lang: lc, v: v as Vocab })
    }
    if (overflow) break
  }

  if (overflow || sItems.length + vItems.length > IMPORT_MAX_ITEMS) {
    throw new Error(`จำนวนรายการเกิน ${IMPORT_MAX_ITEMS} — แบ่งไฟล์ให้เล็กลง`)
  }

  // sanitize ก่อนครั้งเดียวต่อแถว — แถวที่ validate ไม่ผ่าน (เช่น id พัง) ตัดทิ้งเลย
  // dedupe ตาม key (lang,id) เอาตัวท้ายสุด (last-write-wins เหมือน upsert) —
  // เพราะ Postgres ห้าม "ON CONFLICT DO UPDATE cannot affect row a second time" ใน statement เดียว
  const sClean: { lang: string; s: Sentence }[] = []
  const sDedup = new Map<string, { lang: string; s: Sentence }>()
  let skipped = 0
  for (const it of sItems) {
    try {
      const clean = sanitizeSentence(it.s)
      sDedup.set(`${it.lang}|${clean.id}`, { lang: it.lang, s: clean })
    } catch {
      skipped++ // แถวเสีย → ข้าม (นับไว้รายงาน ไม่ใช่หายเงียบๆ)
    }
  }
  sClean.push(...sDedup.values())
  const vClean: { lang: string; v: Vocab }[] = []
  const vDedup = new Map<string, { lang: string; v: Vocab }>()
  for (const it of vItems) {
    try {
      const clean = sanitizeVocab(it.v)
      vDedup.set(`${it.lang}|${clean.id}`, { lang: it.lang, v: clean })
    } catch {
      skipped++
    }
  }
  vClean.push(...vDedup.values())

  // นับภาษาจากของที่ผ่าน sanitize จริงเท่านั้น (ไม่ใช่ key ที่ parse ได้ — ภาษาที่ item ตายหมดไม่นับ)
  const langsSet = new Set<string>()
  sClean.forEach((x) => langsSet.add(x.lang))
  vClean.forEach((x) => langsSet.add(x.lang))

  // แทรกทีละ chunk ด้วย ON CONFLICT (lang,id) DO UPDATE — เจอของเดิมแก้เฉพาะเนื้อหา ไม่แตะ favorite/toReview/createdAt
  // chunk ล้ม → ลองซ้ำทั้ง chunk หนึ่งครั้งก่อน (เน็ตสะดุดชั่วครู่พบบ่อยกว่าแถวเสียจริง — ไม่งั้นโดนนับเป็น
  // skipped ทั้งที่ข้อมูลดี; ซ้ำปลอดภัยเพราะ statement ล้ม = rollback ทั้ง chunk และ ON CONFLICT ทำให้ insert ซ้ำ idempotent)
  // แล้วค่อย bisect: แบ่งครึ่งลงไปจนเหลือแถวเดียว (ล้มสองรอบ = ข้อมูลแถวนั้นเสีย ตัดทิ้ง)
  // เร็วกว่า per-item มากบน Neon HTTP: 1 แถวเสียใน chunk 200 ≈ 16 bulk statements แทน 200×2 round trips
  const db = getDb()
  const bisectInsert = async <T,>(items: T[], bulk: (rows: T[]) => Promise<void>): Promise<number> => {
    if (items.length === 0) return 0
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await bulk(items)
        return items.length
      } catch {
        /* ครั้งแรก = ลองซ้ำอีก / ครั้งที่สอง = ไป bisect หรือตัดทิ้งข้างล่าง */
      }
    }
    if (items.length === 1) return 0 // แถวเดียวล้มสองรอบ → ข้อมูลแถวนี้เสีย ตัดทิ้ง
    const mid = Math.floor(items.length / 2)
    return (await bisectInsert(items.slice(0, mid), bulk)) + (await bisectInsert(items.slice(mid), bulk))
  }

  const sBulk = async (slice: { lang: string; s: Sentence }[]) => {
    await db.insert(sentences).values(slice.map((x) => sentenceToRow(x.lang, x.s))).onConflictDoUpdate({
      target: [sentences.lang, sentences.id],
      set: {
        sentence: sql`excluded.sentence`,
        reading: sql`excluded.reading`,
        thai: sql`excluded.thai`,
        note: sql`excluded.note`,
        category: sql`excluded.category`,
        tags: sql`excluded.tags`,
        // ไม่ set favorite/toReview/createdAt — preserve ของเดิม (ตามพฤติกรรม _upsertSentence เดิม)
      },
    })
  }
  const vBulk = async (slice: { lang: string; v: Vocab }[]) => {
    await db.insert(vocab).values(slice.map((x) => vocabToRow(x.lang, x.v))).onConflictDoUpdate({
      target: [vocab.lang, vocab.id],
      set: {
        word: sql`excluded.word`,
        reading: sql`excluded.reading`,
        pos: sql`excluded.pos`,
        thai: sql`excluded.thai`,
        example: sql`excluded.example`,
        tags: sql`excluded.tags`,
      },
    })
  }

  let sOk = 0
  for (let i = 0; i < sClean.length; i += IMPORT_CHUNK) {
    sOk += await bisectInsert(sClean.slice(i, i + IMPORT_CHUNK), sBulk)
  }
  let vOk = 0
  for (let i = 0; i < vClean.length; i += IMPORT_CHUNK) {
    vOk += await bisectInsert(vClean.slice(i, i + IMPORT_CHUNK), vBulk)
  }
  skipped += (sClean.length - sOk) + (vClean.length - vOk) // แถวที่ผ่าน sanitize แต่ DB ปฏิเสธ

  revalidatePath('/')
  return { langs: langsSet.size, sentences: sOk, vocab: vOk, skipped }
}
