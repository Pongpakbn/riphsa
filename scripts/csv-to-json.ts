// แปลง CSV (sentences + vocab) → ไฟล์ JSON สำหรับ Import เข้าแอป riphsa
// รัน:  tsx scripts/csv-to-json.ts <lang> <sentences.csv> <vocab.csv> [output.json] [--append]
//
// ตัวอย่าง:
//   tsx scripts/csv-to-json.ts en scripts/examples/sentences-en.csv scripts/examples/vocab-en.csv
//   tsx scripts/csv-to-json.ts ja ja-sent.csv ja-vocab.csv riphsa-import.json --append
//
// --append  = ถ้าไฟล์ output มีอยู่แล้ว ให้รวมเข้า (เพิ่ม/ทับตามรหัสภาษา) แทนเขียนทับทั้งไฟล์
//             ใช้ตอนสร้างไฟล์เดียวครอบหลายภาษาทีละภาษา
//
// รูปแบบ CSV:
//   - แถวแรกเป็น header ชื่อคอลัมน์ตรงชื่อฟิลด์ (id, sentence, thai, note, category, ...)
//   - field ที่มี comma/อัญประกาศ/ขึ้นบรรทัด → ใส่ใน double quotes เช่น "Hello, world"
//   - อัญประกาศใน field → พิมพ์ซ้ำสองที เช่น "He said ""hi"""
//   - คอลัมน์ tags → แต่ละแท็กคั่นด้วย | เช่น greeting|polite
//   - คอลัมน์ reading/tags/favorite/createdAt ไม่ใส่ก็ได้ → ระบบเติม default
//   - favorite รับ true/false (ว่าง = false)

import { readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import type { LangData, Sentence, Vocab } from '../lib/types'
import type { ExportFile } from '../lib/data'
import { normalizeLangData } from '../lib/data'

// ---- CSV parser (RFC 4180-ish) — รองรับ quoted field, comma/newline ใน field, escaped "" ----

type Row = Record<string, string>

function parseCSV(text: string): Row[] {
  // ตัด BOM ถ้ามี (ไฟล์ที่ Excel บันทึก)
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const rows: string[][] = []
  let field = ''
  let row: string[] = []
  let inQuotes = false

  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"' // escaped quote
          i++
        } else {
          inQuotes = false // ปิด quote
        }
      } else {
        field += ch // ทุกตัวใน quote รวมถึง comma/newline
      }
    } else {
      if (ch === '"') {
        inQuotes = true
      } else if (ch === ',') {
        row.push(field)
        field = ''
      } else if (ch === '\n') {
        row.push(field)
        rows.push(row)
        row = []
        field = ''
      } else if (ch === '\r') {
        // ข้าม \r (CRLF) — ให้ \n เป็นตัวจบบรรทัด
      } else {
        field += ch
      }
    }
  }
  // flush แถวสุดท้าย (ถ้าไฟล์ไม่จบด้วย newline)
  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  // ตัดแถวว่าง (บรรทัดเปล่าท้ายไฟล์)
  const nonEmpty = rows.filter((r) => r.some((c) => c.trim() !== ''))
  if (nonEmpty.length === 0) return []

  const headers = nonEmpty[0].map((h) => h.trim())
  return nonEmpty.slice(1).map((cells) => {
    const obj: Row = {}
    headers.forEach((h, idx) => {
      obj[h] = (cells[idx] ?? '').trim()
    })
    return obj
  })
}

// ---- แปลง row → Sentence / Vocab ----

function parseTags(raw: string): string[] {
  return raw
    .split('|')
    .map((t) => t.trim())
    .filter(Boolean)
}

function parseBool(raw: string): boolean {
  return raw.trim().toLowerCase() === 'true'
}

function requireColumns(headers: string[], required: string[], fileLabel: string) {
  const missing = required.filter((r) => !headers.includes(r))
  if (missing.length > 0) {
    throw new Error(
      `${fileLabel}: ขาดคอลัมน์บังคับ → ${missing.join(', ')} (ที่มี: ${headers.join(', ')})`,
    )
  }
}

function rowsToSentences(rows: Row[]): Sentence[] {
  if (rows.length === 0) return []
  requireColumns(Object.keys(rows[0]), ['id', 'sentence', 'thai', 'note', 'category'], 'sentences')
  return rows.map((r) => ({
    id: r.id,
    sentence: r.sentence,
    reading: r.reading ?? '',
    thai: r.thai,
    note: r.note,
    category: r.category,
    tags: parseTags(r.tags ?? ''),
    favorite: parseBool(r.favorite ?? ''),
    createdAt: r.createdAt || undefined,
  }))
}

function rowsToVocab(rows: Row[]): Vocab[] {
  if (rows.length === 0) return []
  requireColumns(Object.keys(rows[0]), ['id', 'word', 'pos', 'thai', 'example'], 'vocab')
  return rows.map((r) => ({
    id: r.id,
    word: r.word,
    reading: r.reading ?? '',
    pos: r.pos,
    thai: r.thai,
    example: r.example,
    tags: parseTags(r.tags ?? ''),
    favorite: parseBool(r.favorite ?? ''),
    createdAt: r.createdAt || undefined,
  }))
}

// ---- main ----

function printUsage(): never {
  console.error(
    [
      'วิธีใช้: tsx scripts/csv-to-json.ts <lang> <sentences.csv> <vocab.csv> [output.json] [--append]',
      '',
      '  lang          รหัสภาษา เช่น en ja ko zh',
      '  sentences.csv ไฟล์ประโยค (header: id,sentence,reading,thai,note,category,tags)',
      '  vocab.csv     ไฟล์คำศัพท์ (header: id,word,reading,pos,thai,example,tags)',
      '  output.json   (ไม่ระบุ = riphsa-import.json)',
      '  --append      รวมเข้าไฟล์ที่มีอยู่แทนเขียนทับ',
      '',
      'หมายเหตุ: sentences.csv หรือ vocab.csv ใส่ - ถ้าไม่มีข้อมูลประเภทนั้น',
    ].join('\n'),
  )
  return process.exit(1)
}

async function main() {
  const argv = process.argv.slice(2)
  const append = argv.includes('--append')
  const positional = argv.filter((a) => a !== '--append')

  if (positional.length < 3 || positional.length > 4) printUsage()

  const [lang, sentencesPath, vocabPath, outputPath = 'riphsa-import.json'] = positional

  if (!lang) printUsage()

  // อ่าน CSV ( - = ไม่มีข้อมูลประเภทนั้น)
  const sentencesRows = sentencesPath === '-' ? [] : parseCSV(await readFile(sentencesPath, 'utf8'))
  const vocabRows = vocabPath === '-' ? [] : parseCSV(await readFile(vocabPath, 'utf8'))

  const langData: LangData = {
    sentences: normalizeLangData({ sentences: rowsToSentences(sentencesRows), vocab: [] }).sentences,
    vocab: normalizeLangData({ sentences: [], vocab: rowsToVocab(vocabRows) }).vocab,
  }

  // โหลดของเดิมถ้า --append
  let existing: Record<string, LangData> = {}
  if (append && existsSync(outputPath)) {
    const prev = JSON.parse(await readFile(outputPath, 'utf8')) as ExportFile
    if (prev?.app !== 'riphsa' || typeof prev.data !== 'object') {
      throw new Error(`ไฟล์ ${outputPath} ที่จะ --append ไม่ใช่ไฟล์สำรอง riphsa ที่ถูกต้อง`)
    }
    existing = prev.data
  }

  const data: Record<string, LangData> = { ...existing, [lang]: langData }
  const output: ExportFile = {
    app: 'riphsa',
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
  }

  await writeFile(outputPath, JSON.stringify(output, null, 2) + '\n', 'utf8')

  const langs = Object.keys(data)
  const totalS = langs.reduce((n, l) => n + data[l].sentences.length, 0)
  const totalV = langs.reduce((n, l) => n + data[l].vocab.length, 0)
  console.log(
    `✅ เขียน ${outputPath}: ${langData.sentences.length} ประโยค + ${langData.vocab.length} คำศัพท์ ` +
      `(${append ? 'รวมแล้ว' : 'รวม'} ${langs.length} ภาษา → ${totalS} ประโยค + ${totalV} คำศัพท์)`,
  )
  console.log(`   นำเข้าแอป: เปิดเมนูข้อมูล → Import → เลือก ${outputPath}`)
}

main().catch((err) => {
  console.error('แปลง CSV ล้มเหลว:', err instanceof Error ? err.message : err)
  process.exit(1)
})
