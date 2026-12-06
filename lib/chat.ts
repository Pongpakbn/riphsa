// "คุยกับ AI" — pure logic ของ feature แชทฝึกสนทนา (ไม่มี directive → เทสต์ node env ได้)
// แยกจาก lib/gemini.ts เพราะนั่นเป็น 'use server' — export อะไรที่นั่นกลายเป็น endpoint สาธารณะ
// ประวัติแชทไม่เก็บที่ไหนเลย (state ของหน้าเท่านั้น) — client ส่งทั้งบทสนทนามาทุกครั้ง server จึงต้อง
// sanitize/ตัดทอนเองทุกรอบ ห้ามเชื่อ role/ความยาวที่ client ส่งมา

import { clamp } from '@/lib/utils'
import type { TKey } from '@/lib/i18n'

export type ChatRole = 'user' | 'ai'

// ข้อความหนึ่งรอบ — ฝั่ง ai มี reading/thai/correction เพิ่ม (ฝั่ง user ใช้แค่ text)
export type ChatTurn = {
  role: ChatRole
  text: string
}

// คำตอบของ AI หนึ่งรอบ
export type ChatReply = {
  reply: string // ข้อความตอบในภาษาเป้าหมาย
  reading: string // pinyin/kana+romaji/RR; "" สำหรับละติน
  thai: string // คำแปลไทยของ reply
  correction: string // ข้อความล่าสุดของผู้ใช้ในแบบที่ถูก/เป็นธรรมชาติ; "" = ดีอยู่แล้ว
  correctionNote: string // อธิบายสั้นภาษาไทยว่าแก้อะไร; "" ได้
  correctionThai: string // คำแปลไทยของ correction (ใช้ตอนบันทึกเป็นการ์ด); "" ได้
}

export const CHAT_LIMIT = {
  message: 1000, // ความยาวข้อความต่อรอบ (ผู้ใช้พิมพ์/พูด)
  reply: 1500,
  reading: 1500,
  thai: 1500,
  correction: 1000,
  note: 300,
  maxTurns: 20, // ส่งให้ Gemini แค่ N รอบล่าสุด — คุยยาวแล้ว token/ค่าใช้จ่ายไม่โตตาม
}

// ทำความสะอาดประวัติที่ client ส่งมา: role ต้องเป็น user/ai, ตัดความยาว, ทิ้งข้อความว่าง,
// เก็บแค่ maxTurns รอบล่าสุด และ "ต้องเริ่มด้วย user" (Gemini ปฏิเสธ contents ที่ขึ้นต้นด้วย model
// ในบางกรณี — ตัดหัวที่เป็น ai ทิ้ง ส่วนคำทักแรกของ AI จะหายจากบริบทซึ่งรับได้)
// keepLeadingAi: ใช้กับ "บอกใบ้" — บอกใบ้ต้องเห็นคำทักแรกของ AI (ถ้าตัดทิ้ง บทสนทนาที่ AI เพิ่งเปิดจะว่างเปล่า)
// ผู้เรียกต้องเติม CHAT_OPENER นำหน้าเองให้ contents ขึ้นต้นด้วย user (ดู withOpenerIfNeeded)
export function sanitizeHistory(raw: unknown, opts: { keepLeadingAi?: boolean } = {}): ChatTurn[] {
  if (!Array.isArray(raw)) return []
  const clean: ChatTurn[] = []
  for (const item of raw as unknown[]) {
    const o = (item ?? {}) as Record<string, unknown>
    const role: ChatRole | null = o.role === 'user' ? 'user' : o.role === 'ai' ? 'ai' : null
    if (!role) continue
    const text = clamp(o.text, CHAT_LIMIT.message).trim()
    if (!text) continue
    clean.push({ role, text })
  }
  const recent = clean.slice(-CHAT_LIMIT.maxTurns)
  if (!opts.keepLeadingAi) while (recent.length > 0 && recent[0].role === 'ai') recent.shift()
  return recent
}

// contents ต้องขึ้นต้นด้วย user — ถ้าประวัติขึ้นต้นด้วยคำทักของ AI ให้ใส่ข้อความเปิดบทนำหน้า (แบบเดียวกับตอนให้ AI เปิดบท)
export function withOpenerIfNeeded(turns: ChatTurn[]): ChatTurn[] {
  return turns.length > 0 && turns[0].role === 'ai' ? [{ role: 'user', text: CHAT_OPENER }, ...turns] : turns
}

// ข้อความกระตุ้นให้ AI เปิดบทสนทนาก่อน (ใช้ตอนประวัติว่าง — Gemini ต้องมี contents อย่างน้อย 1)
export const CHAT_OPENER = '(The learner just opened the chat. Open the conversation now, in your role if a scenario is set, with a short greeting and one simple question.)'

// ChatTurn[] → contents ของ Gemini (role ของ AI คือ "model")
// ประวัติว่าง → ใส่ CHAT_OPENER แทนให้ AI เริ่มก่อน
export function toGeminiContents(history: ChatTurn[]): Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> {
  if (history.length === 0) return [{ role: 'user', parts: [{ text: CHAT_OPENER }] }]
  return history.map((h) => ({ role: h.role === 'ai' ? 'model' : 'user', parts: [{ text: h.text }] }))
}

// raw JSON จาก Gemini → ChatReply ที่สะอาด (clamp + coerce) — reply ว่าง = null ให้ผู้เรียกคืน error
// correction ที่เหมือนข้อความผู้ใช้เป๊ะ (AI ชอบ echo กลับมา) ถือว่า "ไม่มีอะไรต้องแก้"
export function coerceChatReply(raw: unknown, lastUserText: string): ChatReply | null {
  const o = (raw ?? {}) as Record<string, unknown>
  const reply = clamp(o.reply, CHAT_LIMIT.reply).trim()
  if (!reply) return null
  let correction = clamp(o.correction, CHAT_LIMIT.correction).trim()
  let correctionNote = clamp(o.correctionNote, CHAT_LIMIT.note).trim()
  let correctionThai = clamp(o.correctionThai, CHAT_LIMIT.thai).trim()
  if (!correction || correction === lastUserText.trim()) {
    correction = ''
    correctionNote = ''
    correctionThai = ''
  }
  return {
    reply,
    reading: dedupeReading(reply, clamp(o.reading, CHAT_LIMIT.reading).trim()),
    thai: stripThaiParticles(clamp(o.thai, CHAT_LIMIT.thai)),
    correction,
    correctionNote: stripThaiParticles(correctionNote),
    correctionThai: stripThaiParticles(correctionThai),
  }
}

// คำอ่านญี่ปุ่นมาในรูป "kana (romaji)" — ถ้า reply เป็น kana ล้วนอยู่แล้ว (ไม่มีคันจิ) ส่วน kana คือข้อความเดิมซ้ำ
// (เทสจริง: "いらっしゃいませ。おひとりですか？" แสดงสองบรรทัดเหมือนกันเป๊ะ) → เหลือแค่ romaji
// เทียบแบบตัดช่องว่างทิ้ง; รูปแบบอื่น (pinyin/RR/ไม่มีวงเล็บ) คืนตามเดิม
export function dedupeReading(reply: string, reading: string): string {
  const m = reading.match(/^([\s\S]*?)\s*\(([^()]+)\)\s*$/)
  if (!m) return reading
  const squash = (x: string) => x.replace(/\s+/g, '')
  return squash(m[1]) === squash(reply) ? m[2].trim() : reading
}

// ข้อความมีอักษรไทยไหม — ใช้ตัดสินป้ายกล่องใต้ข้อความผู้ใช้: พิมพ์ไทย = "แปล" ไม่ใช่ "แก้ให้ธรรมชาติกว่า"
export function hasThai(text: string): boolean {
  return /[\u0E00-\u0E7F]/.test(text)
}

// ตัดคำลงท้ายระบุเพศ (ครับ/ค่ะ/คะ/จ้ะ/จ้า) ออกจากข้อความไทยของ AI — เทสจริง: สั่งใน prompt + schema แล้ว
// บทพนักงานร้านก็ยังใส่ และสลับ ครับ/ค่ะ กันเองในบทเดียว → ตัดในโค้ดให้แน่นอนแทน
// ตัดเฉพาะเมื่อเป็น "คำท้าย" (ตามด้วยช่องว่าง/วรรคตอน/จบข้อความ) — กันคำอย่าง คะแนน คะเน โดนตัด
// "นะคะ"/"นะครับ" เหลือ "นะ" ซึ่งยังเป็นธรรมชาติ
const THAI_PARTICLE_RE = /(ครับ|ค่ะ|คะ|จ้ะ|จ้า)(?=[\s!?.,…)"'”]|$)/gu
export function stripThaiParticles(text: string): string {
  return text
    .replace(THAI_PARTICLE_RE, '')
    .replace(/[ 	]+([!?.,…])/g, '$1') // "ไหม ?" ที่เหลือช่องว่างหน้าวรรคตอน
    .replace(/[ 	]{2,}/g, ' ')
    .trim()
}

// ---- สถานการณ์ (role-play) + ระดับ ----
// client ส่งแค่ id มา → server เช็ค whitelist แล้วใช้คำอธิบายจากที่นี่เท่านั้น (ไม่รับข้อความ prompt จาก client)

export const CHAT_SCENARIOS = [
  { id: 'free', role: '' },
  { id: 'cafe', role: 'You are a barista at a café. The learner is a customer ordering drinks and snacks.' },
  { id: 'restaurant', role: 'You are a waiter at a restaurant. The learner is a customer: seat them, take their order, answer menu questions, bring the bill.' },
  { id: 'directions', role: 'You are a friendly local on the street. The learner is a tourist asking for directions and travel tips.' },
  { id: 'hotel', role: 'You are a hotel front-desk clerk. The learner is a guest checking in and asking about the room and facilities.' },
  { id: 'shopping', role: 'You are a shop assistant in a clothing store. The learner is a customer asking about sizes, colours and prices.' },
  { id: 'airport', role: 'You are an airline check-in agent at the airport. The learner is a passenger checking in for a flight.' },
  { id: 'pharmacy', role: 'You are a pharmacist. The learner is a customer describing symptoms and asking for medicine.' },
  { id: 'interview', role: 'You are a job interviewer. The learner is a candidate in a job interview; ask typical interview questions one at a time.' },
  { id: 'friend', role: 'You just met the learner at a party and you are getting to know each other (hobbies, work, hometown).' },
] as const

export type ChatScenarioId = (typeof CHAT_SCENARIOS)[number]['id']

export const CHAT_SCENARIO_LABEL_KEY: Record<ChatScenarioId, TKey> = {
  free: 'chat.scenario.free',
  cafe: 'chat.scenario.cafe',
  restaurant: 'chat.scenario.restaurant',
  directions: 'chat.scenario.directions',
  hotel: 'chat.scenario.hotel',
  shopping: 'chat.scenario.shopping',
  airport: 'chat.scenario.airport',
  pharmacy: 'chat.scenario.pharmacy',
  interview: 'chat.scenario.interview',
  friend: 'chat.scenario.friend',
}

export const CHAT_LEVELS = ['beginner', 'intermediate', 'advanced'] as const
export type ChatLevel = (typeof CHAT_LEVELS)[number]

export const CHAT_LEVEL_LABEL_KEY: Record<ChatLevel, TKey> = {
  beginner: 'chat.level.beginner',
  intermediate: 'chat.level.intermediate',
  advanced: 'chat.level.advanced',
}

const LEVEL_GUIDE: Record<ChatLevel, string> = {
  beginner:
    'The learner is a BEGINNER: use only very common words and very short, simple sentences (about 5–8 words each), one idea per sentence, polite standard forms. Avoid idioms and slang.',
  intermediate:
    'The learner is INTERMEDIATE: use natural everyday speech with common vocabulary and normal sentence length. Occasional common expressions are fine.',
  advanced:
    'The learner is ADVANCED: speak like a native in this situation — natural pace, richer vocabulary, idioms and casual forms where they fit.',
}

export function isChatScenario(v: unknown): v is ChatScenarioId {
  return typeof v === 'string' && CHAT_SCENARIOS.some((s) => s.id === v)
}

export function isChatLevel(v: unknown): v is ChatLevel {
  return typeof v === 'string' && (CHAT_LEVELS as readonly string[]).includes(v)
}

// system prompt ของแชท — ภาษา/สถานการณ์/ระดับต้องผ่าน whitelist มาแล้ว (ผู้เรียกเช็คด้วย isChat*)
export function buildChatSystemPrompt(label: string, code: string, scenario: ChatScenarioId, level: ChatLevel): string {
  const role = CHAT_SCENARIOS.find((s) => s.id === scenario)?.role ?? ''
  const scene = role
    ? `Role-play: ${role} Stay in this role and keep the conversation inside this situation; if the learner drifts off-topic, answer briefly and gently bring it back.`
    : "Free conversation about everyday life (hobbies, plans, food, the learner's day)."
  return `You are a friendly conversation partner inside "RiPhSa", an app for Thai speakers learning foreign languages. You chat with the learner in ${label} (${code}) so they can practise speaking.

${scene}
${LEVEL_GUIDE[level]}

Rules:
- Always reply in ${label}, even if the learner writes in Thai. Keep it short (1–3 sentences), spoken register suited to the situation.
- Keep the conversation going — usually end with one easy question the learner can answer.
- "correction":
  1. If the learner's last message is written in Thai (fully or partly), ALWAYS fill it with how to say that message in natural ${label} — never leave it empty in this case.
  2. Otherwise, ONLY when the message has a real mistake (grammar, wrong word, wrong particle/conjugation) or sounds clearly unnatural to a native speaker, rewrite it correctly in natural, grammatical ${label}, keeping all of their meaning.
  3. If a ${label} message is already correct and natural, return an empty string — do NOT offer stylistic alternatives or paraphrases of correct sentences. Never correct your own messages.
- "correctionNote": a very short explanation of the fix, written in THAI LANGUAGE ONLY (never in ${label}); empty when no correction.
- "correctionThai": the meaning of "correction" in natural spoken Thai (the learner's intended meaning); empty when no correction.
- Thai text ("thai", "correctionNote", "correctionThai"): polite but gender-neutral — do NOT use ครับ/ค่ะ/คะ/นะคะ particles.
- "thai": translate the MEANING into natural spoken Thai, the way a Thai person would actually say it in this situation — not word for word. e.g. "ご注文は決まりましたか？" → "สั่งอะไรดี" (NOT "การสั่งอาหารตัดสินใจได้หรือยัง").
- "reading": Hanyu Pinyin WITH tone marks (zh); kana + romaji (ja); Revised Romanization (ko); empty string for all Latin-script languages.
- Stay friendly and safe; politely steer away from harmful topics.
- No markdown. Output must match the JSON schema exactly.`
}

// ---- บอกใบ้ "จะพูดอะไรต่อดี" ----
// ผู้เรียนติด → ขอประโยคตอบที่เหมาะกับบทสนทนาตอนนี้ 3 แบบ (สั้น→ยาว) แตะแล้วใส่ช่องพิมพ์ให้แก้/พูดเองต่อ
export type ChatHint = {
  text: string // ประโยคที่แนะนำให้พูด (ภาษาเป้าหมาย)
  reading: string // คำอ่าน (zh/ja/ko); "" สำหรับภาษาละติน
  thai: string // คำแปลไทย
}

export const CHAT_HINT_COUNT = 3

// raw JSON จาก Gemini → รายการใบ้ที่สะอาด: ตัดทอน, ทิ้งแถวที่ text ว่าง/ซ้ำ, ไม่เกิน CHAT_HINT_COUNT
export function coerceChatHints(raw: unknown): ChatHint[] {
  const list = (raw as { hints?: unknown } | null)?.hints
  if (!Array.isArray(list)) return []
  const seen = new Set<string>()
  const out: ChatHint[] = []
  for (const item of list) {
    const o = (item ?? {}) as Record<string, unknown>
    const text = clamp(o.text, CHAT_LIMIT.message).trim()
    const key = text.toLowerCase()
    if (!text || seen.has(key)) continue
    seen.add(key)
    out.push({
      text,
      reading: clamp(o.reading, CHAT_LIMIT.reading).trim(),
      thai: stripThaiParticles(clamp(o.thai, CHAT_LIMIT.thai)),
    })
    if (out.length === CHAT_HINT_COUNT) break
  }
  return out
}

export function buildChatHintPrompt(label: string, code: string, scenario: ChatScenarioId, level: ChatLevel): string {
  const role = CHAT_SCENARIOS.find((s) => s.id === scenario)?.role ?? ''
  const scene = role ? `The conversation is a role-play. The AI partner's role: ${role} The learner plays the other side.` : 'The conversation is a free chat about everyday life.'
  return `You help a Thai-speaking learner of ${label} (${code}) who is stuck in a conversation practice inside the app "RiPhSa".

${scene}
${LEVEL_GUIDE[level]}

Task: read the conversation and suggest ${CHAT_HINT_COUNT} different things the LEARNER could say next, as a direct reply to the partner's last message.
- Each suggestion is one short, natural spoken sentence in ${label} that fits the situation, from simplest to a bit richer. Match the learner's level.
- "text": the sentence in ${label}.
- "reading": Hanyu Pinyin WITH tone marks (zh); kana + romaji in parentheses (ja); Revised Romanization (ko); empty string for Latin-script languages.
- "thai": natural spoken Thai meaning, gender-neutral — do NOT use ครับ/ค่ะ/คะ/นะคะ particles.
- Do not repeat what the partner said. No markdown. Output must match the JSON schema exactly.`
}
