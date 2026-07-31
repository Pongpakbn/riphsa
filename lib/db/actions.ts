// Server Actions — ทุกการเขียน (เพิ่ม/แก้/ลบ/โปรด/import) ผ่านทางนี้
// 'use server' → ทุก export เป็น async function ที่รันฝั่ง server เท่านั้น (client เรียกผ่าน RPC)
// หลังเขียนเสร็จ revalidatePath('/') ให้ Next render หน้าใหม่ด้วยข้อมูลล่าสุด
//
// single-user / no-auth: ไม่มีการตรวจสิทธิ์ — ใครเปิดเว็บก็แก้ได้ (อย่า deploy สาธารณะโดยไม่มี auth)
// ถึงกระนั้น ทุก input จาก client ถือว่า "ไม่น่าเชื่อถือ" → ผ่าน sanitize/validate ก่อนเขียน DB เสมอ
// (ตาม data-security.md: Server Action เป็นจุดเข้าที่ใคร POST มาได้ ต้องตรวจทุกตัว)

'use server'
import { revalidatePath } from 'next/cache'
import { and, eq, sql } from 'drizzle-orm'
import { getDb } from './index'
import { sentences, vocab, reviews } from './schema'
import type { LangData, Sentence, Vocab } from '@/lib/types'
import { uid } from '@/lib/data'
import { schedule, toSrsSnapshot, snapshotToFields, type Grade } from '@/lib/srs'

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
  transcript: 1000, // ข้อความที่พูด/พิมพ์ ใน review log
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

// coerce เป็น number + clamp ช่วง (กันค่าผิด type / ยาวเกินจริง)
function cleanNum(v: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof v === 'number' ? v : Number(v)
  if (!Number.isFinite(n)) return fallback
  return Math.max(min, Math.min(max, n))
}

// sanitize state SRS — รับเฉพาะ 1/2/3, อย่างอื่น → null (new)
function cleanSrsState(v: unknown): number | null {
  return v === 1 || v === 2 || v === 3 ? v : null
}

// sanitize field SRS ทั้งชุด (ใช้ร่วม sentence/vocab)
// undefined สำหรับ number → คงไว้ (→ null ใน DB = new), มีค่า → clamp
type SrsInput = Pick<Sentence, 'srsDue' | 'srsInterval' | 'srsEase' | 'srsReps' | 'srsLapses' | 'srsState'>
function sanitizeSrs(c: SrsInput) {
  return {
    srsDue: typeof c.srsDue === 'string' ? c.srsDue.slice(0, 50) : undefined,
    srsInterval: c.srsInterval === undefined ? undefined : cleanNum(c.srsInterval, 0, 3650),
    srsEase: c.srsEase === undefined ? undefined : cleanNum(c.srsEase, 0, 5),
    srsReps: c.srsReps === undefined ? undefined : Math.floor(cleanNum(c.srsReps, 0, 1_000_000)),
    srsLapses: c.srsLapses === undefined ? undefined : Math.floor(cleanNum(c.srsLapses, 0, 1_000_000)),
    srsState: cleanSrsState(c.srsState),
  }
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
    createdAt: s.createdAt,
    ...sanitizeSrs(s),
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
    createdAt: v.createdAt,
    ...sanitizeSrs(v),
  }
}

// ---- helper: type แอป → row DB (createdAt string → Date) ----
// หมายเหตุ: upsert ใช้ UPDATE .set() ที่จงใจไม่รวม favorite/createdAt/SRS — เพื่อ preserve ค่าเดิมตอนแก้เนื้อหา
// (SRS ถูกเขียนผ่าน recordReview เท่านั้น; replaceCorpus ใช้ toRow ตรงนี้จึง round-trip ได้)
function srsToRow(c: SrsInput) {
  return {
    srsDue: c.srsDue ? safeToDate(c.srsDue) : null,
    srsInterval: c.srsInterval ?? null,
    srsEase: c.srsEase ?? null,
    srsReps: c.srsReps ?? null,
    srsLapses: c.srsLapses ?? null,
    srsState: c.srsState ?? null,
  }
}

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
    createdAt: safeToDate(s.createdAt),
    ...srsToRow(s),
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
    createdAt: safeToDate(v.createdAt),
    ...srsToRow(v),
  }
}

// ---- sentence CRUD ----
// upsert: มี id อยู่ → update, ไม่มี → insert (เช็คด้วย composite key lang+id)
export async function upsertSentence(lang: string, s: Sentence) {
  assertKey('lang', cleanStr(lang, LIMIT.lang))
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
export async function upsertVocab(lang: string, v: Vocab) {
  assertKey('lang', cleanStr(lang, LIMIT.lang))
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

// ---- import: แทนที่คลังทั้งหมด (TRUNCATE + insert) ----
export async function replaceCorpus(data: Record<string, LangData>) {
  const db = getDb()
  // validate + sanitize ทุกอย่างก่อน TRUNCATE — กันกรณีข้อมูลผิดแล้วคลังว่างกลางคัน
  const sRows: ReturnType<typeof sentenceToRow>[] = []
  const vRows: ReturnType<typeof vocabToRow>[] = []
  for (const [lang, langData] of Object.entries(data)) {
    assertKey('lang', cleanStr(lang, LIMIT.lang))
    for (const s of langData.sentences ?? []) sRows.push(sentenceToRow(lang, sanitizeSentence(s)))
    for (const v of langData.vocab ?? []) vRows.push(vocabToRow(lang, sanitizeVocab(v)))
  }

  await db.execute(sql`TRUNCATE sentences, vocab`)
  if (sRows.length) await db.insert(sentences).values(sRows)
  if (vRows.length) await db.insert(vocab).values(vRows)
  revalidatePath('/')
}

// ---- ทบทวน: ปรับ schedule SRS + เขียน review log ----
// recordReview เป็นจุดเขียน SRS หลัก (upsert ปกติไม่แตะ SRS เพื่อ preserve ตอนแก้เนื้อหา)
// flow: SELECT snapshot เดิม → schedule(grade) ฝั่ง server (authoritative) → UPDATE row → INSERT review log
const REVIEW_MODES = ['recall', 'speak', 'dictation'] as const
const REVIEW_GRADES = ['again', 'hard', 'good', 'easy'] as const

export async function recordReview(p: {
  lang: string
  kind: 'sentence' | 'vocab'
  id: string
  mode: 'recall' | 'speak' | 'dictation'
  grade?: Grade
  score?: number
  transcript?: string
}) {
  assertKey('lang', cleanStr(p.lang, LIMIT.lang))
  assertKey('id', cleanStr(p.id, LIMIT.id))
  const mode = (REVIEW_MODES as readonly string[]).includes(p.mode) ? p.mode : 'recall'
  const grade = p.grade && (REVIEW_GRADES as readonly string[]).includes(p.grade) ? p.grade : undefined
  const db = getDb()
  const table = p.kind === 'vocab' ? vocab : sentences

  // มี grade → ปรับ SRS (recall เสมอ; speak/dictation อาจส่ง grade จาก auto-grade ของคะแนน)
  if (grade) {
    const [row] = await db
      .select({
        srsDue: table.srsDue,
        srsInterval: table.srsInterval,
        srsEase: table.srsEase,
        srsReps: table.srsReps,
        srsLapses: table.srsLapses,
        srsState: table.srsState,
      })
      .from(table)
      .where(and(eq(table.lang, p.lang), eq(table.id, p.id)))
      .limit(1)
    if (row) {
      const prev = toSrsSnapshot({
        srsDue: row.srsDue ? row.srsDue.toISOString() : undefined,
        srsInterval: row.srsInterval ?? undefined,
        srsEase: row.srsEase ?? undefined,
        srsReps: row.srsReps ?? undefined,
        srsLapses: row.srsLapses ?? undefined,
        srsState: row.srsState ?? undefined,
      })
      const f = snapshotToFields(schedule(prev, grade))
      await db
        .update(table)
        .set({
          srsDue: f.srsDue ? safeToDate(f.srsDue) : null,
          srsInterval: f.srsInterval ?? null,
          srsEase: f.srsEase ?? null,
          srsReps: f.srsReps ?? null,
          srsLapses: f.srsLapses ?? null,
          srsState: f.srsState ?? null,
        })
        .where(and(eq(table.lang, p.lang), eq(table.id, p.id)))
    }
  }

  // บันทึก review log (เสมอ — แม้ไม่มี grade เช่นพยายามพูด/Dictation ที่ยังไม่ให้คะแนน)
  await db.insert(reviews).values({
    id: uid(),
    kind: p.kind,
    lang: p.lang,
    cardId: p.id,
    mode,
    grade: grade ?? null,
    score: typeof p.score === 'number' && Number.isFinite(p.score) ? Math.max(0, Math.min(100, Math.round(p.score))) : null,
    transcript: p.transcript ? cleanStr(p.transcript, LIMIT.transcript) : null,
  })

  revalidatePath('/')
}
