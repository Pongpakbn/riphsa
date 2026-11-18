// แกนกลางการเรียก Gemini (fetch + timeout + map error + ดึง JSON ออก)
// แยกเป็น module ต่างหากเพราะ lib/gemini.ts เป็น 'use server' — export อะไรจากที่นั่น
// กลายเป็น endpoint สาธารณะที่ใครก็เรียกได้ callGemini(body) รับ body อะไรก็ได้
// จึงห้ามอยู่ในไฟล์ 'use server' (เหตุผลเดียวกับ lib/gemini-rate-limit.ts)
// ใช้ร่วมทั้ง lookup/rephrase (lib/gemini.ts) และบทความรายวัน (lib/article-actions.ts)
//
// ข้อความ error มาจาก dictionary (errors.*) — ผู้เรียกส่ง translator `t` มาแทน
// (ไฟล์นี้รันใน scripts/gen-corpus.ts ด้วย จึงห้ามแตะ next/headers เอง)

import type { TFunction, TKey } from '@/lib/i18n'

const MODEL = 'gemini-3.1-flash-lite' // free-tier flash-lite ตัวเล็ก/เร็ว (bench เร็วสุดในกลุ่มที่ใช้ได้)
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`
const TIMEOUT_MS = 20_000

// หมายเหตุ: ไฟล์นี้จึงไม่ใส่ 'server-only' — scripts/gen-corpus.ts import callGemini ตรง
// (tsx รัน node ธรรมดา ไม่มี react-server condition → จะ throw ทันที) clamp ที่เคยอยู่นี่ย้ายไป
// lib/utils แล้ว เพื่อไม่ให้ client component ลากไฟล์นี้เข้า bundle ฝั่ง browser

// ---- helpers ----

// อ่าน reason จาก body error ของ Google API (error.details[].reason) — อ่านไม่ได้ = null (ไม่ throw)
async function errorReason(res: Response): Promise<string | null> {
  try {
    const j = (await res.json()) as { error?: { status?: string; details?: Array<{ reason?: string }> } }
    return j.error?.details?.find((d) => d.reason)?.reason ?? j.error?.status ?? null
  } catch {
    return null
  }
}

// map HTTP ที่ไม่ ok → ข้อความ error (ใช้ร่วม callGemini / callGeminiTts) — ok คืน null
async function httpError(res: Response, t: TFunction): Promise<string | null> {
  if (res.status === 429) return t('errors.geminiBusy')
  if (res.status === 401 || res.status === 403) {
    console.error('[gemini] API key ถูกปฏิเสธ (401/403) — ตรวจ GEMINI_API_KEY')
    return t('errors.geminiUnavailable')
  }
  if (!res.ok) {
    // Gemini ตอบคีย์ผิดเป็น 400 INVALID_ARGUMENT + reason API_KEY_INVALID (ไม่ใช่ 401) — เดิมหลุดไปเป็น
    // "เซิร์ฟเวอร์ตอบ HTTP 400" ที่ผู้เรียนอ่านไม่เข้าใจ → map เป็น "ยังไม่พร้อมใช้งาน" แล้วบอกสาเหตุจริงใน log ฝั่ง server
    const reason = await errorReason(res)
    if (reason === 'API_KEY_INVALID') {
      console.error('[gemini] API key ไม่ถูกต้อง (400 API_KEY_INVALID) — ตรวจ GEMINI_API_KEY')
      return t('errors.geminiUnavailable')
    }
    console.error(`[gemini] เรียกไม่สำเร็จ HTTP ${res.status}${reason ? ` (${reason})` : ''}`)
    return t('errors.geminiFailed')
  }

  return null
}

// ตัวเลือกต่อการเรียก — timeoutMs ต่อครั้ง (ค่าเริ่มต้น TIMEOUT_MS), retries = ลองซ้ำกี่ครั้งเมื่อพังแบบชั่วคราว
// (timeout/network/5xx) — วัดจริง: flash-lite ตอบ 1.5–7 วิ แต่บางครั้งค้าง ~13–20 วิ แล้วคืน 503 "high demand"
// ยิงใหม่ทันทีมักได้ใน 2 วิ → แชทใช้ timeout สั้นลง + retry 1 ดีกว่ารอเต็ม 20 วิแล้วให้ผู้ใช้กดลองใหม่เอง
export type GeminiCallOpts = { timeoutMs?: number; retries?: number }

// พังแบบชั่วคราว (ลองใหม่ได้): 500/502/503/504 — 429 ไม่ retry (ชนโควต้า ยิงซ้ำก็ยิ่งเผา)
const isTransientStatus = (status: number) => status === 500 || status === 502 || status === 503 || status === 504

// เรียก Gemini — คืน { data } (JSON ที่ parse แล้ว) หรือ { error } ไม่ throw
// blockedKey = คีย์ข้อความตอนโดน safety block (ต่างกันตาม action: blockedLookup / blockedRephrase / ...)
export async function callGemini(
  body: unknown,
  blockedKey: TKey,
  t: TFunction,
  opts: GeminiCallOpts = {},
): Promise<{ data: unknown } | { error: string }> {
  const key = process.env.GEMINI_API_KEY
  if (!key) {
    console.error('[gemini] GEMINI_API_KEY ไม่ได้ตั้ง — ดูใน .env.example')
    return { error: t('errors.geminiUnavailable') }
  }

  const timeoutMs = opts.timeoutMs ?? TIMEOUT_MS
  const attempts = 1 + Math.max(0, opts.retries ?? 0)
  let res: Response | null = null
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const last = attempt === attempts
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), timeoutMs)
    try {
      res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      })
    } catch {
      if (last) return { error: t('errors.networkTimeout') }
      console.warn(`[gemini] timeout/network — ลองใหม่ (${attempt}/${attempts - 1})`)
      continue
    } finally {
      clearTimeout(timer)
    }
    if (!last && isTransientStatus(res.status)) {
      console.warn(`[gemini] HTTP ${res.status} — ลองใหม่ (${attempt}/${attempts - 1})`)
      continue
    }
    break
  }
  if (!res) return { error: t('errors.networkTimeout') }

  const httpErr = await httpError(res, t)
  if (httpErr) return { error: httpErr }

  let json: unknown
  try {
    json = await res.json()
  } catch {
    return { error: t('errors.badResponse') }
  }

  const data = json as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>
    promptFeedback?: { blockReason?: string }
  }

  // safety block
  if (data.promptFeedback?.blockReason) return { error: t(blockedKey) }
  const finishReason = data.candidates?.[0]?.finishReason
  if (finishReason === 'SAFETY' || finishReason === 'RECITATION' || finishReason === 'PROHIBITED_CONTENT') {
    return { error: t(blockedKey) }
  }

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text
  if (!text) return { error: t('errors.noResult') }

  try {
    return { data: JSON.parse(text) }
  } catch {
    return { error: t('errors.badResponse') }
  }
}

// ============================================================================
// Gemini TTS (เสียง AI สมจริง) — ใช้ Interactions API (ไม่ใช่ generateContent) ตาม docs speech-generation
// คืน WAV (RIFF, 24kHz mono 16-bit) เป็น base64 — client แปลงเป็น blob: แล้วเล่นด้วย <audio>
// flash-lite-tts: มี free tier และรองรับทุกภาษาที่แอปเปิด (ตรวจภาษาจากข้อความเอง)
// ============================================================================

const TTS_MODEL = 'gemini-3.8-flash-lite-tts'
const TTS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions'
const TTS_TIMEOUT_MS = 30_000 // เจนเสียงช้ากว่าข้อความ

export async function callGeminiTts(
  text: string,
  voice: string,
  style: string,
  t: TFunction,
): Promise<{ audio: string } | { error: string; rateLimited?: boolean }> {
  const key = process.env.GEMINI_API_KEY
  if (!key) {
    console.error('[gemini-tts] GEMINI_API_KEY ไม่ได้ตั้ง — ดูใน .env.example')
    return { error: t('errors.geminiUnavailable') }
  }

  const body = {
    model: TTS_MODEL,
    input: [
      {
        type: 'user_input',
        content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style }] }],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: { speech_config: [{ voice }] },
  }

  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TTS_TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(TTS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    })
  } catch {
    return { error: t('errors.networkTimeout') }
  } finally {
    clearTimeout(timer)
  }

  // 429 = ชนโควต้า (free tier ของ TTS น้อยมาก: ~3/นาที, ~10/วัน) → ติดธงให้ client ปิดเสียง AI เองแทนการแจ้ง error ซ้ำทุกข้อความ
  if (res.status === 429) {
    console.error('[gemini-tts] ชนโควต้า (429)')
    return { error: t('errors.geminiBusy'), rateLimited: true }
  }
  const httpErr = await httpError(res, t)
  if (httpErr) return { error: httpErr }

  let json: unknown
  try {
    json = await res.json()
  } catch {
    return { error: t('errors.badResponse') }
  }
  const audio = extractTtsAudio(json)
  return audio ? { audio } : { error: t('errors.noResult') }
}

// ดึง base64 เสียงจาก response: steps[type=model_output].content[type=audio].data — ไม่เจอ = null
export function extractTtsAudio(json: unknown): string | null {
  const steps = (json as { steps?: unknown })?.steps
  if (!Array.isArray(steps)) return null
  for (const step of steps as Array<{ type?: string; content?: unknown }>) {
    if (step?.type !== 'model_output' || !Array.isArray(step.content)) continue
    for (const c of step.content as Array<{ type?: string; data?: unknown }>) {
      if (c?.type === 'audio' && typeof c.data === 'string' && c.data) return c.data
    }
  }
  return null
}
