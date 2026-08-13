// Server Action "ค้นออนไลน์" — เรียก Gemini แปลคำ/วลีไทย → ภาษาเป้าหมาย (lookup สำหรับตอนคุยจริง)
// 'use server' → รันฝั่ง server เท่านั้น (key ไม่รั่วไป browser); read-only ไม่แตะ DB → แยกจาก lib/db/actions.ts
// เมื่อผู้ใช้กดบันทึก จะวนกลับไปใช้ upsertSentence/upsertVocab เดิม (ดู components/OnlineLookup.tsx)

'use server'

import { LANGUAGES, LANG_BY_CODE } from '@/lib/languages'

// ---- รูปร่างผลลัพธ์ (ส่งกลับ client เพื่อ render + ใช้ตอน save) ----

export type LookupExample = {
  text: string // ประโยคตัวอย่างในภาษาเป้าหมาย
  reading: string // คำอ่าน/โรมาจิ (zh/ja/ko); "" สำหรับภาษาละติน
  thai: string // คำแปลไทยของประโยคตัวอย่าง
}

export type LookupSense = {
  translation: string // คำ/วลีแปลของ sense นี้
  reading: string // pinyin/furigana/โรมาจิ; "" สำหรับละติน
  pos: string // ชนิดคำ (n./v./...); "" ถ้า query เป็นประโยค
  thai: string // ความหมายไทยของ sense นี้
  contextNote: string // คำอธิบาย context สั้น เช่น "money/bank" / "leave belongings"; "" ได้
  examples: LookupExample[] // 1–2 ตัวอย่างของ sense นี้
}

export type LookupResult = {
  query: string // echo คำที่ค้น (ใช้ตอน cache key/display)
  senses: LookupSense[] // mode word: 1–3 senses (มากถ้าคำมีหลายความหมาย); mode sentence: ยาว 1 เสมอ
}

// ---- const ----

const MODEL = 'gemini-3.1-flash-lite' // free-tier flash-lite ตัวเล็ก/เร็ว (bench เร็วสุดในกลุ่มที่ใช้ได้)
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`
const TIMEOUT_MS = 20_000

const ALLOWED_LANGS = new Set(LANGUAGES.map((l) => l.code))

// ขนาดสูงสุดของแต่ละ field ในผลลัพธ์ (clamp ก่อนคืน — กัน payload ผิดปกติ)
const LIMIT = {
  query: 200,
  translation: 200,
  reading: 600,
  pos: 50,
  thai: 2000,
  contextNote: 200,
  exampleText: 2000,
  maxSenses: 3,
  maxExamplesPerSense: 2,
}

// ---- responseSchema (UPPERCASE type ตาม docs; senses 1–3, examples 1–2/sense) ----
const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    senses: {
      type: 'ARRAY',
      minItems: 1,
      maxItems: 3,
      items: {
        type: 'OBJECT',
        properties: {
          translation: { type: 'STRING', description: 'The translation for THIS sense of the Thai term.' },
          reading: {
            type: 'STRING',
            description:
              'Pronunciation guide. Chinese: Hanyu Pinyin with tone marks (e.g. "nǐ hǎo"). Japanese: kana + romaji (e.g. "わたしは / watashi wa"). Korean: Revised Romanization (e.g. "annyeonghaseyo"). Empty string for Latin-script languages.',
          },
          pos: { type: 'STRING', description: 'Part of speech abbreviation: n., v., adj., adv., prep., conj., phrase, sentence. Empty string if the query is a full sentence.' },
          thai: { type: 'STRING', description: 'Concise Thai meaning/gloss for THIS sense.' },
          contextNote: { type: 'STRING', description: 'Short note (Thai or English) explaining WHEN to use this sense, e.g. "เงินฝากธนาคาร", "ฝากของไว้". Empty string if the term has only one obvious meaning.' },
          examples: {
            type: 'ARRAY',
            minItems: 1,
            maxItems: 2,
            items: {
              type: 'OBJECT',
              properties: {
                text: { type: 'STRING', description: 'A natural, spoken-style example sentence in the target language that demonstrates THIS sense.' },
                reading: { type: 'STRING', description: 'Same pronunciation rule as the top-level reading; empty for Latin scripts.' },
                thai: { type: 'STRING', description: 'Accurate Thai translation of this example sentence.' },
              },
              required: ['text', 'reading', 'thai'],
            },
          },
        },
        required: ['translation', 'reading', 'pos', 'thai', 'contextNote', 'examples'],
      },
    },
  },
  required: ['senses'],
} as const

const SYSTEM_PROMPT = `You are the translation engine for "RiPhSa", a vocabulary app for Thai people learning foreign languages. The user is mid-conversation and just looked up a Thai term because they don't know how to say it in the target language. They need something they can say RIGHT NOW.

Rules:
- Use everyday spoken register, not overly formal.
- "senses": if the Thai term has GENUINELY DISTINCT meanings in this language, return one entry per meaning (up to 3); if it has one obvious meaning, return exactly 1 sense.
- Each sense:
  - "translation": the best equivalent for THAT meaning (a word, a short phrase, or a short sentence).
  - "thai": a concise Thai gloss for that meaning (you may refine the user's wording).
  - "pos": part of speech abbreviation; empty string if the query is a full sentence.
  - "contextNote": a short note (Thai ok) explaining WHEN to use this sense, e.g. "เงินฝากธนาคาร" vs "ฝากของไว้". Empty string if only one sense.
  - "reading": Hanyu Pinyin WITH tone marks (zh); kana + romaji (ja); Revised Romanization (ko); empty string for all Latin-script languages.
  - "examples": 1–2 short, natural sentences demonstrating THIS sense, each with accurate Thai translation and the same reading rule.
- No markdown, no quotes, no commentary. Output must match the JSON schema exactly.`

function userPrompt(label: string, code: string, query: string, mode: 'word' | 'sentence'): string {
  const modeHint =
    mode === 'word'
      ? 'word/phrase lookup — list every genuinely distinct meaning as its own sense; fill "pos".'
      : 'sentence/phrase lookup — the query is a full sentence with clear context; return exactly ONE sense translating it naturally; "pos" can be empty.'
  return `Target language: ${label} (${code})\nThai query: "${query}"\nMode: ${modeHint}`
}

// ---- helpers ----
function clamp(v: unknown, max: number): string {
  return String(v ?? '').slice(0, max)
}

// แปลง raw JSON ที่ parse ได้ → LookupResult ที่สะอาด (clamp + coerce + ตัด senses/examples เกิน)
// queryOrigin = คำที่ค้น (echo กลับเก็บใน LookupResult.query)
function coerceResult(raw: unknown, queryOrigin: string): LookupResult {
  const o = (raw ?? {}) as Record<string, unknown>
  const rawSenses = Array.isArray(o.senses) ? (o.senses as unknown[]) : []
  const senses: LookupSense[] = rawSenses
    .map((s) => {
      const x = (s ?? {}) as Record<string, unknown>
      const examples: LookupExample[] = Array.isArray(x.examples)
        ? (x.examples as unknown[])
            .map((ex) => {
              const e = (ex ?? {}) as Record<string, unknown>
              return {
                text: clamp(e.text, LIMIT.exampleText).trim(),
                reading: clamp(e.reading, LIMIT.reading).trim(),
                thai: clamp(e.thai, LIMIT.thai).trim(),
              }
            })
            .filter((e) => e.text.length > 0)
            .slice(0, LIMIT.maxExamplesPerSense)
        : []
      return {
        translation: clamp(x.translation, LIMIT.translation).trim(),
        reading: clamp(x.reading, LIMIT.reading).trim(),
        pos: clamp(x.pos, LIMIT.pos).trim(),
        thai: clamp(x.thai, LIMIT.thai).trim(),
        contextNote: clamp(x.contextNote, LIMIT.contextNote).trim(),
        examples,
      }
    })
    .filter((s) => s.translation.length > 0)
    .slice(0, LIMIT.maxSenses)
  return { query: queryOrigin, senses }
}

// ---- main: Server Action ----
// คืน LookupResult หรือ { error } (ไม่ throw) เพื่อให้ client try/catch ง่าย
export async function lookupOnline(
  query: string,
  langCode: string,
  mode: 'word' | 'sentence',
): Promise<LookupResult | { error: string }> {
  // 1. validate input
  const q = String(query ?? '').trim().slice(0, LIMIT.query)
  if (!q) return { error: 'กรุณาพิมพ์คำที่ต้องการค้น' }
  const code = String(langCode ?? '')
  if (!ALLOWED_LANGS.has(code)) return { error: 'ภาษาไม่ถูกต้อง' }
  const m: 'word' | 'sentence' = mode === 'word' ? 'word' : 'sentence'

  // 2. env guard
  const key = process.env.GEMINI_API_KEY
  if (!key) return { error: 'ยังไม่ได้ตั้งค่าคีย์ Gemini (GEMINI_API_KEY) — ดูใน .env.example' }

  const lang = LANG_BY_CODE[code]

  // 3. build body
  const body = {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt(lang.label, code, q, m) }] }],
    generationConfig: {
      temperature: 0.3,
      maxOutputTokens: 1024,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
    },
  }

  // 4. fetch + timeout (AbortController ฝั่ง server เป็น hang-guard)
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    })
  } catch {
    return { error: 'การเชื่อมต่อ Gemini ไม่สำเร็จ (เน็ต/หมดเวลา) — ลองอีกครั้ง' }
  } finally {
    clearTimeout(timer)
  }

  // 5. map HTTP errors → ข้อความไทย
  if (res.status === 429) return { error: 'เกินโควต้า Gemini ช้าๆ หน่อยแล้วลองใหม่ (รอสักครู่)' }
  if (res.status === 401 || res.status === 403) return { error: 'คีย์ Gemini ไม่ถูกต้อง — ตรวจ GEMINI_API_KEY' }
  if (!res.ok) return { error: `เซิร์ฟเวอร์ Gemini ตอบ HTTP ${res.status}` }

  // 6. parse response
  let json: unknown
  try {
    json = await res.json()
  } catch {
    return { error: 'รูปแบบผลลัพธ์จาก Gemini ไม่ถูกต้อง — ลองใหม่' }
  }

  const data = json as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>
    promptFeedback?: { blockReason?: string }
  }

  // safety block
  if (data.promptFeedback?.blockReason) return { error: 'คำค้นนี้ไม่สามารถแปลได้ — ลองเปลี่ยนถ้อยคำ' }
  const finishReason = data.candidates?.[0]?.finishReason
  if (finishReason === 'SAFETY' || finishReason === 'RECITATION' || finishReason === 'PROHIBITED_CONTENT') {
    return { error: 'คำค้นนี้ไม่สามารถแปลได้ — ลองเปลี่ยนถ้อยคำ' }
  }

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text
  if (!text) return { error: 'Gemini ไม่คืนผลลัพธ์ — ลองใหม่อีกครั้ง' }

  // 7. parse JSON text + coerce
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { error: 'รูปแบบผลลัพธ์ไม่ถูกต้อง — ลองใหม่อีกครั้ง' }
  }

  return coerceResult(parsed, q)
}

// ============================================================================
// "พูดอีกแบบ" (rephrase) — รับประโยคในภาษาเป้าหมาย + ความหมายไทย → เสนอแบบอื่นที่เป็นธรรมชาติ
// ตอบโจทย์ "สื่อได้ถูกต้อง/เป็นธรรมชาติ" ของ reference tool (รวมทั้ง naturalize + alternatives)
// read-only ไม่แตะ DB — ตอนบันทึกวนกลับไปใช้ upsertSentence เดิม (ดู components/RephraseDialog.tsx)
// ============================================================================

export type RephraseAlt = {
  text: string // ประโยคแบบอื่นในภาษาเป้าหมาย
  reading: string // pinyin/kana+romaji/Revised Romanization; "" สำหรับละติน
  thai: string // คำแปลไทยของแบบนี้ (อาจต่างจากต้นฉบับเล็กน้อยตามน้ำเสียง)
  tone: string // ป้ายสั้น: natural | polite | casual | concise | formal
  note: string // โน้ตสั้นภาษาไทย อธิบายน้ำเสียง/เมื่อไรใช้; "" ได้
}

export type RephraseResult = { query: string; alts: RephraseAlt[] }

const REPHRASE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    alts: {
      type: 'ARRAY',
      minItems: 2,
      maxItems: 4,
      items: {
        type: 'OBJECT',
        properties: {
          text: { type: 'STRING', description: 'An alternative way to say the same thing in the target language. Everyday spoken register.' },
          reading: {
            type: 'STRING',
            description:
              'Pronunciation guide. Chinese: Hanyu Pinyin with tone marks. Japanese: kana + romaji. Korean: Revised Romanization. Empty string for Latin-script languages.',
          },
          thai: { type: 'STRING', description: 'Accurate Thai translation of THIS alternative (may differ slightly from the original to reflect nuance).' },
          tone: { type: 'STRING', description: 'One short label describing this version: natural | polite | casual | concise | formal.' },
          note: { type: 'STRING', description: 'Short Thai note explaining the nuance or when to use this version. Empty string if obvious.' },
        },
        required: ['text', 'reading', 'thai', 'tone', 'note'],
      },
    },
  },
  required: ['alts'],
} as const

const REPHRASE_SYSTEM_PROMPT = `You are the phrasing engine for "RiPhSa", a phrasebook app for Thai speakers learning foreign languages. The user has a target-language sentence (with its Thai meaning) and wants OTHER natural ways to say the same thing.

Rules:
- Return 2–4 alternatives that mean the same thing, varying by naturalness/tone — e.g. a natural spoken version, a more polite version, a casual version, or a more concise version. Do NOT merely repeat the original.
- "text": the alternative sentence in the target language, everyday spoken register (not textbook-stiff).
- "thai": accurate Thai translation of THAT alternative.
- "tone": one short label — natural | polite | casual | concise | formal.
- "note": a short Thai note on the nuance or when to use it. Empty string if obvious.
- "reading": Hanyu Pinyin WITH tone marks (zh); kana + romaji (ja); Revised Romanization (ko); empty string for all Latin-script languages.
- No markdown, no commentary. Output must match the JSON schema exactly.`

function rephraseUserPrompt(label: string, code: string, text: string, thai: string): string {
  return `Target language: ${label} (${code})\nOriginal sentence: "${text}"\nIts Thai meaning: "${thai}"\nGive 2–4 natural alternative ways to say the same thing.`
}

function coerceRephrase(raw: unknown, queryOrigin: string): RephraseResult {
  const o = (raw ?? {}) as Record<string, unknown>
  const rawAlts = Array.isArray(o.alts) ? (o.alts as unknown[]) : []
  const alts: RephraseAlt[] = rawAlts
    .map((a) => {
      const x = (a ?? {}) as Record<string, unknown>
      return {
        text: clamp(x.text, LIMIT.exampleText).trim(),
        reading: clamp(x.reading, LIMIT.reading).trim(),
        thai: clamp(x.thai, LIMIT.thai).trim(),
        tone: clamp(x.tone, 30).trim(),
        note: clamp(x.note, LIMIT.contextNote).trim(),
      }
    })
    .filter((a) => a.text.length > 0)
    .slice(0, 4)
  return { query: queryOrigin, alts }
}

export async function rephrase(
  text: string,
  thai: string,
  langCode: string,
): Promise<RephraseResult | { error: string }> {
  const t = String(text ?? '').trim().slice(0, LIMIT.exampleText)
  if (!t) return { error: 'ไม่มีประโยคให้ปรับ' }
  const code = String(langCode ?? '')
  if (!ALLOWED_LANGS.has(code)) return { error: 'ภาษาไม่ถูกต้อง' }

  const key = process.env.GEMINI_API_KEY
  if (!key) return { error: 'ยังไม่ได้ตั้งค่าคีย์ Gemini (GEMINI_API_KEY) — ดูใน .env.example' }

  const lang = LANG_BY_CODE[code]
  const body = {
    systemInstruction: { parts: [{ text: REPHRASE_SYSTEM_PROMPT }] },
    contents: [{ role: 'user', parts: [{ text: rephraseUserPrompt(lang.label, code, t, String(thai ?? '')) }] }],
    generationConfig: {
      temperature: 0.5,
      maxOutputTokens: 1024,
      responseMimeType: 'application/json',
      responseSchema: REPHRASE_SCHEMA,
    },
  }

  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    })
  } catch {
    return { error: 'การเชื่อมต่อ Gemini ไม่สำเร็จ (เน็ต/หมดเวลา) — ลองอีกครั้ง' }
  } finally {
    clearTimeout(timer)
  }

  if (res.status === 429) return { error: 'เกินโควต้า Gemini ช้าๆ หน่อยแล้วลองใหม่ (รอสักครู่)' }
  if (res.status === 401 || res.status === 403) return { error: 'คีย์ Gemini ไม่ถูกต้อง — ตรวจ GEMINI_API_KEY' }
  if (!res.ok) return { error: `เซิร์ฟเวอร์ Gemini ตอบ HTTP ${res.status}` }

  let json: unknown
  try {
    json = await res.json()
  } catch {
    return { error: 'รูปแบบผลลัพธ์จาก Gemini ไม่ถูกต้อง — ลองใหม่' }
  }

  const data = json as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>
    promptFeedback?: { blockReason?: string }
  }
  if (data.promptFeedback?.blockReason) return { error: 'ประโยคนี้ไม่สามารถปรับได้ — ลองเปลี่ยนถ้อยคำ' }
  const finishReason = data.candidates?.[0]?.finishReason
  if (finishReason === 'SAFETY' || finishReason === 'RECITATION' || finishReason === 'PROHIBITED_CONTENT') {
    return { error: 'ประโยคนี้ไม่สามารถปรับได้ — ลองเปลี่ยนถ้อยคำ' }
  }
  const out = data.candidates?.[0]?.content?.parts?.[0]?.text
  if (!out) return { error: 'Gemini ไม่คืนผลลัพธ์ — ลองใหม่อีกครั้ง' }

  let parsed: unknown
  try {
    parsed = JSON.parse(out)
  } catch {
    return { error: 'รูปแบบผลลัพธ์ไม่ถูกต้อง — ลองใหม่อีกครั้ง' }

  }

  return coerceRephrase(parsed, t)
}
