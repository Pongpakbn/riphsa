// Server Action "ค้นออนไลน์" — เรียก Gemini แปลคำ/วลีไทย → ภาษาเป้าหมาย (lookup สำหรับตอนคุยจริง)
// 'use server' → รันฝั่ง server เท่านั้น (key ไม่รั่วไป browser); read-only ไม่แตะ DB → แยกจาก lib/db/actions.ts
// เมื่อผู้ใช้กดบันทึก จะวนกลับไปใช้ upsertSentence/upsertVocab เดิม (ดู components/lookup/OnlineLookup.tsx)

'use server'

import { LANGUAGES, LANG_BY_CODE } from '@/lib/languages'
import { assertAuthed } from '@/lib/auth-guard'
import { checkGeminiBudget } from '@/lib/gemini-rate-limit'
import { callGemini, callGeminiTts } from '@/lib/gemini-client'
import { clamp } from '@/lib/utils'
import { getT } from '@/lib/i18n/server'
import type { TFunction } from '@/lib/i18n'
import {
  buildChatSystemPrompt,
  coerceChatReply,
  isChatLevel,
  isChatScenario,
  sanitizeHistory,
  toGeminiContents,
  buildChatHintPrompt,
  withOpenerIfNeeded,
  coerceChatHints,
  type ChatHint,
  type ChatLevel,
  type ChatReply,
  type ChatScenarioId,
} from '@/lib/chat'

// ---- รูปร่างผลลัพธ์ (ส่งกลับ client เพื่อ render + ใช้ตอน save) ----

type LookupExample = {
  text: string // ประโยคตัวอย่างในภาษาเป้าหมาย
  reading: string // คำอ่าน/โรมาจิ (zh/ja/ko); "" สำหรับภาษาละติน
  thai: string // คำแปลไทยของประโยคตัวอย่าง
}

type LookupSense = {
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

const ALLOWED_LANGS = new Set(LANGUAGES.map((l) => l.code))

// ขนาดสูงสุดของ input/output (clamp ก่อนใช้/คืน — กัน payload ผิดปกติ)
// query 1000 = รับถึงระดับ "ย่อหน้าสั้น/เนื้อเพลง 1 ท่อน" ไม่ใช่แค่คำ-ประโยคเดียว
//   (เดิม 200 ตัดทิ้งเงียบ ๆ ตอน 201 ขึ้นไป → ผู้ใช้เห็น "แปลไม่ครบ" โดยไม่รู้ว่าโดนตัดเอง)
// translation 2000 = เพดานเดียวกับ thai/exampleText — ผลแปลของ query ยาวไม่โดนตัดท้าย
//   (กัน abuse ยังพึ่ง budget limiter ต่อผู้ใช้ + assertAuthed ไม่ใช่ความสั้นของ input)
const LIMIT = {
  query: 1000,
  translation: 2000,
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
- Idioms, slang, and fixed expressions count as a meaning of their own — e.g. "tomato, tomato" (= same thing either way, a trivial difference), "น้ำขึ้นให้รีบตัก". Return the idiomatic sense with pos "phrase" and a contextNote saying it is an expression; include the literal meaning as a separate sense only if the words also work as an ordinary word/phrase. This applies even when the query is already in the target language or is English slang, not Thai.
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

// ตรวจสิทธิ์แบบไม่ throw — ไฟล์นี้มี convention "คืน { error }" (client บางตัวไม่ได้ catch)
// ข้อความ error ตามภาษา UI ของผู้ใช้ (อ่าน cookie ผ่าน getT) — contract { error: string } คงเดิม
async function authError(t: TFunction): Promise<string | null> {
  try {
    await assertAuthed()
    return null
  } catch {
    return t('errors.sessionExpired')
  }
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
  const { t } = await getT()
  // 1. validate input
  const q = String(query ?? '').trim().slice(0, LIMIT.query)
  if (!q) return { error: t('errors.emptyQuery') }
  const code = String(langCode ?? '')
  if (!ALLOWED_LANGS.has(code)) return { error: t('errors.invalidLang') }
  const m: 'word' | 'sentence' = mode === 'word' ? 'word' : 'sentence'

  // 2. rate limit ฝั่ง server (บังคับจริง — cap ฝั่ง client ลบ localStorage ก็ข้ามได้)
  //    วางก่อนตรวจสิทธิ์: คนยิงรัวๆ โดยไม่ auth ก็เผา window ของตัวเอง ไม่เข้าใกล้ Gemini
  const limit = await checkGeminiBudget(t)
  if (!limit.ok) return { error: limit.message }

  // 3. ตรวจสิทธิ์ (คืน error ไม่ throw)
  const auth = await authError(t)
  if (auth) return { error: auth }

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

  // 4. เรียก Gemini + coerce
  // ลองซ้ำ 1 ครั้งเมื่อ Gemini ค้าง/503 (ปัญหาฝั่ง Google ที่วัดเจอ — ดู GeminiCallOpts)
  const out = await callGemini(body, 'errors.blockedLookup', t, { retries: 1 })
  if ('error' in out) return out
  return coerceResult(out.data, q)
}

// ============================================================================
// "พูดอีกแบบ" (rephrase) — รับประโยคในภาษาเป้าหมาย + ความหมายไทย → เสนอแบบอื่นที่เป็นธรรมชาติ
// ตอบโจทย์ "สื่อได้ถูกต้อง/เป็นธรรมชาติ" ของ reference tool (รวมทั้ง naturalize + alternatives)
// read-only ไม่แตะ DB — ตอนบันทึกวนกลับไปใช้ upsertSentence เดิม (ดู components/lookup/RephraseDialog.tsx)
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
  const { t } = await getT()
  const src = String(text ?? '').trim().slice(0, LIMIT.exampleText) // ข้อความต้นทาง (ตั้งชื่อเกิน t มือ translator)
  if (!src) return { error: t('errors.emptySentence') }
  const code = String(langCode ?? '')
  if (!ALLOWED_LANGS.has(code)) return { error: t('errors.invalidLang') }

  // rate limit ฝั่ง server — งบร่วมกับ lookupOnline (ต่อ IP)
  const limit = await checkGeminiBudget(t)
  if (!limit.ok) return { error: limit.message }

  const auth = await authError(t)
  if (auth) return { error: auth }

  const lang = LANG_BY_CODE[code]
  const body = {
    systemInstruction: { parts: [{ text: REPHRASE_SYSTEM_PROMPT }] },
    contents: [{ role: 'user', parts: [{ text: rephraseUserPrompt(lang.label, code, src, String(thai ?? '').slice(0, LIMIT.thai)) }] }],
    generationConfig: {
      temperature: 0.5,
      maxOutputTokens: 1024,
      responseMimeType: 'application/json',
      responseSchema: REPHRASE_SCHEMA,
    },
  }

  const out = await callGemini(body, 'errors.blockedRephrase', t, { retries: 1 })
  if ('error' in out) return out
  return coerceRephrase(out.data, src)
}

// ============================================================================
// "คุยกับ AI" (chat) — คู่ฝึกสนทนาในภาษาเป้าหมาย ตอบพร้อมคำแปลไทย/คำอ่าน และแก้ประโยคล่าสุดของผู้ใช้
// ไม่เก็บประวัติ: client ส่งบทสนทนาทั้งก้อนมาทุกรอบ → sanitize/ตัดทอนด้วย lib/chat.ts ก่อนใช้เสมอ
// read-only ไม่แตะ DB — งบ rate limit ร่วมกับ lookup/rephrase (1 ข้อความ = 1 ครั้ง)
// ============================================================================

const CHAT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    reply: { type: 'STRING', description: 'Your conversational reply in the target language. 1–3 short, natural spoken sentences, usually ending with a question to keep the conversation going.' },
    reading: {
      type: 'STRING',
      // รูปแบบเดียวทั้งประโยค — ตอนเทสโมเดลเคยคืน romaji แทรกทีละคำ "かしこまりました (kashikomarimashita) アイス…" อ่านยาก
      description:
        'Pronunciation guide for the WHOLE "reply", in one consistent format — never annotate word by word. Japanese: the full reply in kana, then a space and the full romaji in parentheses, e.g. "いらっしゃいませ！なにをのみますか？ (Irasshaimase! Nani o nomimasu ka?)". Chinese: full Hanyu Pinyin with tone marks. Korean: full Revised Romanization. Empty string for Latin-script languages.',
    },
    // กฎห้ามคำลงท้ายต้องอยู่ใน schema ด้วย — อยู่แค่ใน system prompt แล้วบทพนักงานร้านยังใส่ ค่ะ/คะ (เทสจริง)
    thai: {
      type: 'STRING',
      description:
        'Natural spoken Thai rendering of the MEANING of "reply" — how a Thai person would really say it in this situation, not a word-for-word translation. Gender-neutral: NEVER use the particles ครับ, ค่ะ, คะ, นะคะ, จ้ะ — even when playing a staff/service role.',
    },
    correction: {
      type: 'STRING',
      // เทสจริง: เขียน "ONLY if mistake" ขึ้นก่อน → พิมพ์ไทย "ขอเมนูหน่อย" แล้วโมเดลคืนว่าง → เอากรณีไทยขึ้นก่อนและบังคับ
      description: "If the learner's LAST message contains Thai: ALWAYS the way to say it in the target language (never empty). Otherwise ONLY if it has a real mistake or is clearly unnatural: the message rewritten correctly as a native speaker would say it. Empty string if a target-language message was already correct — no stylistic alternatives.",
    },
    correctionNote: { type: 'STRING', description: 'Very short explanation of what was changed and why, written in Thai language only, with no ครับ/ค่ะ particles. Empty string if "correction" is empty.' },
    correctionThai: { type: 'STRING', description: 'Natural spoken Thai rendering of the meaning of "correction", gender-neutral with no ครับ/ค่ะ particles. Empty string if "correction" is empty.' },
  },
  required: ['reply', 'reading', 'thai', 'correction', 'correctionNote', 'correctionThai'],
} as const

export async function chatReply(
  history: unknown,
  langCode: string,
  scenario: string = 'free',
  level: string = 'intermediate',
): Promise<ChatReply | { error: string }> {
  const { t } = await getT()
  const code = String(langCode ?? '')
  if (!ALLOWED_LANGS.has(code)) return { error: t('errors.invalidLang') }
  // id แปลก → ค่าเริ่มต้น (ไม่ error — สถานการณ์/ระดับเป็นแค่การปรับบท ไม่ใช่ข้อมูลสำคัญ)
  const sc: ChatScenarioId = isChatScenario(scenario) ? scenario : 'free'
  const lv: ChatLevel = isChatLevel(level) ? level : 'intermediate'
  const turns = sanitizeHistory(history)
  // รอบสุดท้ายต้องเป็นของผู้ใช้ (หรือว่าง = ให้ AI เปิดบท) — กัน client ส่งให้ AI พูดต่อตัวเองเผาโควต้า
  if (turns.length > 0 && turns[turns.length - 1].role !== 'user') return { error: t('errors.emptyChatMessage') }

  const limit = await checkGeminiBudget(t)
  if (!limit.ok) return { error: limit.message }

  const auth = await authError(t)
  if (auth) return { error: auth }

  const lang = LANG_BY_CODE[code]
  const body = {
    systemInstruction: { parts: [{ text: buildChatSystemPrompt(lang.label, code, sc, lv) }] },
    contents: toGeminiContents(turns),
    generationConfig: {
      temperature: 0.8,
      maxOutputTokens: 1024,
      responseMimeType: 'application/json',
      responseSchema: CHAT_SCHEMA,
    },
  }

  // แชทต้องลื่น: timeout 12 วิ + ลองซ้ำ 1 ครั้งเมื่อ Gemini ค้าง/503 (แย่สุด ~24 วิ แต่ส่วนใหญ่กู้ได้ในรอบสอง)
  const out = await callGemini(body, 'errors.blockedChat', t, { timeoutMs: 12_000, retries: 1 })
  if ('error' in out) return out
  const lastUser = turns.length > 0 ? turns[turns.length - 1].text : ''
  return coerceChatReply(out.data, lastUser) ?? { error: t('errors.noResult') }
}

// ---- บอกใบ้ในแชท: "จะพูดอะไรต่อดี" — คืน 3 ประโยคที่ผู้เรียนพูดตอบได้ ----
// งบ rate limit เดียวกับ chatReply (1 ครั้งที่กด = 1 ครั้ง) ไม่แตะ DB

const CHAT_HINT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    hints: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          text: { type: 'STRING', description: 'A short natural spoken sentence the learner could say next, in the target language.' },
          reading: { type: 'STRING', description: 'Pronunciation guide for the whole sentence (pinyin / kana + romaji / Revised Romanization); empty for Latin-script languages.' },
          thai: { type: 'STRING', description: 'Natural spoken Thai meaning, gender-neutral: NEVER use ครับ, ค่ะ, คะ, นะคะ, จ้ะ.' },
        },
        required: ['text', 'reading', 'thai'],
      },
    },
  },
  required: ['hints'],
} as const

export async function chatHint(
  history: unknown,
  langCode: string,
  scenario: string = 'free',
  level: string = 'intermediate',
): Promise<{ hints: ChatHint[] } | { error: string }> {
  const { t } = await getT()
  const code = String(langCode ?? '')
  if (!ALLOWED_LANGS.has(code)) return { error: t('errors.invalidLang') }
  const sc: ChatScenarioId = isChatScenario(scenario) ? scenario : 'free'
  const lv: ChatLevel = isChatLevel(level) ? level : 'intermediate'
  const turns = sanitizeHistory(history, { keepLeadingAi: true })
  // ใบ้มีความหมายก็ต่อเมื่อคู่สนทนา (AI) เพิ่งพูดไว้ — ว่าง/ผู้ใช้พูดล่าสุด = ไม่มีอะไรให้ตอบ กันเผาโควต้า
  if (turns.length === 0 || turns[turns.length - 1].role !== 'ai') return { error: t('errors.emptyChatMessage') }

  const limit = await checkGeminiBudget(t)
  if (!limit.ok) return { error: limit.message }

  const auth = await authError(t)
  if (auth) return { error: auth }

  const lang = LANG_BY_CODE[code]
  const body = {
    systemInstruction: { parts: [{ text: buildChatHintPrompt(lang.label, code, sc, lv) }] },
    contents: toGeminiContents(withOpenerIfNeeded(turns)),
    generationConfig: {
      temperature: 0.8,
      maxOutputTokens: 768,
      responseMimeType: 'application/json',
      responseSchema: CHAT_HINT_SCHEMA,
    },
  }
  const out = await callGemini(body, 'errors.blockedChat', t, { timeoutMs: 12_000, retries: 1 })
  if ('error' in out) return out
  const hints = coerceChatHints(out.data)
  return hints.length > 0 ? { hints } : { error: t('errors.noResult') }
}

// ============================================================================
// "เสียง AI สมจริง" — อ่านข้อความภาษาเป้าหมายด้วย Gemini TTS (callGeminiTts) คืน WAV base64
// ใช้ในหน้าแชท (เปิด/ปิดได้) — นับงบ rate limit ร่วมกับ action อื่น (1 เสียง = 1 ครั้ง)
// client cache ผลไว้ในหน่วยความจำ (lib/use-ai-voice.ts) — กดฟังข้อความเดิมซ้ำไม่เรียกซ้ำ
// ============================================================================

const TTS_VOICES = { male: 'Charon', female: 'Kore' } as const // prebuilt voices ของ Gemini TTS
const TTS_STYLE = 'Speak naturally and clearly, like a friendly native speaker, at a slightly slower pace for a language learner.'
const TTS_MAX_CHARS = 1500

export async function speakRealistic(text: string, langCode: string, gender?: string): Promise<{ audio: string } | { error: string; rateLimited?: boolean }> {
  const { t } = await getT()
  const src = String(text ?? '').trim().slice(0, TTS_MAX_CHARS)
  if (!src) return { error: t('errors.emptySentence') }
  const code = String(langCode ?? '')
  if (!ALLOWED_LANGS.has(code)) return { error: t('errors.invalidLang') }

  const limit = await checkGeminiBudget(t)
  if (!limit.ok) return { error: limit.message, rateLimited: true }

  const auth = await authError(t)
  if (auth) return { error: auth }

  return callGeminiTts(src, TTS_VOICES[gender === 'female' ? 'female' : 'male'], TTS_STYLE, t)
}
