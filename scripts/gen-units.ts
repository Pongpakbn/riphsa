// สร้างประโยคภาษาอังกฤษแบบหน่วย (NGSL-Spoken) ลง scripts/data/en.json — ไม่แตะฐานข้อมูล
// รัน: npm run gen:units            (ทำต่อจากที่ค้างได้ นับจากที่มีในไฟล์)
//      npm run gen:units -- --check (ตรวจไฟล์อย่างเดียว ไม่เรียก Gemini)
//
// Gemini เป็นแค่ผู้ผลิต draft — ทุกประโยคต้องผ่าน checkSentence ก่อนเขียนลงไฟล์

import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { callGemini } from '../lib/gemini-client'
import { sanitizeSentence } from '../lib/db/validate'
import {
  buildLexicon,
  checkContent,
  checkSentence,
  MIN_UNIT_SENTENCES,
  sentenceKey,
  UNIT_IDS,
} from '../lib/unit-content'
import type { TFunction } from '../lib/i18n'
import type { Sentence } from '../lib/types'

const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), 'data')
const OUT = join(DATA_DIR, 'en.json')
const BATCH = 25
const MAX_UNIT_SENTENCES = 90
const MAX_ROUNDS = 30
const CALL_GAP_MS = 7_000
const SITUATIONS = ['intro', 'daily', 'restaurant', 'shopping', 'travel', 'hotel', 'phone', 'health', 'weather', 'work']

const t = ((key: string) => key) as unknown as TFunction
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    sentences: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          sentence: { type: 'STRING' },
          thai: { type: 'STRING' },
          note: { type: 'STRING' },
          situation: { type: 'STRING' },
        },
        required: ['sentence', 'thai', 'note', 'situation'],
      },
    },
  },
  required: ['sentences'],
}

const SYSTEM = [
  'You write spoken English practice sentences for Thai adult beginners.',
  'Each sentence is something a person would really say aloud in daily life: natural, correct grammar, polite, makes sense on its own.',
  'Hard rules:',
  '- Use ONLY words from ALLOWED WORDS (normal inflections and contractions of them are fine), numbers, days, months, and the names Max, Anna, Tom, Bangkok, Thailand, Japan.',
  '- Do not use any other word, even a very common one. Check every word before answering.',
  '- 3 to 12 words per sentence.',
  '- Spread the TARGET WORDS across the sentences, one to three target words per sentence.',
  'thai: natural spoken Thai, male speaker (ผม/ครับ).',
  'note: one short Thai note on usage or grammar, or an empty string.',
  `situation: one of ${SITUATIONS.join(', ')}.`,
].join('\n')

type Row = { sentence?: unknown; thai?: unknown; note?: unknown; situation?: unknown }

async function generate(user: string): Promise<Row[]> {
  const body = {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: 'user', parts: [{ text: user }] }],
    generationConfig: {
      temperature: 0.8,
      maxOutputTokens: 16_384,
      responseMimeType: 'application/json',
      responseSchema: SCHEMA,
    },
  }
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await callGemini(body, 'errors.geminiBusy', t, { timeoutMs: 90_000 })
    if ('data' in res) return (res.data as { sentences?: Row[] }).sentences ?? []
    if (res.error.includes('geminiUnavailable')) throw new Error('GEMINI_API_KEY ใช้ไม่ได้')
    console.log(`  ${res.error} — รอแล้วลองใหม่ (${attempt}/4)`)
    await sleep(res.error.includes('geminiBusy') ? 30_000 * attempt : 10_000)
  }
  throw new Error('เรียก Gemini ไม่สำเร็จ 4 ครั้งติด — รันใหม่เพื่อทำต่อ')
}

async function loadExisting(): Promise<Sentence[]> {
  const file = JSON.parse(await readFile(OUT, 'utf8')) as { data: { en: { sentences: Sentence[] } } }
  // ชุดเดิมที่แบ่งตามสถานการณ์ถูกแทนที่ทั้งหมด เก็บเฉพาะรายการแบบหน่วย
  return file.data.en.sentences.filter((s) => UNIT_IDS.includes(s.category))
}

async function save(items: Sentence[]): Promise<void> {
  const out = {
    app: 'riphsa',
    version: 1,
    exportedAt: new Date().toISOString(),
    _note:
      'ประโยคแบบหน่วยจาก NGSL-Spoken 1.2 (CC BY-SA 4.0, ดู scripts/data/wordlists/README.md) สร้างด้วย npm run gen:units',
    data: { en: { sentences: items, vocab: [] } },
  }
  await writeFile(OUT, JSON.stringify(out, null, 2).replace(/\n/g, '\r\n') + '\r\n', 'utf8')
}

async function main() {
  const lists = join(DATA_DIR, 'wordlists')
  const lex = buildLexicon(
    await readFile(join(lists, 'NGSL-Spoken_12_stats.csv'), 'utf8'),
    await readFile(join(lists, 'NGSL-Spoken_12_lemmatized_for_teaching.csv'), 'utf8'),
  )
  const items = await loadExisting()

  if (!process.argv.includes('--check')) {
    const seen = new Set(items.map((s) => sentenceKey(s.sentence)))

    for (let unit = 0; unit < UNIT_IDS.length; unit++) {
      const category = UNIT_IDS[unit]
      // หน่วยต้นได้เวลาใหม่กว่า คลังที่เรียง "ใหม่สุดก่อน" จึงเริ่มที่หน่วย 1
      const createdAt = new Date(Date.UTC(2026, 0, 1, 12 - unit)).toISOString()
      const own = items.filter((s) => s.category === category)
      const covered = new Set(own.flatMap((s) => checkSentence(lex, s.sentence, unit).covers))
      let nextId = own.reduce((mx, s) => Math.max(mx, Number(s.id.split('-')[1]) || 0), 0) + 1
      let count = own.length
      const allowed = lex.units.slice(0, unit + 1).flat().join(' ')

      for (let round = 1; round <= MAX_ROUNDS; round++) {
        const missing = lex.units[unit].filter((w) => !covered.has(w))
        if (missing.length === 0 && count >= MIN_UNIT_SENTENCES) break
        const targets = (missing.length ? missing : lex.units[unit])
          .slice()
          .sort(() => Math.random() - 0.5)
          .slice(0, 20)
        const rows = await generate(
          `ALLOWED WORDS: ${allowed}\n\nTARGET WORDS: ${targets.join(' ')}\n\nWrite ${BATCH} different sentences.`,
        )
        let kept = 0
        for (const r of rows) {
          const sentence = String(r.sentence ?? '').trim()
          const key = sentenceKey(sentence)
          const check = checkSentence(lex, sentence, unit)
          if (!check.ok || seen.has(key) || !/[\u0E00-\u0E7F]/.test(String(r.thai ?? ''))) continue
          const adds = check.covers.some((w) => !covered.has(w))
          // ใกล้เต็มโควตาแล้วรับเฉพาะประโยคที่เก็บคำใหม่
          if (!adds && count >= MIN_UNIT_SENTENCES) continue
          if (count >= MAX_UNIT_SENTENCES) break
          const situation = String(r.situation ?? '')
          items.push(
            sanitizeSentence({
              id: `${category}-${String(nextId++).padStart(3, '0')}`,
              sentence,
              reading: '',
              thai: String(r.thai),
              note: String(r.note ?? ''),
              category,
              tags: SITUATIONS.includes(situation) ? [situation] : [],
              favorite: false,
              toReview: false,
              createdAt,
            }),
          )
          seen.add(key)
          check.covers.forEach((w) => covered.add(w))
          count++
          kept++
        }
        items.sort((a, b) => a.id.localeCompare(b.id))
        await save(items)
        const left = lex.units[unit].filter((w) => !covered.has(w))
        console.log(`${category} รอบ ${round}: +${kept}/${rows.length} รวม ${count} คำที่ยังขาด ${left.length}`)
        await sleep(CALL_GAP_MS)
      }
    }
  }

  const problems = checkContent(lex, items)
  console.log(`\nรวม ${items.length} ประโยค ปัญหา ${problems.length}`)
  for (const p of problems.slice(0, 80)) console.log(' ', p)
  if (problems.length) process.exitCode = 1
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exitCode = 1
})
