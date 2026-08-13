// Server Actions — ทุกการเขียน (เพิ่ม/แก้/ลบ/โปรด) ผ่านทางนี้
// 'use server' → ทุก export เป็น async function ที่รันฝั่ง server เท่านั้น (client เรียกผ่าน RPC)
// หลังเขียนเสร็จ revalidatePath('/') ให้ Next render หน้าใหม่ด้วยข้อมูลล่าสุด
//
// single-user / no-auth: ไม่มีการตรวจสิทธิ์ — ใครเปิดเว็บก็แก้ได้ (อย่า deploy สาธารณะโดยไม่มี auth)
// ถึงกระนั้น ทุก input จาก client ถือว่า "ไม่น่าเชื่อถือ" → ผ่าน sanitize/validate ก่อนเขียน DB เสมอ
// (ตาม data-security.md: Server Action เป็นจุดเข้าที่ใคร POST มาได้ ต้องตรวจทุกตัว)

'use server'
import { revalidatePath } from 'next/cache'
import { and, eq } from 'drizzle-orm'
import { getDb } from './index'
import { sentences, vocab } from './schema'
import { getLangCorpus, getAllCorpus } from './queries'
import type { LangData, Sentence, Vocab } from '@/lib/types'

// ---- validation helpers ----
// ขนาดสูงสุดของแต่ละ field — กัน payload ผิดปกติ / บวม DB
const LIMIT = {
  lang: 16,
  id: 100,
  sentence: 2000,
  word: 200,
  reading: 600,
  pos: 50,
  thai: 2000,
  example: 2000,
  note: 4000,
  category: 40,
  tag: 60,
  maxTags: 50, // จำนวนแท็กสูงสุดต่อรายการ
}

// coerce เป็น string + clamp ความยาว (กันค่าผิด type / ยาวเกินจริง)
function cleanStr(v: unknown, max: number): string {
  return String(v ?? '').slice(0, max)
}

// ตรวจ key (lang/id) — ต้องไม่ว่าง และเป็น alnum/dash/underscore เท่านั้น (กันอักขระพิเศษ/path traversal)
function assertKey(field: string, v: string): void {
  if (!v) throw new Error(`ค่า "${field}" ว่าง`)
  if (!/^[\w-]+$/.test(v)) throw new Error(`ค่า "${field}" มีรูปแบบไม่ถูกต้อง`)
}

// tags: เอาเฉพาะ string ที่ trim แล้วไม่ว่าง, จำกัดจำนวน
function cleanTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return []
  return tags
    .map((t) => cleanStr(t, LIMIT.tag).trim())
    .filter(Boolean)
    .slice(0, LIMIT.maxTags)
}

// แปลง ISO string → Date อย่างปลอดภัย (ค่าผิด/ว่าง → เวลาปัจจุบัน)
function safeToDate(iso: string | undefined): Date {
  if (!iso) return new Date()
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? new Date() : d
}

// sanitize Sentence ทั้ง object ก่อนเขียน (id เป็น key ต้องผ่าน assertKey; field อื่น clamp)
// หมายเหตุ: id ยังมาจาก client โดย design (ต้องการสำหรับ optimistic upsert) — เป็นข้อแลกเปลี่ยนของ single-user app
function sanitizeSentence(s: Sentence): Sentence {
  assertKey('id', cleanStr(s.id, LIMIT.id))
  return {
    id: cleanStr(s.id, LIMIT.id),
    sentence: cleanStr(s.sentence, LIMIT.sentence).trim(),
    reading: cleanStr(s.reading, LIMIT.reading).trim(),
    thai: cleanStr(s.thai, LIMIT.thai).trim(),
    note: cleanStr(s.note, LIMIT.note).trim(),
    category: cleanStr(s.category, LIMIT.category).trim() || 'daily',
    tags: cleanTags(s.tags),
    favorite: Boolean(s.favorite),
    toReview: Boolean(s.toReview),
    createdAt: s.createdAt,
  }
}

function sanitizeVocab(v: Vocab): Vocab {
  assertKey('id', cleanStr(v.id, LIMIT.id))
  return {
    id: cleanStr(v.id, LIMIT.id),
    word: cleanStr(v.word, LIMIT.word).trim(),
    reading: cleanStr(v.reading, LIMIT.reading).trim(),
    pos: cleanStr(v.pos, LIMIT.pos).trim(),
    thai: cleanStr(v.thai, LIMIT.thai).trim(),
    example: cleanStr(v.example, LIMIT.example).trim(),
    tags: cleanTags(v.tags),
    favorite: Boolean(v.favorite),
    toReview: Boolean(v.toReview),
    createdAt: v.createdAt,
  }
}

// ---- helper: type แอป → row DB (createdAt string → Date) ----
// หมายเหตุ: upsert ใช้ UPDATE .set() ที่จงใจไม่รวม favorite/createdAt — เพื่อ preserve ค่าเดิมตอนแก้เนื้อหา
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
async function _upsertSentence(lang: string, s: Sentence) {
  const clean = sanitizeSentence(s)
  const db = getDb()
  const [existing] = await db
    .select({ id: sentences.id })
    .from(sentences)
    .where(and(eq(sentences.lang, lang), eq(sentences.id, clean.id)))
    .limit(1)

  if (existing) {
    await db
      .update(sentences)
      .set({ sentence: clean.sentence, reading: clean.reading || null, thai: clean.thai, note: clean.note ?? '', category: clean.category, tags: clean.tags ?? [] })
      .where(and(eq(sentences.lang, lang), eq(sentences.id, clean.id)))
  } else {
    await db.insert(sentences).values(sentenceToRow(lang, clean))
  }
}

// upsert: มี id อยู่ → update, ไม่มี → insert (เช็คด้วย composite key lang+id)
export async function upsertSentence(lang: string, s: Sentence) {
  assertKey('lang', cleanStr(lang, LIMIT.lang))
  await _upsertSentence(lang, s)
  revalidatePath('/')
}

export async function deleteSentence(lang: string, id: string) {
  assertKey('lang', cleanStr(lang, LIMIT.lang))
  assertKey('id', cleanStr(id, LIMIT.id))
  const db = getDb()
  await db.delete(sentences).where(and(eq(sentences.lang, lang), eq(sentences.id, id)))
  revalidatePath('/')
}

// ---- vocab CRUD ----
async function _upsertVocab(lang: string, v: Vocab) {
  const clean = sanitizeVocab(v)
  const db = getDb()
  const [existing] = await db
    .select({ id: vocab.id })
    .from(vocab)
    .where(and(eq(vocab.lang, lang), eq(vocab.id, clean.id)))
    .limit(1)

  if (existing) {
    await db
      .update(vocab)
      .set({ word: clean.word, reading: clean.reading || null, pos: clean.pos, thai: clean.thai, example: clean.example, tags: clean.tags ?? [] })
      .where(and(eq(vocab.lang, lang), eq(vocab.id, clean.id)))
  } else {
    await db.insert(vocab).values(vocabToRow(lang, clean))
  }
}

export async function upsertVocab(lang: string, v: Vocab) {
  assertKey('lang', cleanStr(lang, LIMIT.lang))
  await _upsertVocab(lang, v)
  revalidatePath('/')
}

export async function deleteVocab(lang: string, id: string) {
  assertKey('lang', cleanStr(lang, LIMIT.lang))
  assertKey('id', cleanStr(id, LIMIT.id))
  const db = getDb()
  await db.delete(vocab).where(and(eq(vocab.lang, lang), eq(vocab.id, id)))
  revalidatePath('/')
}

// ---- favorite toggle ----
export async function toggleSentenceFavorite(lang: string, id: string) {
  assertKey('lang', cleanStr(lang, LIMIT.lang))
  assertKey('id', cleanStr(id, LIMIT.id))
  const db = getDb()
  const [row] = await db
    .select({ favorite: sentences.favorite })
    .from(sentences)
    .where(and(eq(sentences.lang, lang), eq(sentences.id, id)))
    .limit(1)
  if (!row) return
  await db.update(sentences).set({ favorite: !row.favorite }).where(and(eq(sentences.lang, lang), eq(sentences.id, id)))
  revalidatePath('/')
}

export async function toggleVocabFavorite(lang: string, id: string) {
  assertKey('lang', cleanStr(lang, LIMIT.lang))
  assertKey('id', cleanStr(id, LIMIT.id))
  const db = getDb()
  const [row] = await db
    .select({ favorite: vocab.favorite })
    .from(vocab)
    .where(and(eq(vocab.lang, lang), eq(vocab.id, id)))
    .limit(1)
  if (!row) return
  await db.update(vocab).set({ favorite: !row.favorite }).where(and(eq(vocab.lang, lang), eq(vocab.id, id)))
  revalidatePath('/')
}

// ---- to-review toggle ----
export async function toggleSentenceToReview(lang: string, id: string) {
  assertKey('lang', cleanStr(lang, LIMIT.lang))
  assertKey('id', cleanStr(id, LIMIT.id))
  const db = getDb()
  const [row] = await db
    .select({ toReview: sentences.toReview })
    .from(sentences)
    .where(and(eq(sentences.lang, lang), eq(sentences.id, id)))
    .limit(1)
  if (!row) return
  await db.update(sentences).set({ toReview: !row.toReview }).where(and(eq(sentences.lang, lang), eq(sentences.id, id)))
  revalidatePath('/')
}

export async function toggleVocabToReview(lang: string, id: string) {
  assertKey('lang', cleanStr(lang, LIMIT.lang))
  assertKey('id', cleanStr(id, LIMIT.id))
  const db = getDb()
  const [row] = await db
    .select({ toReview: vocab.toReview })
    .from(vocab)
    .where(and(eq(vocab.lang, lang), eq(vocab.id, id)))
    .limit(1)
  if (!row) return
  await db.update(vocab).set({ toReview: !row.toReview }).where(and(eq(vocab.lang, lang), eq(vocab.id, id)))
  revalidatePath('/')
}

// ---- โหลดคลังเฉพาะภาษา (read) ----
// ใช้ตอนผู้ใช้สลับภาษา — คืน LangData เดียว ไม่ใช่ Record (กัน payload บวม)
// validation เหมือน write: lang ต้องผ่าน assertKey
export async function loadLangCorpus(lang: string): Promise<LangData> {
  assertKey('lang', cleanStr(lang, LIMIT.lang))
  return getLangCorpus(lang)
}

// ---- ส่งออก/นำเข้าคลังทั้งหมด (Export/Import JSON) ----
// exportAllCorpus: อ่านคลังทุกภาษา → ใช้ตอนดาวน์โหลดสำรองข้อมูล
export async function exportAllCorpus(): Promise<Record<string, LangData>> {
  return getAllCorpus()
}

const IMPORT_MAX_ITEMS = 5000 // กัน payload ขนาดเกินจริต

// importCorpus: นำเข้าแบบ merge — upsert รายการที่ตรง (lang+id) + เพิ่มของใหม่ (ไม่ลบของเดิม)
// เขียนหลายรายการ → จำกัด concurrency และ revalidatePath ครั้งเดียวตอนท้าย
export async function importCorpus(input: unknown): Promise<{ langs: number; sentences: number; vocab: number }> {
  if (!input || typeof input !== 'object') throw new Error('รูปแบบไฟล์ไม่ถูกต้อง')
  const data = input as Record<string, unknown>
  const sItems: { lang: string; s: Sentence }[] = []
  const vItems: { lang: string; v: Vocab }[] = []
  let langs = 0

  for (const [lang, langData] of Object.entries(data)) {
    const lc = cleanStr(lang, LIMIT.lang)
    try {
      assertKey('lang', lc)
    } catch {
      continue // ข้าม key ที่ไม่ใช่รหัสภาษาที่ถูกต้อง
    }
    langs++
    const ld = (langData ?? {}) as { sentences?: unknown[]; vocab?: unknown[] }
    if (Array.isArray(ld.sentences)) for (const s of ld.sentences) sItems.push({ lang: lc, s: s as Sentence })
    if (Array.isArray(ld.vocab)) for (const v of ld.vocab) vItems.push({ lang: lc, v: v as Vocab })
  }

  if (sItems.length + vItems.length > IMPORT_MAX_ITEMS) {
    throw new Error(`จำนวนรายการเกิน ${IMPORT_MAX_ITEMS} — แบ่งไฟล์ให้เล็กลง`)
  }

  // วิ่งทีละ chunk (concurrency จำกัด) กันยิง Neon พร้อมกันเยอะเกิน — นับเฉพาะที่สำเร็จ
  const CONCURRENCY = 12
  const runChunked = async <T,>(items: T[], fn: (x: T) => Promise<void>): Promise<number> => {
    let ok = 0
    for (let i = 0; i < items.length; i += CONCURRENCY) {
      const settled = await Promise.allSettled(items.slice(i, i + CONCURRENCY).map((x) => fn(x)))
      ok += settled.filter((r) => r.status === 'fulfilled').length
    }
    return ok
  }

  const sOk = await runChunked(sItems, (x) => _upsertSentence(x.lang, x.s))
  const vOk = await runChunked(vItems, (x) => _upsertVocab(x.lang, x.v))

  revalidatePath('/')
  return { langs, sentences: sOk, vocab: vOk }
}
