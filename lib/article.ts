// บทความอ่านรายวัน — logic ล้วน (หมุนหัวข้อตามวันที่, prompt, schema, coerce ผลลัพธ์)
// แยกจาก action เพื่อให้ import ใน vitest ได้
// (ไฟล์นี้ห้ามมี 'use server' / server-only / next/* / DB — เหมือน lib/db/validate.ts)
// ส่วนที่แตะ server จริง (auth/budget/DB/Gemini) อยู่ที่ lib/article-actions.ts

import type { Article, ArticleKeyVocab, ArticleTurn } from '@/lib/types'
import type { TKey } from '@/lib/i18n'
import { clamp } from '@/lib/utils'

// ---- ค่าคงที่ ----

export const ARTICLE_LEVEL = 'easy' // ระดับเดียวก่อน — easy = CEFR A2–B1

// ภาษาที่เปิดบทความอ่านรายวัน (whitelist นี้คือตัวตรวจ lang ที่ส่งมาจาก client ด้วย)
// reading = ช่วยอ่านของ keyVocab ภาษานั้น — ภาษาโรมันไม่ต้องมี (เก็บสตริงว่าง)
export type ArticleReadingAid = 'romaji' | 'pinyin' | 'romanization'
export const ARTICLE_LANG_META: Record<string, { name: string; reading?: ArticleReadingAid }> = {
  en: { name: 'English' },
  ja: { name: 'Japanese', reading: 'romaji' },
  ko: { name: 'Korean', reading: 'romanization' },
  zh: { name: 'Mandarin Chinese', reading: 'pinyin' },
  id: { name: 'Indonesian' },
  de: { name: 'German' },
}

export function isArticleLang(lang: string): boolean {
  // hasOwn ไม่ใช่ `in` — `in` ไล่ prototype ด้วย ('constructor'/'toString'/'__proto__' จะผ่าน)
  return Object.hasOwn(ARTICLE_LANG_META, lang)
}

// id = `${date}-${level}` เช่น "2026-09-02-easy" — ตัวคั่น "-" เพราะ assertKey ห้าม ":"
export function articleIdFor(date: string, level: string): string {
  return `${date}-${level}`
}

// วันที่ปัจจุบันเป็นข้อความ "YYYY-MM-DD" ตามเวลา Asia/Bangkok (ไทยไม่มี DST → +7 ตรงๆ)
// คำนวณฝั่ง server เสมอ — ไม่เชื่อเวลาจาก client
export function todayBangkok(now: Date = new Date()): string {
  return new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10)
}

// ---- หมุนประเภท/หัวข้อตามวันที่ (deterministic — วันเดียวกันได้ประเภทเดิมเสมอ) ----

export const ARTICLE_TYPES = [
  { id: 'news', hint: 'a short news-style report about a fictional but realistic everyday event' },
  { id: 'story', hint: 'a short story with a small beginning-middle-end arc about ordinary people' },
  { id: 'dialogue', hint: 'an interview or friendly conversation between two or three named speakers, structured as alternating turns' },
  { id: 'howto', hint: 'a practical how-to guide with simple numbered advice' },
] as const

export type ArticleTypeInfo = (typeof ARTICLE_TYPES)[number]

// map id → คีย์ป้ายใน dictionary (article.type*) — ให้ UI แปลตามภาษาที่เลือก (เดิม label ฝังไทยล้วนตายตัว)
export const ARTICLE_TYPE_LABEL_KEY: Record<string, TKey> = {
  news: 'article.typeNews',
  story: 'article.typeStory',
  dialogue: 'article.typeDialogue',
  howto: 'article.typeHowto',
}

// หมุนตามวันในสัปดาห์ (0=อาทิตย์) — สัปดาห์ละ 4 ประเภท วนซ้ำทุก 4 วัน
export function articleTypeForDate(date: string): ArticleTypeInfo {
  const d = new Date(`${date}T00:00:00Z`) // parse เป็น UTC ให้ deterministic ไม่ dependent timezone เครื่อง
  const dow = Number.isNaN(d.getTime()) ? 0 : d.getUTCDay()
  return ARTICLE_TYPES[dow % ARTICLE_TYPES.length]!
}

// หัวข้อ evergreen — จุดตั้งต้นของแต่ละวัน (โมเดลเลือก "มุม" เฉพาะในหัวข้อเอง + เลี่ยงเรื่องเก่าจาก anti-dup)
export const TOPIC_POOL = [
  'Travel', 'Food & cooking', 'Technology', 'Sports', 'Work life', 'Environment',
  'Health', 'Music', 'Movies', 'Animals', 'City life', 'Festivals',
  'Shopping', 'Transportation', 'Education', 'Friendship', 'Weather', 'Money & saving',
  'Hobbies', 'Science', 'Family', 'Books', 'Games', 'Weekend plans',
] as const

// หมุนตามวันที่ในปี — pool 24 หัวข้อ = วนครบรอบทุก 24 วัน
export function topicForDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return TOPIC_POOL[0]!
  const start = Date.UTC(d.getUTCFullYear(), 0, 0)
  const dayOfYear = Math.floor((d.getTime() - start) / 86_400_000)
  return TOPIC_POOL[((dayOfYear % TOPIC_POOL.length) + TOPIC_POOL.length) % TOPIC_POOL.length]!
}

// ---- prompt บทความ (สร้างตามภาษา — เคยเป็นค่าคงที่ตอนบทความยังเป็น en เท่านั้น) ----

// กติกาคำอ่านของ keyVocab ต่อภาษา — ภาษาอักษรละตินไม่ต้องมี (สั่งให้คืน "" เสมอ)
const KEYVOCAB_READING_RULE: Record<ArticleReadingAid | 'none', string> = {
  romaji: '"reading": Hepburn romaji of the word, long vowels typed out (ou/uu/ii, e.g. 食べ物 = tabemono); empty string if the word is already in Latin script.',
  pinyin: '"reading": standard pinyin with tone marks (e.g. 食物 = shíwù); empty string if the word is already in Latin script.',
  romanization: '"reading": Revised Romanization of Korean (e.g. 음식 = eumsik); empty string if the word is already in Latin script.',
  none: '"reading": empty string (this language already uses Latin script).',
}

// typeId = ประเภทของวันนี้ (ส่งมาจาก action) — 'dialogue' ใช้กติกาบทพูดแทนย่อหน้า
// undefined = prose ตามเดิมทุกไบต์ (call site/เทสเดิมไม่กระทบ)
export function buildArticleSystemPrompt(lang: string, typeId?: string): string {
  const meta = ARTICLE_LANG_META[lang] ?? { name: 'English' }
  const dialogue = typeId === 'dialogue'
  const cjkLang = lang === 'ja' || lang === 'zh'
  const lengthRule = dialogue
    ? cjkLang
      ? '- 10–16 dialogue turns between 2–3 named speakers (realistic names for the language). Each turn: 1–3 short sentences, about 400–600 characters total across all turns (this language has no word spaces). Everyday vocabulary; a few slightly harder words are welcome IF they also appear in "keyVocab".'
      : '- 10–16 dialogue turns between 2–3 named speakers (realistic names for the language). Each turn: 1–3 short sentences (max ~20 words each), 250–400 words total. Everyday vocabulary; a few slightly harder words are welcome IF they also appear in "keyVocab".'
    : cjkLang
      ? '- 5–7 paragraphs, about 400–600 characters total (this language has no word spaces). Short sentences. Everyday vocabulary; a few slightly harder words are welcome IF they also appear in "keyVocab".'
      : '- 5–7 paragraphs, 250–400 words total. Short sentences (max ~20 words). Everyday vocabulary; a few slightly harder words are welcome IF they also appear in "keyVocab".'
  // กติกาเฉพาะบทพูด — ป้องกันชื่อผู้พูดหลุดเข้า text (schema มี speaker แยกอยู่แล้ว)
  const turnRules = dialogue
    ? `- Each turn's "text" is plain speech only — never include the speaker's name or a "Name:" prefix inside "text" (the schema carries "speaker" separately).
- Take "keyVocab" from the turn texts.
`
    : ''
  return `You are the daily reading engine for "RiPhSa", a language app for Thai learners of ${meta.name}. Write ONE short ${meta.name} reading article for Thai learners at easy-intermediate level (CEFR A2–B1).

Rules:
${lengthRule}
${turnRules}- Follow the requested article TYPE for today. "topic" = the specific topic you actually wrote about (2–6 words).
- "title": a catchy short title (max 10 words).
- "keyVocab": 8–10 useful words or phrases taken FROM the article. For each: ${KEYVOCAB_READING_RULE[meta.reading ?? 'none']}, "pos" (part of speech abbreviation), "thai" (accurate Thai gloss of the word AS USED in the article), "example" (a NEW ${meta.name} sentence using the word in a different context), "exampleThai" (accurate Thai translation of that example).
- The title and topic must be clearly different from the previously written articles listed in the request.
- When a real-world feel is needed, use fictional but realistic people/events; never present made-up events as real news.
- No markdown, no commentary. Output must match the JSON schema exactly.`
}

export type RecentArticleMeta = { title: string; topic: string; date: string }

export function buildArticleUserPrompt(typeHint: string, topic: string, date: string, recent: RecentArticleMeta[]): string {
  const lines = [
    `Today: ${date}`,
    `Article type today: ${typeHint}`,
    `Suggested topic area: ${topic} — pick a specific fresh angle within it`,
  ]
  // บล็อกกันเรื่องซ้ำ — แปะชื่อเรื่อง/หัวข้อย้อนหลังให้เลี่ยง (ไม่มีประวัติ = ละทั้งบล็อก)
  if (recent.length > 0) {
    lines.push('Articles already written recently (do NOT repeat these topics or titles):')
    for (const r of recent) lines.push(`- "${r.title}" (${r.topic || 'no topic recorded'}) — ${r.date}`)
  }
  return lines.join('\n')
}

// ---- responseSchema (UPPERCASE type ตาม docs เดียวกับ lib/gemini.ts) ----
// wordCount ไม่ขอจากโมเดล — นับเองจาก paragraphs ฝั่ง coerceArticle แหละ

export const ARTICLE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING', description: 'Catchy short title, max 10 words.' },
    topic: { type: 'STRING', description: 'The specific topic you wrote about, 2–6 words.' },
    type: { type: 'STRING', description: 'The article type you were asked to write: news | story | dialogue | howto.' },
    paragraphs: {
      type: 'ARRAY',
      minItems: 3,
      maxItems: 8,
      items: { type: 'STRING', description: 'One paragraph of plain article text (no markdown).' },
    },
    keyVocab: {
      type: 'ARRAY',
      minItems: 6,
      maxItems: 10,
      items: {
        type: 'OBJECT',
        properties: {
          word: { type: 'STRING', description: 'A useful word or phrase taken from the article.' },
          reading: { type: 'STRING', description: 'Reading aid for this word per the system rules; empty string if not needed.' },
          pos: { type: 'STRING', description: 'Part of speech abbreviation: n., v., adj., adv., phrase, etc.' },
          thai: { type: 'STRING', description: 'Accurate Thai gloss of this word AS USED in the article.' },
          example: { type: 'STRING', description: 'A NEW sentence in the article language using this word in a different context.' },
          exampleThai: { type: 'STRING', description: 'Accurate Thai translation of the example sentence.' },
        },
        required: ['word', 'reading', 'pos', 'thai', 'example', 'exampleThai'],
      },
    },
  },
  required: ['title', 'topic', 'type', 'paragraphs', 'keyVocab'],
} as const

// สคีมาเฉพาะวัน dialogue — เหมือน ARTICLE_SCHEMA ยกเว้น: ไม่มี property "paragraphs" เลย
// (structured output ของ Gemini ไม่ปล่อย property ที่ไม่อยู่ในสคีมา → ตัดทางหนีไปเขียน prose ตั้งแต่ต้น)
// แล้วเพิ่ม "turns" เป็น required แทน — บทพูดแต่ละรอบแยก speaker/text ให้ render เป็น transcript ได้
export const ARTICLE_DIALOGUE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING', description: 'Catchy short title, max 10 words.' },
    topic: { type: 'STRING', description: 'The specific topic you wrote about, 2–6 words.' },
    type: { type: 'STRING', description: 'The article type you were asked to write: news | story | dialogue | howto.' },
    turns: {
      type: 'ARRAY',
      minItems: 8,
      maxItems: 16,
      items: {
        type: 'OBJECT',
        properties: {
          speaker: { type: 'STRING', description: "The speaker's name only — never inside 'text'." },
          text: { type: 'STRING', description: 'Plain speech of this turn, no markdown, no name prefix.' },
        },
        required: ['speaker', 'text'],
      },
    },
    keyVocab: {
      type: 'ARRAY',
      minItems: 6,
      maxItems: 10,
      items: {
        type: 'OBJECT',
        properties: {
          word: { type: 'STRING', description: 'A useful word or phrase taken from the dialogue.' },
          reading: { type: 'STRING', description: 'Reading aid for this word per the system rules; empty string if not needed.' },
          pos: { type: 'STRING', description: 'Part of speech abbreviation: n., v., adj., adv., phrase, etc.' },
          thai: { type: 'STRING', description: 'Accurate Thai gloss of this word AS USED in the dialogue.' },
          example: { type: 'STRING', description: 'A NEW sentence in the article language using this word in a different context.' },
          exampleThai: { type: 'STRING', description: 'Accurate Thai translation of the example sentence.' },
        },
        required: ['word', 'reading', 'pos', 'thai', 'example', 'exampleThai'],
      },
    },
  },
  required: ['title', 'topic', 'type', 'turns', 'keyVocab'],
} as const

// ---- coerce ----

// ขนาดสูงสุดของแต่ละ field (clamp ก่อนเก็บ DB — กัน payload ผิดปกติเหมือน LIMIT ใน lib/gemini.ts)
export const ARTICLE_LIMIT = {
  title: 200,
  topic: 100,
  type: 20,
  paragraph: 2000,
  maxParagraphs: 8,
  // บทพูด (dialogue รุ่นใหม่)
  speaker: 100,
  turn: 2000,
  maxTurns: 16,
  minTurns: 2,
  word: 100,
  reading: 300,
  pos: 50,
  thai: 500,
  example: 300,
  exampleThai: 300,
  maxKeyVocab: 10,
  // defineWord
  defineWord: 100,
  defineSentence: 300,
}

// แปลง raw JSON ที่ parse แล้ว → Article ที่สะอาด (clamp + ตัดเกิน + ทิ้งของเสีย)
// คืน null เมื่อโครงสร้างใช้ไม่ได้ (ไม่มี title/paragraphs) — เรื่องที่ตัดกลางคันบันทึกไปก็ได้ของพัง ไม่เอา
// keyVocab ว่างได้ — เหลือศูนย์ก็ยังอ่านได้ (แตะคำจะวิ่งเข้า defineWord แทน)
export function coerceArticle(raw: unknown, date: string, level: string): Article | null {
  const o = (raw ?? {}) as Record<string, unknown>

  const title = clamp(o.title, ARTICLE_LIMIT.title).trim()
  if (!title) return null

  const paragraphs = (Array.isArray(o.paragraphs) ? o.paragraphs : [])
    .map((p) => clamp(p, ARTICLE_LIMIT.paragraph).trim())
    .filter((p) => p.length > 0)
    .slice(0, ARTICLE_LIMIT.maxParagraphs)

  // บทพูดของ dialogue รุ่นใหม่ — speaker/text คือใจของ turn ขาดอย่างใดอย่างหนึ่ง = ใช้ไม่ได้ ทิ้ง
  const turns: ArticleTurn[] = (Array.isArray(o.turns) ? o.turns : [])
    .map((e) => {
      const x = (e ?? {}) as Record<string, unknown>
      return {
        speaker: clamp(x.speaker, ARTICLE_LIMIT.speaker).trim(),
        text: clamp(x.text, ARTICLE_LIMIT.turn).trim(),
      }
    })
    .filter((t) => t.speaker.length > 0 && t.text.length > 0)
    .slice(0, ARTICLE_LIMIT.maxTurns)
  const hasTurns = turns.length >= ARTICLE_LIMIT.minTurns

  // ไม่มีเนื้อเลย (ทั้งย่อหน้าและบทพูด) — เรื่องที่ตัดกลางคันบันทึกไปก็ได้ของพัง ไม่เอา
  if (paragraphs.length === 0 && !hasTurns) return null

  const keyVocab: ArticleKeyVocab[] = (Array.isArray(o.keyVocab) ? o.keyVocab : [])
    .map((e) => {
      const x = (e ?? {}) as Record<string, unknown>
      return {
        word: clamp(x.word, ARTICLE_LIMIT.word).trim(),
        reading: clamp(x.reading, ARTICLE_LIMIT.reading).trim(),
        pos: clamp(x.pos, ARTICLE_LIMIT.pos).trim(),
        thai: clamp(x.thai, ARTICLE_LIMIT.thai).trim(),
        example: clamp(x.example, ARTICLE_LIMIT.example).trim(),
        exampleThai: clamp(x.exampleThai, ARTICLE_LIMIT.exampleThai).trim(),
      }
    })
    // word/thai คือใจของ entry — ขาดอย่างใดอย่างหนึ่ง = ใช้ไม่ได้เลย ทิ้ง
    .filter((e) => e.word.length > 0 && e.thai.length > 0)
    .slice(0, ARTICLE_LIMIT.maxKeyVocab)

  // นับคำเองจากเนื้อหาจริง — ไม่เชื่อ count ของโมเดล
  // ja/zh ไม่เว้นวรรค → นับตัวอักษรคานะ/ฮั่นทีละตัวแทน "คำ" (ko/en เว้นวรรคอยู่แล้ว นับตามช่องว่างปกติ)
  // ชื่อผู้พูดไม่นับ — ซ้ำทุก turn จะพองตัวเลขให้ดูเยอะกว่าเนื้อหาจริง
  const text = [paragraphs.join(' '), ...turns.map((t) => t.text)].filter((s) => s).join(' ')
  const cjkChars = (text.match(/[぀-ヿ㐀-䶿一-鿿豈-﫿]/gu) ?? []).length
  const spacedWords = (text.replace(/[぀-ヿ㐀-䶿一-鿿豈-﫿]/gu, ' ').match(/[\p{L}\p{N}'’-]+/gu) ?? []).length
  const wordCount = cjkChars + spacedWords

  return {
    id: articleIdFor(date, level),
    date,
    level,
    title,
    topic: clamp(o.topic, ARTICLE_LIMIT.topic).trim(),
    type: clamp(o.type, ARTICLE_LIMIT.type).trim(),
    wordCount,
    paragraphs,
    // มีบทพูดครบจำนวนจึงเก็บ (โมเดลแอบให้ทั้งย่อหน้าและบทพูด = เก็บทั้งคู่ render ชอบ turns ก่อน)
    ...(hasTurns ? { turns } : {}),
    keyVocab,
  }
}

// ---- defineWord: แตะคำในบทความที่ไม่ได้อยู่ใน keyVocab ----
// (lookupOnline เดิมเป็นทิศไทย→ภาษาเป้าหมาย — ทิศนี้กลับกัน: ภาษาเป้าหมาย→ไทยตามบริบทประโยค)

export type WordDefinition = {
  word: string // echo คำที่ถาม
  reading: string // คำอ่านช่วยจำตามกติกาภาษานั้น (ภาษาอักษรละติน = "")
  pos: string
  thai: string
  example: string
  exampleThai: string
}

export function buildDefineSystemPrompt(lang: string): string {
  const meta = ARTICLE_LANG_META[lang] ?? { name: 'English' }
  return `You are the dictionary engine for "RiPhSa", a language app for Thai learners of ${meta.name}. The reader tapped a ${meta.name} word they don't know while reading an article.

Rules:
- Define THAT word exactly as it is used in the given sentence — exactly ONE sense (the matching one).
- ${KEYVOCAB_READING_RULE[meta.reading ?? 'none']}
- "pos": part of speech abbreviation as used in the sentence.
- "thai": a concise, accurate Thai gloss for this sense.
- "example": a NEW ${meta.name} sentence using the word in the SAME sense, different context.
- "exampleThai": accurate Thai translation of that example.
- No markdown, no commentary. Output must match the JSON schema exactly.`
}

export function buildDefineUserPrompt(word: string, sentence: string): string {
  return `Word: "${word}"\nSentence where it appears: "${sentence}"`
}

export const DEFINE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    reading: { type: 'STRING', description: 'Reading aid for this word per the system rules; empty string if not needed.' },
    pos: { type: 'STRING', description: 'Part of speech abbreviation: n., v., adj., adv., phrase, etc.' },
    thai: { type: 'STRING', description: 'Concise Thai gloss of this word in the given context.' },
    example: { type: 'STRING', description: 'A NEW sentence in the article language using the word in the same sense.' },
    exampleThai: { type: 'STRING', description: 'Accurate Thai translation of the example.' },
  },
  required: ['reading', 'pos', 'thai', 'example', 'exampleThai'],
} as const

// คืน WordDefinition หรือ null เมื่อความหมายไทยว่าง (ผู้เรียกแปลงเป็น error ไทย)
export function coerceDefinition(raw: unknown, wordOrigin: string): WordDefinition | null {
  const x = (raw ?? {}) as Record<string, unknown>
  const thai = clamp(x.thai, ARTICLE_LIMIT.thai).trim()
  if (!thai) return null
  return {
    word: wordOrigin,
    reading: clamp(x.reading, ARTICLE_LIMIT.reading).trim(),
    pos: clamp(x.pos, ARTICLE_LIMIT.pos).trim(),
    thai,
    example: clamp(x.example, ARTICLE_LIMIT.example).trim(),
    exampleThai: clamp(x.exampleThai, ARTICLE_LIMIT.exampleThai).trim(),
  }
}
