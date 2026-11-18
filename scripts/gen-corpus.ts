// ผลิตคลังเนื้อหา (ประโยค + คำศัพท์) รายภาษาด้วย Gemini — เติม scripts/data/<lang>.json ถึงเป้า
// รัน: npm run gen:corpus -- ja                          (เติม ja ถึง 500 ประโยค + 500 คำศัพท์)
//      npm run gen:corpus -- ja --max-batches 1 --dry-run (ทดลอง batch เดียว ไม่แตะไฟล์)
//      npm run gen:corpus -- --assign-levels [lang]       (ใส่ field level ให้ทุกรายการในไฟล์ seed ไม่เรียก Gemini)
//      npm run gen:corpus -- --map-tags [lang] [--dry-run] (ยุบ tag อิสระเข้า controlled set — รายงาน diff เต็ม)
//      npm run gen:corpus -- --fix-ipa [de] [--max-batches N] [--dry-run]        (เติม IPA คำศัพท์ที่ยังว่าง)
//      npm run gen:corpus -- --fix-romanization [ko] [--max-batches N] [--dry-run] (ตรวจ/แก้ romanization ที่มีแล้ว)
//      npm run gen:corpus -- --fill-example-thai [lang] [--max-batches N] [--dry-run] (เติมคำแปลไทย example — ว่าง = ทุกภาษา)
//
// หลักการ: Gemini เป็นแค่ "ผู้ผลิต draft" — ทุก batch ผ่านกรองเครื่องก่อนเขียนไฟล์:
//   1. sanitize ด้วย sanitizer จริงของแอป (lib/db/validate.ts — ตัวเดียวกับที่ import ใช้)
//   2. กันซ้ำด้วย searchNorm (isDuplicate* จาก lib/data.ts — ตัวเดียวกับที่ UI ใช้)
//   3. id ต่อจากของเดิมเสมอ (กฎ id-stability: ห้ามใช้ id เดิมกับเนื้อหาใหม่)
//   4. คำอ่าน ja/zh/ko รับจาก Gemini เพราะโมดูล lib/reading/* ยังแปลง kanji/คำประสมไม่ได้ครบ
//      — จุดอ่อนคุณภาพจุดนี้เก็บด้วยการอ่านตรวจของคน (editorial pass) ไม่ใช่เชื่อเครื่อง
//   5. level (ระดับความยาก 1-3) คำนวณด้วย heuristic ความยาวข้อความ (lib/level.ts) — ไม่ถามโมเดล
// เขียนกลับไฟล์ทีละ batch → crash กลางทางรันซ้อได้ (นับต่อจากที่มีอยู่จริงในไฟล์)

import { readFile, writeFile } from 'node:fs/promises'
import { realpathSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'
import { callGemini } from '../lib/gemini-client'
import { isDuplicateSentence, isDuplicateVocab } from '../lib/data'
import { sanitizeSentence, sanitizeVocab } from '../lib/db/validate'
import { guessLevel } from '../lib/level'
import { CONTROLLED_TAGS, PRESERVED_TAGS, TAG_MAP, mapTags } from './tag-map'
import type { TFunction } from '../lib/i18n'
import type { LangData, Sentence, Vocab } from '../lib/types'

const here = dirname(fileURLToPath(import.meta.url))
const DATA_DIR = join(here, 'data')

// stub t — สคริปต์ไม่มี UI เอา error message ดิบไป log พอ (callGemini ใช้ t แค่แปลงข้อความ error)
// ใส่ vars ด้วยเพราะ errors.httpStatus พก {status} มาด้วย — รู้ status จริงตอน debug
const t = ((key: string, vars?: Record<string, string | number>) =>
  vars ? `${key} ${JSON.stringify(vars)}` : key) as unknown as TFunction

// ---- ค่าตั้ง batch ----

const BATCH = 25                 // รายการต่อ 1 call — อย่าขยับเป็น 50: ทดสอบแล้ว schema 5 fields × minItems 50
                                // โดน 400 INVALID_ARGUMENT (ลิมิตขนาด grammar ของ structured output รุ่นนี้)
                                // ตัว schema เดียวกันเป๊ะที่ 25 items ผ่าน — 25×5 fields คือจุดหวานสุดที่เช็คแล้ว
const CALL_GAP_MS = 7_000        // เว้นจังหวะ call (เคารพ rate limit free tier ~10 RPM)
const MAX_OUTPUT_TOKENS = 16_384 // 25 รายการ (มีคำแปลไทย) ≈ 2-4k tokens — เผื่อไว้กันโดนตัดกลาง JSON

// หมวด 10 หมวด — taxonomy เดียวกับ en เพื่อให้ชั้น/ฟิลเตอร์ของแอปทำงานเหมือนกันทุกภาษา
const CATEGORIES = [
  { key: 'intro', level: 'A1', scenario: 'แนะนำตัว ทักทายครั้งแรก แลกเปลี่ยนชื่อ/ประเทศ/อาชีพเบื้องต้น' },
  { key: 'daily', level: 'A1', scenario: 'ชีวิตประจำวัน ตื่นนอน มื้ออาหาร งานบ้าน คุยสั้นๆ กับคนรอบตัว' },
  { key: 'restaurant', level: 'A1-A2', scenario: 'สั่งอาหาร จองโต๊ะ ถามเมนูแนะนำ ขอบิล จ่ายเงิน' },
  { key: 'shopping', level: 'A1-A2', scenario: 'ซื้อของ ถามราคา ลองของ ขอเปลี่ยน/คืนสินค้า สีและไซซ์' },
  { key: 'travel', level: 'A2', scenario: 'เที่ยว ถามทาง ซื้อตั๋ว รถไฟ/รถบัส/แท็กซี่ สนามบิน จุดชมวิว' },
  { key: 'hotel', level: 'A2', scenario: 'เช็คอิน/เช็คเอาต์ ขออำนวยความสะดวก แจ้งปัญหาห้องพัก' },
  { key: 'work', level: 'A2-B1', scenario: 'ที่ทำงาน ประชุม เดดไลน์ ลางาน คุยกับเพื่อนร่วมงาน/หัวหน้า' },
  { key: 'phone', level: 'A2-B1', scenario: 'โทรศัพท์ นัดหมาย สายหลุด ฝากข้อความ ติดต่อ call center' },
  { key: 'health', level: 'A2-B1', scenario: 'สุขภาพ อาการป่วย ร้านยา โรงพยาบาล นัดหมอ' },
  { key: 'weather', level: 'A1-A2', scenario: 'อากาศ ฤดูกาล พยากรณ์อากาศ คุยเรื่องฝน/ร้อน/หนาว' },
] as const

// ข้อมูลต่อภาษา: ชื่อไปใน prompt + วิธีเขียนคำอ่าน (none = ไม่ต้องมี เว้นว่าง)
type LangMeta = { name: string; reading: 'romaji' | 'pinyin' | 'romanization' | 'none' }
const LANG_META: Record<string, LangMeta> = {
  en: { name: 'English', reading: 'none' },
  ja: { name: 'Japanese (ภาษาญี่ปุ่น)', reading: 'romaji' },
  ko: { name: 'Korean (ภาษาเกาหลี)', reading: 'romanization' },
  zh: { name: 'Mandarin Chinese (ภาษาจีนกลาง)', reading: 'pinyin' },
  id: { name: 'Indonesian (ภาษาอินโดนีเซีย)', reading: 'none' },
  de: { name: 'German (ภาษาเยอรมัน)', reading: 'none' },
  fr: { name: 'French (ภาษาฝรั่งเศส)', reading: 'none' },
  es: { name: 'Spanish (ภาษาสเปน)', reading: 'none' },
  it: { name: 'Italian (ภาษาอิตาลี)', reading: 'none' },
  pt: { name: 'Portuguese (ภาษาโปรตุเกส)', reading: 'none' },
  ru: { name: 'Russian (ภาษารัสเซีย)', reading: 'none' },
}

const READING_RULE: Record<LangMeta['reading'], string> = {
  romaji: 'โรมาจิแบบ Hepburn พิมพ์ตรง (สระยาวเขียน ou/uu/ii เช่น とうきょう = toukyou) ของทั้งประโยค/คำ อ่าน kanji ตามเสียงจริง พร้อมเครื่องหมายวรรคตอน',
  pinyin: 'พินอินมาตรฐานพร้อมวรรณยุกต์ (เช่น nǐ hǎo) ของทั้งประโยค/คำ เว้นวรรคตามคำ',
  romanization: 'Romanization แบบ Revised Romanization of Korean (เช่น annyeonghaseyo) ของทั้งประโยค/คำ เว้นวรรคตามคำ',
  none: 'ไม่ต้องมีคำอ่าน — ใส่ reading เป็นสตริงว่าง "" เสมอ',
}

// ---- responseSchema (UPPERCASE type ตาม docs เดียวกับ lib/article.ts) ----

export const SENTENCE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    sentences: {
      type: 'ARRAY',
      minItems: BATCH,
      maxItems: BATCH,
      items: {
        type: 'OBJECT',
        properties: {
          sentence: { type: 'STRING', description: 'Target-language sentence, natural spoken style, short (1-2 clauses).' },
          reading: { type: 'STRING', description: 'Reading/transliteration per the system rules; empty string if not needed.' },
          thai: { type: 'STRING', description: 'คำแปลไทยตามกติกาใน system (ผม/ครับ เป็นหลัก)' },
          note: { type: 'STRING', description: 'คำอธิบายไวยากรณ์/การใช้/ความสุภาพ ภาษาไทย กระชับ' },
          tags: { type: 'ARRAY', items: { type: 'STRING', description: 'lowercase english keyword' } },
        },
        required: ['sentence', 'reading', 'thai', 'note', 'tags'],
      },
    },
  },
  required: ['sentences'],
} as const

const VOCAB_SCHEMA = {
  type: 'OBJECT',
  properties: {
    vocab: {
      type: 'ARRAY',
      minItems: BATCH,
      maxItems: BATCH,
      items: {
        type: 'OBJECT',
        properties: {
          word: { type: 'STRING', description: 'Word or phrase in the target language.' },
          reading: { type: 'STRING', description: 'Reading per system rules; empty string if not needed.' },
          pos: { type: 'STRING', description: 'One of: n., v., adj., adv., phr., exp.' },
          thai: { type: 'STRING', description: 'คำแปลไทยตรงกับคำนี้ตามบริบทหัวข้อ' },
          example: { type: 'STRING', description: 'Short target-language sentence using this word in this topic context.' },
          tags: { type: 'ARRAY', items: { type: 'STRING', description: 'lowercase english keyword' } },
        },
        required: ['word', 'reading', 'pos', 'thai', 'example', 'tags'],
      },
    },
  },
  required: ['vocab'],
} as const

// ---- prompt ----

function buildSystem(langName: string, readingRule: string): string {
  return [
    `คุณเป็นครูสอนภาษา${langName}ให้ผู้เรียนไทย กำลังเขียนคลังประโยค/คำศัพท์ระดับ CEFR A1-B1 ให้แอปเรียนภาษา`,
    ``,
    `กติกาคำแปลไทย (สำคัญที่สุด):`,
    `- ภาษาพูดธรรมชาติ สุภาพ ผู้พูดชายใช้ "ผม/ครับ" เป็นหลัก — ใช้ "ฉัน/ค่ะ" เฉพาะเมื่อผู้พูดเป็นหญิงชัดเจน`,
    `- แปลตามบริบทที่คนไทยพูดจริง ไม่ใช่แปลตามตัวจนฝืดหรือเขิน`,
    ``,
    `คำอ่าน (reading): ${readingRule}`,
    ``,
    `note (เฉพาะประโยค): อธิบายจุดไวยากรณ์/การใช้/ระดับความสุภาพ ภาษาไทย กระชับ 1-2 ประโยค`,
    `tags: คำอังกฤษพิมพ์เล็ก 2-3 คำ อธิบายบริบท (เช่น greeting, polite, food)`,
    `ห้ามสร้างรายการซ้ำกันเองในชุด และห้ามลอกจากตัวอย่าง — ตัวอย่างมีไว้ให้ดู "ระดับ/สไตล์" เท่านั้น`,
  ].join('\n')
}

function styleExamples(sentences: Sentence[], category: string): string {
  const pool = sentences.filter((s) => s.category === category)
  const pick = (pool.length >= 3 ? pool : sentences).slice(0, 3)
  if (pick.length === 0) return ''
  return [
    ``,
    `ตัวอย่างระดับ/สไตล์ (ห้ามลอกซ้ำ):`,
    ...pick.map((s) => `- ${s.sentence} → ${s.thai}`),
  ].join('\n')
}

// ---- กรองเครื่อง + ผูก id ----

type FilterStat = { kept: number; invalid: number; dup: number; noReading: number }

function nextIdNum(items: { id: string }[]): number {
  return items.reduce((mx, it) => {
    const n = Number(it.id)
    return Number.isFinite(n) ? Math.max(mx, n) : mx
  }, 0)
}

// ประโยค: coerce → sanitize → กันซ้ำ → ต้องมีคำอ่าน (ถ้าภาษานั้นต้องมี) → ผูก id/category ใหม่
function filterSentences(
  raw: unknown[],
  lang: string,
  category: string,
  existing: Sentence[],
  needReading: boolean,
  startId: { n: number },
  createdAt: string,
): { items: Sentence[]; stat: FilterStat } {
  const stat: FilterStat = { kept: 0, invalid: 0, dup: 0, noReading: 0 }
  const items: Sentence[] = []
  for (const r of raw) {
    const o = (r ?? {}) as Record<string, unknown>
    const draft: Sentence = {
      id: `gen-${startId.n}`, // id ชั่วคราวกันชนกับของเดิมตอน dedupe — ค่อยผูกจริงเมื่อผ่านทุกด่าน
      sentence: String(o.sentence ?? ''),
      reading: String(o.reading ?? '').replace(/[.。!?？!]+$/u, '').trim(),
      thai: String(o.thai ?? ''),
      note: String(o.note ?? ''),
      category,
      tags: Array.isArray(o.tags) ? o.tags.map((x) => String(x)) : [],
      favorite: false,
      toReview: false,
      createdAt,
    }
    try {
      draft.id = String(startId.n)
      const clean = sanitizeSentence(draft)
      if (needReading && !clean.reading) {
        stat.noReading++
        continue
      }
      if (isDuplicateSentence(clean, [...existing, ...items])) {
        stat.dup++
        continue
      }
      // tag เข้า controlled set เสมอ (รายการใหม่ห้ามสร้างความวุ่น tag ซ้ำรอบ) + ตัด tag ที่ซ้ำ category
      clean.tags = mapTags(clean.tags ?? []).tags.filter((tg) => tg !== category)
      // ระดับความยากจากข้อความที่ผ่าน sanitize แล้ว (คำอ่านโดน trim ไปแล้ว) — เกณฑ์เดียวกับ --assign-levels
      clean.level = guessLevel('sentence', clean.sentence, clean.reading)
      items.push(clean)
      startId.n++
      stat.kept++
    } catch {
      stat.invalid++
    }
  }
  return { items, stat }
}

function filterVocab(
  raw: unknown[],
  existing: Vocab[],
  needReading: boolean,
  startId: { n: number },
  createdAt: string,
): { items: Vocab[]; stat: FilterStat } {
  const stat: FilterStat = { kept: 0, invalid: 0, dup: 0, noReading: 0 }
  const items: Vocab[] = []
  for (const r of raw) {
    const o = (r ?? {}) as Record<string, unknown>
    const draft: Vocab = {
      id: `gen-${startId.n}`,
      word: String(o.word ?? ''),
      reading: String(o.reading ?? '').replace(/[.。!?？!]+$/u, '').trim(),
      pos: String(o.pos ?? ''),
      thai: String(o.thai ?? ''),
      example: String(o.example ?? ''),
      tags: Array.isArray(o.tags) ? o.tags.map((x) => String(x)) : [],
      favorite: false,
      toReview: false,
      createdAt,
    }
    try {
      draft.id = String(startId.n)
      const clean = sanitizeVocab(draft)
      if (needReading && !clean.reading) {
        stat.noReading++
        continue
      }
      if (isDuplicateVocab(clean, [...existing, ...items])) {
        stat.dup++
        continue
      }
      clean.tags = mapTags(clean.tags ?? []).tags
      clean.level = guessLevel('vocab', clean.word, clean.reading)
      items.push(clean)
      startId.n++
      stat.kept++
    } catch {
      stat.invalid++
    }
  }
  return { items, stat }
}

// ---- เรียก Gemini (มี pacing + retry) ----

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// คืน array ของ raw items หรือ throw เมื่อหมดโควตา retry — error ระดับ "key ผิด" จะจบสคริปต์ทันทีที่ caller
async function generateBatch(body: unknown): Promise<unknown[]> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await callGemini(body, 'errors.geminiBusy', t)
    if ('data' in res) return (res.data as Record<string, unknown[]>)[Object.keys(res.data as Record<string, unknown>)[0]] as unknown[]
    const err = res.error
    if (err.includes('geminiUnavailable')) throw new Error(`หยุด: ${err} (ตรวจ GEMINI_API_KEY)`)
    const wait = err.includes('geminiBusy') ? 20_000 * (attempt + 1) : 10_000
    console.log(`  คำเตือน: ${err} — รอ ${wait / 1000}s แล้วลองใหม่ (ครั้ง ${attempt + 1}/4)`)
    await sleep(wait)
  }
  throw new Error('batch ล้มเหลวติดกัน 4 ครั้ง — หยุดไว้ก่อน (ความคืบหน้าที่ผ่านแล้วถูกเก็บแล้ว)')
}

// ---- อ่าน/เขียนไฟล์ ----

type SeedFile = {
  app: string
  version: number
  exportedAt: string
  _note?: string
  data: Record<string, LangData>
}

async function readLangFile(lang: string): Promise<SeedFile | null> {
  try {
    return JSON.parse(await readFile(join(DATA_DIR, `${lang}.json`), 'utf8')) as SeedFile
  } catch {
    return null
  }
}

async function writeLangFile(lang: string, header: SeedFile, data: LangData): Promise<void> {
  const out = {
    app: 'riphsa',
    version: 1,
    exportedAt: new Date().toISOString(),
    _note: header._note ?? '',
    data: { [lang]: data },
  }
  // format เดียวกับไฟล์ seed อื่น: indent 2 + CRLF + trailing newline
  await writeFile(join(DATA_DIR, `${lang}.json`), JSON.stringify(out, null, 2).replace(/\n/g, '\r\n') + '\r\n', 'utf8')
}

// ---- โหมด --assign-levels: ใส่ field level ให้ทุกรายการในไฟล์ seed ที่มีอยู่ (ไม่เรียก Gemini) ----
// ใช้ heuristic เดียวกับตอน gen ใหม่ (guessLevel) → deterministic รันซ้อนกี่รอดได้ผลเดิม
// เป็นแค่การเตรียมไฟล์ — ขึ้น DB จริงด้วย npm run db:levels (UPDATE เฉพาะคอลัมน์ level)
async function assignLevelsToFiles(langs: string[]): Promise<void> {
  for (const lang of langs) {
    const file = await readLangFile(lang)
    if (!file || file.app !== 'riphsa') {
      console.error(`${lang}: ไม่พบไฟล์ seed — ข้าม`)
      continue
    }
    const data = file.data[lang] ?? { sentences: [], vocab: [] }
    const dist: Record<1 | 2 | 3, number> = { 1: 0, 2: 0, 3: 0 }
    for (const s of data.sentences) {
      s.level = guessLevel('sentence', s.sentence, s.reading)
      dist[s.level]++
    }
    for (const v of data.vocab) {
      v.level = guessLevel('vocab', v.word, v.reading)
      dist[v.level]++
    }
    await writeLangFile(lang, file, data)
    console.log(`${lang}: ${data.sentences.length} ประโยค + ${data.vocab.length} คำศัพท์ → ระดับ 1/2/3 = ${dist[1]}/${dist[2]}/${dist[3]}`)
  }
}

// ---- โหมด --map-tags: ยุบ tag อิสระในไฟล์ seed เข้า controlled set (ไม่เรียก Gemini) ----
// หลักการ "ไม่แก้เงียบ": พิมพ์รายงาน diff ครบทุกตัว (แปลงอะไรไปไหนบ้าง/ทิ้งอะไรไปกี่ครั้ง)
// แล้วให้คนตรวจรับผ่าน git diff ของไฟล์ seed — ตัวสคริปต์เป็นแค่เครื่องมือ
async function mapTagsInFiles(langs: string[], dryRun: boolean): Promise<void> {
  const pairCount = new Map<string, number>() // "old → new" → จำนวนครั้งที่แปลง
  const dropCount = new Map<string, number>() // tag ที่ map ไม่ได้ → จำนวนครั้งที่โดนตัด
  let catDup = 0 // จำนวน tag ที่ตรงกับ category ของประโยค (ตัด — sentence.category เก็บแล้ว)

  const applyItem = (tags: string[] | undefined, category?: string): string[] => {
    // รายงานนับจาก tag ดิบที่ lower แล้ว (ก่อน dedupe ของ mapTags) — บอกว่า tag ต้นทางเกิดกี่ครั้งจริง
    for (const o of (tags ?? []).map((x) => x.trim().toLowerCase()).filter(Boolean)) {
      if (PRESERVED_TAGS.has(o) || CONTROLLED_TAGS.has(o)) continue
      const to = TAG_MAP[o]
      const key = to ? `${o} → ${to}` : `${o} → (ทิ้ง)`
      ;(to ? pairCount : dropCount).set(key, ((to ? pairCount : dropCount).get(key) ?? 0) + 1)
    }
    const mapped = mapTags(tags ?? []).tags
    const final = category ? mapped.filter((tg) => tg !== category) : mapped
    if (category) catDup += mapped.length - final.length
    return final
  }

  for (const lang of langs) {
    const file = await readLangFile(lang)
    if (!file || file.app !== 'riphsa') {
      console.error(`${lang}: ไม่พบไฟล์ seed — ข้าม`)
      continue
    }
    const data = file.data[lang] ?? { sentences: [], vocab: [] }
    let before = 0
    let after = 0
    for (const s of data.sentences) {
      before += (s.tags ?? []).length
      s.tags = applyItem(s.tags, s.category)
      after += s.tags.length
    }
    for (const v of data.vocab) {
      before += (v.tags ?? []).length
      v.tags = applyItem(v.tags)
      after += v.tags.length
    }
    if (!dryRun) await writeLangFile(lang, file, data)
    console.log(`${lang}: ประโยค ${data.sentences.length} + คำศัพท์ ${data.vocab.length} · tag ${before} → ${after}`)
  }

  const fmt = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} (${n})`).join('\n  ')
  console.log(`\n== รายงาน --map-tags${dryRun ? ' (dry-run — ไม่ได้เขียนไฟล์)' : ''} ==`)
  console.log(`tag ที่ซ้ำกับ category ของประโยค (ตัดออก): ${catDup} ครั้ง`)
  console.log(`\nแปลง (${pairCount.size} แบบ):\n  ${fmt(pairCount) || '(ไม่มี)'}`)
  console.log(`\nทิ้ง — map ไม่ได้ (${dropCount.size} แบบ):\n  ${fmt(dropCount) || '(ไม่มี)'}`)
  if (dropCount.size > 0) {
    console.log(`\nคำเตือน: มี tag ที่ map ไม่ได้โดนตัด — ถ้าตัวไหนสำคัญพอ เพิ่มใน scripts/tag-map.ts แล้วรันใหม่`)
  }
}

// ---- โหมดเติม/ตรวจข้อมูลด้วย Gemini: --fix-ipa / --fix-romanization / --fill-example-thai ----
// ทุกโหมดพิมพ์ diff ทุกบรรทัดที่แก้ (ไม่แก้เงียบ) + เขียนไฟล์ทีละ batch → crash กลางทางรันซ้อต่อได้
// ipa/exampleThai เลือกเฉพาะรายการที่ยังว่าง → idempotent · romanization คือโหมด "ตรวจ" รันซ้อได้เพราะเทียบค่าเดิม

type FillKind = 'ipa' | 'romanization' | 'exampleThai'

const FILL_SCHEMA = {
  type: 'OBJECT',
  properties: {
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          id: { type: 'STRING', description: 'id ของรายการต้นฉบับ ส่งกลับเหมือนเดิมทุกตัว' },
          value: { type: 'STRING', description: 'ค่าที่ขอตามโหมด: IPA ในรูป /.../ หรือ romanization ที่ตรวจแล้ว หรือคำแปลไทย' },
        },
        required: ['id', 'value'],
      },
    },
  },
  required: ['items'],
} as const

function fillInstruction(kind: FillKind, langName: string): string {
  if (kind === 'ipa') {
    return [
      `คุณเป็นครูสอนภาษา${langName} — ให้คำอ่าน IPA ของ "คำ/สำนวน" เท่านั้น (ไม่ใช่ประโยคอื่นใด)`,
      `รูปแบบ: ล้อมด้วย /.../ พร้อมเครื่องหมาย stress ˈ และจุดคั่นพยางค์ . ตามแบบพจนานุกรม เช่น ภาษาเยอรมัน Wasser = /ˈvas.ɐ/ Bahnhof = /ˈbaːn.hoːf/`,
      `สำนวนหลายคำให้ IPA ของทั้งสำนวน · คืนทุก id พร้อม value เป็น IPA ของคำนั้น`,
    ].join('\n')
  }
  if (kind === 'romanization') {
    return [
      `คุณเป็นครูสอน${langName} — ตรวจว่า romanization (Revised Romanization of Korean) ของรายการที่ส่งให้ถูกต้องหรือไม่`,
      `ถ้าค่าปัจจุบันถูกแล้ว คืน value เดิมเป๊ะ · ถ้าผิด คืนค่าที่ถูกต้อง (เว้นวรรคตามคำ คงเครื่องหมายวรรคตอนกลางประโยคเหมือนต้นฉบับ ไม่ต้องมีจุด/เครื่องหมายท้ายประโยค)`,
      `คำทับศัพท์/ชื่อเฉพาะที่คนใช้จริง (เช่น Seoul) คงรูปที่นิยม ไม่ต้องบังคับถอดเสียงใหม่`,
      `คืนทุก id พร้อม value`,
    ].join('\n')
  }
  return [
    `คุณเป็นครูสอน${langName}ให้ผู้เรียนไทย — แปล "ประโยคตัวอย่าง" ของแต่ละ id เป็นภาษาไทย`,
    `กติกา: ภาษาพูดธรรมชาติ สุภาพ ผู้พูดชายใช้ "ผม/ครับ" เป็นหลัก — แปลตามความหมายของคำศัพท์และบริบทที่ให้มา ไม่ใช่แปลเป็นคำๆ`,
    `คืนทุก id พร้อม value = คำแปลไทยของประโยคตัวอย่าง (แค่คำแปล ไม่ต้องอธิบาย)`,
  ].join('\n')
}

async function fillPass(lang: string, kind: FillKind, dryRun: boolean, maxBatches: number): Promise<void> {
  const meta = LANG_META[lang]
  if (!meta) {
    console.error(`${lang}: ไม่รู้จักภาษานี้ — ข้าม`)
    return
  }
  const file = await readLangFile(lang)
  if (!file || file.app !== 'riphsa') {
    console.error(`${lang}: ไม่พบไฟล์ seed — ข้าม`)
    return
  }
  const data = file.data[lang] ?? { sentences: [], vocab: [] }

  // เป้าหมายต่อโหมด — vocab กับ sentences แยก batch (id ตัวเลขซ้ำกันระหว่างสองชุด จับคู่ด้วย id ได้ต่อ batch เดียวเท่านั้น)
  type Target = { id: string; line: string; apply: (value: string) => boolean }
  const cleanReading = (s: string) => s.replace(/[.。!?？!]+$/u, '').trim()
  const groups: { label: string; targets: Target[] }[] = []

  if (kind === 'ipa') {
    groups.push({
      label: 'vocab',
      targets: data.vocab.filter((v) => !v.reading).map((v) => ({
        id: v.id,
        // ส่งเฉพาะคำ — ส่ง example ไปด้วยแล้วโมเดลให้ IPA ของประโยคแทนของคำ (เจอตอน pilot)
        line: `id=${v.id} | ${v.word}`,
        apply: (value: string) => {
          const ipa = value.trim()
          if (!/^\/.+\/$/.test(ipa)) return false // รูปไม่ใช่ /.../ = คำตอบเสีย ไม่รับ (รอรันซ้อ)
          console.log(`  + ${v.word}: → ${ipa}`)
          v.reading = ipa
          return true
        },
      })),
    })
  } else if (kind === 'romanization') {
    groups.push({
      label: 'vocab',
      targets: data.vocab.filter((v) => v.reading).map((v) => ({
        id: v.id,
        line: `id=${v.id} | ${v.word} | ปัจจุบัน: ${v.reading}`,
        apply: (value: string) => {
          const next = cleanReading(value)
          if (!next || next === v.reading) return false
          console.log(`  ~ ${v.word}: ${v.reading} → ${next}`)
          v.reading = next
          return true
        },
      })),
    })
    groups.push({
      label: 'sentences',
      targets: data.sentences.filter((s) => s.reading).map((s) => ({
        id: s.id,
        line: `id=${s.id} | ${s.sentence} | ปัจจุบัน: ${s.reading}`,
        apply: (value: string) => {
          const next = cleanReading(value)
          if (!next || next === s.reading) return false
          console.log(`  ~ ${s.sentence}: ${s.reading} → ${next}`)
          s.reading = next
          return true
        },
      })),
    })
  } else {
    groups.push({
      label: 'vocab',
      targets: data.vocab.filter((v) => v.example && !v.exampleThai).map((v) => ({
        id: v.id,
        line: `id=${v.id} | คำ: ${v.word} (${v.thai}) | ประโยค: ${v.example}`,
        apply: (value: string) => {
          const th = value.trim()
          if (!th) return false
          console.log(`  + ${v.word} · ${v.example} → ${th}`)
          v.exampleThai = th
          return true
        },
      })),
    })
  }

  const totalTargets = groups.reduce((n, g) => n + g.targets.length, 0)
  if (totalTargets === 0) {
    console.log(`${lang} ${kind}: ไม่มีรายการที่ต้องทำ`)
    return
  }

  const system = fillInstruction(kind, meta.name)
  let calls = 0
  let changed = 0
  let unanswered = 0
  let capped = false
  outer: for (const group of groups) {
    for (let i = 0; i < group.targets.length; i += BATCH) {
      if (calls >= maxBatches) {
        capped = true
        break outer
      }
      const batch = group.targets.slice(i, i + BATCH)
      if (calls > 0) await sleep(CALL_GAP_MS)
      calls++
      console.log(`[call ${calls}] ${lang} ${kind}/${group.label} — ส่ง ${batch.length} รายการ...`)
      const body = {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: batch.map((t) => `- ${t.line}`).join('\n') }] }],
        generationConfig: {
          temperature: kind === 'romanization' ? 0.1 : 0.4,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          responseMimeType: 'application/json',
          responseSchema: FILL_SCHEMA,
        },
      }
      const raw = await generateBatch(body)
      const byId = new Map<string, string>()
      for (const r of raw) {
        const o = (r ?? {}) as Record<string, unknown>
        byId.set(String(o.id ?? ''), String(o.value ?? ''))
      }
      let applied = 0
      for (const t of batch) {
        const value = byId.get(t.id)
        if (value === undefined) {
          unanswered++
          continue
        }
        if (t.apply(value)) {
          applied++
          changed++
        }
      }
      console.log(`  ใช้ได้ ${applied}/${batch.length}`)
      if (!dryRun) await writeLangFile(lang, file, data)
    }
  }
  if (capped) console.log(`  หยุดตาม --max-batches (${maxBatches} calls) — รายการที่เหลือรันซ้อต่อได้`)
  console.log(`${lang} ${kind}: ${changed ? 'แก้/เติม ' + changed : 'ไม่มีการแก้'}${unanswered ? ` · Gemini ไม่ตอบ ${unanswered} รายการ` : ''}${dryRun ? ' (dry-run — ไม่เขียนไฟล์)' : ''}`)
}

// ---- main ----

function printUsage(): never {
  console.error('วิธีใช้: npm run gen:corpus -- <lang> [--sentences N] [--vocab N] [--max-batches N] [--dry-run]')
  console.error('      npm run gen:corpus -- --assign-levels [lang]   (lang ว่าง = ทุกภาษาที่มีไฟล์)')
  console.error('      npm run gen:corpus -- --map-tags [lang] [--dry-run]')
  console.error('      npm run gen:corpus -- --fix-ipa [de] [--max-batches N] [--dry-run]')
  console.error('      npm run gen:corpus -- --fix-romanization [ko] [--max-batches N] [--dry-run]')
  console.error('      npm run gen:corpus -- --fill-example-thai [lang] [--max-batches N] [--dry-run]  (ว่าง = ทุกภาษา)')
  process.exit(1)
}

async function main() {
  const argv = process.argv.slice(2)
  let lang = ''
  let sentencesTarget = 500
  let vocabTarget = 500
  let maxBatches = Infinity
  let dryRun = false
  let assignLevels = false
  let mapTagsMode = false
  let fillKind: FillKind | '' = ''
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--sentences') sentencesTarget = Number(argv[++i])
    else if (argv[i] === '--vocab') vocabTarget = Number(argv[++i])
    else if (argv[i] === '--max-batches') maxBatches = Number(argv[++i])
    else if (argv[i] === '--dry-run') dryRun = true
    else if (argv[i] === '--assign-levels') assignLevels = true
    else if (argv[i] === '--map-tags') mapTagsMode = true
    else if (argv[i] === '--fix-ipa') fillKind = 'ipa'
    else if (argv[i] === '--fix-romanization') fillKind = 'romanization'
    else if (argv[i] === '--fill-example-thai') fillKind = 'exampleThai'
    else if (!argv[i].startsWith('--') && !lang) lang = argv[i]
  }
  if (fillKind) {
    // ภาษาเริ่มต้นต่อโหมด: ipa=de (คลังเดียวที่ vocab ไม่มีคำอ่านเลย), romanization=ko; exampleThai ว่าง = ทุกภาษาที่มีไฟล์
    const langs =
      fillKind === 'exampleThai' && !lang
        ? Object.keys(LANG_META)
        : [lang || (fillKind === 'ipa' ? 'de' : 'ko')]
    for (const l of langs) await fillPass(l, fillKind, dryRun, maxBatches)
    return
  }
  if (mapTagsMode) {
    await mapTagsInFiles(lang && LANG_META[lang] ? [lang] : Object.keys(LANG_META), dryRun)
    return
  }
  if (assignLevels) {
    // ไม่ต้องมี lang — ว่าง = สแกนทุกภาษาที่มีใน LANG_META และมีไฟล์ seed
    await assignLevelsToFiles(lang && LANG_META[lang] ? [lang] : Object.keys(LANG_META))
    return
  }
  if (!lang || !LANG_META[lang]) printUsage()
  if (!Number.isFinite(sentencesTarget) || !Number.isFinite(vocabTarget)) printUsage()

  const meta = LANG_META[lang]
  const needReading = meta.reading !== 'none'
  const system = buildSystem(meta.name, READING_RULE[meta.reading])

  const file = await readLangFile(lang)
  if (!file || file.app !== 'riphsa') {
    console.error(`ไม่พบ scripts/data/${lang}.json ที่ถูกต้อง — สร้างไฟล์ seed ของภาษานี้ก่อน`)
    process.exit(1)
  }
  const cur = file.data[lang] ?? { sentences: [], vocab: [] }
  console.log(`ภาษา ${lang}: มีอยู่ ${cur.sentences.length} ประโยค + ${cur.vocab.length} คำศัพท์ → เป้า ${sentencesTarget} + ${vocabTarget}${dryRun ? ' (dry-run)' : ''}`)

  const createdAt = new Date().toISOString()
  const sId = { n: nextIdNum(cur.sentences) + 1 }
  const vId = { n: nextIdNum(cur.vocab) + 1 }
  let calls = 0
  const total: Record<'sentences' | 'vocab', FilterStat> = {
    sentences: { kept: 0, invalid: 0, dup: 0, noReading: 0 },
    vocab: { kept: 0, invalid: 0, dup: 0, noReading: 0 },
  }

  // หมวดถัดไปสำหรับประโยค = หมวดที่มีน้อยสุด (เติมสมดุล) / สำหรับคำศัพท์หมุนตามลำดับ
  // คำศัพท์ไม่มี field category → กวาดหมุนเป็นรอบ: ฐานจากจำนวนสะสม + เลขกลอุป (batch ละ 1)
  // กันกรณีหมวดอิ่มตัว keep น้อยจน index ไม่ขยับแล้วยิงหมวดเดิมซ้ำติดกัน
  // (เจอจริงตอน ja: restaurant 3 batch ติดกัน ผ่านกรองรวม 13 จากที่ขอ 75)
  let vocabBatches = 0
  const nextSentenceCat = () =>
    CATEGORIES.reduce((lo, c) => (cur.sentences.filter((s) => s.category === c.key).length < cur.sentences.filter((s) => s.category === lo.key).length ? c : lo), CATEGORIES[0])
  const nextVocabCat = () => CATEGORIES[(Math.floor(cur.vocab.length / BATCH) + vocabBatches++) % CATEGORIES.length]

  for (const kind of ['sentences', 'vocab'] as const) {
    while (calls < maxBatches) {
      const have = kind === 'sentences' ? cur.sentences.length : cur.vocab.length
      const target = kind === 'sentences' ? sentencesTarget : vocabTarget
      if (have >= target) break

      const cat = kind === 'sentences' ? nextSentenceCat() : nextVocabCat()
      const user = [
        kind === 'sentences'
          ? `หมวด ${cat.key} — สถานการณ์: ${cat.scenario} (ระดับ ${cat.level})\nสร้างประโยค ${BATCH} ประโยค: สั้น กระชับ เป็นภาษาที่คนพูดจริงในสถานการณ์นี้ ผู้เรียนไทยจำไปใช้ได้เลย ผสมคำถาม/คำตอบ/การขอบคุณ-ขอโทษตามธรรมชาติของบทสนทนา`
          : `หัวข้อ ${cat.key} — บริบท: ${cat.scenario} (ระดับ ${cat.level})\nสร้างคำศัพท์/สำนวน ${BATCH} คำที่ผู้เรียนไทยใช้จริงในหัวข้อนี้ ผสมคำนาม/กริยา/คำคุณศัพท์/สำนวน คำยากไม่เกินระดับ ${cat.level}\npos เลือกจาก: n., v., adj., adv., phr., exp. — example เป็นประโยคสั้นในบริบทหัวข้อนี้`,
        kind === 'sentences' ? styleExamples(cur.sentences, cat.key) : '',
      ].filter(Boolean).join('\n')

      if (calls > 0) await sleep(CALL_GAP_MS)
      calls++
      console.log(`[call ${calls}] ${kind}/${cat.key} — ขอ ${BATCH} รายการ...`)
      const body = {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: {
          temperature: 0.8,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          responseMimeType: 'application/json',
          responseSchema: kind === 'sentences' ? SENTENCE_SCHEMA : VOCAB_SCHEMA,
        },
      }
      const raw = await generateBatch(body)

      // ห่อ kind ให้เป็น discriminated union — TS ถึงจะ narrow res.r.items เป็น Sentence[]/Vocab[] ได้ตาม kind
      const res =
        kind === 'sentences'
          ? { kind: 'sentences' as const, r: filterSentences(raw, lang, cat.key, cur.sentences, needReading, sId, createdAt) }
          : { kind: 'vocab' as const, r: filterVocab(raw, cur.vocab, needReading, vId, createdAt) }
      const s = res.r.stat
      console.log(`  ได้ ${raw.length} → ผ่าน ${s.kept} (ตาย: sanitize ${s.invalid}, ซ้ำ ${s.dup}, ไม่มีคำอ่าน ${s.noReading})`)

      if (res.kind === 'sentences') {
        cur.sentences.push(...res.r.items)
        for (const k of ['kept', 'invalid', 'dup', 'noReading'] as const) total.sentences[k] += s[k]
      } else {
        cur.vocab.push(...res.r.items)
        for (const k of ['kept', 'invalid', 'dup', 'noReading'] as const) total.vocab[k] += s[k]
      }

      if (!dryRun) await writeLangFile(lang, file, cur)
      else if (s.kept > 0 && calls === 1) {
        // แสดงตัวอย่างให้ดูทันทีตอน dry-run
        const sample = res.r.items.slice(0, 3)
        for (const it of sample) console.log('  ตัวอย่าง:', JSON.stringify(it, null, 2).replace(/\n/g, '\n  '))
      }
    }
  }

  console.log(
    `\nสรุป ${lang}: ประโยค ${cur.sentences.length}/${sentencesTarget} (ใหม่ +${total.sentences.kept}) · คำศัพท์ ${cur.vocab.length}/${vocabTarget} (ใหม่ +${total.vocab.kept})` +
      `\nตายระหว่างทาง: sanitize ${total.sentences.invalid + total.vocab.invalid}, ซ้ำ ${total.sentences.dup + total.vocab.dup}, ไม่มีคำอ่าน ${total.sentences.noReading + total.vocab.noReading}`,
  )
  if (dryRun) console.log('(dry-run — ไม่ได้เขียนแก้ไฟล์ใดๆ)')
}

// รัน main เฉพาะเมื่อถูกเรียกตรง (ไม่ใช่ถูก import ไป reuse schema/prompt)
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().catch((err) => {
    console.error('gen-corpus ล้มเหลว:', err instanceof Error ? err.message : err)
    process.exit(1)
  })
}
