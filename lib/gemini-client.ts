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

// เรียก Gemini ครั้งเดียว — คืน { data } (JSON ที่ parse แล้ว) หรือ { error } ไม่ throw
// blockedKey = คีย์ข้อความตอนโดน safety block (ต่างกันตาม action: blockedLookup / blockedRephrase / ...)
export async function callGemini(body: unknown, blockedKey: TKey, t: TFunction): Promise<{ data: unknown } | { error: string }> {
  const key = process.env.GEMINI_API_KEY
  if (!key) {
    console.error('[gemini] GEMINI_API_KEY ไม่ได้ตั้ง — ดูใน .env.example')
    return { error: t('errors.geminiUnavailable') }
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
    return { error: t('errors.networkTimeout') }
  } finally {
    clearTimeout(timer)
  }

  if (res.status === 429) return { error: t('errors.geminiBusy') }
  if (res.status === 401 || res.status === 403) {
    console.error('[gemini] API key ถูกปฏิเสธ (401/403) — ตรวจ GEMINI_API_KEY')
    return { error: t('errors.geminiUnavailable') }
  }
  if (!res.ok) return { error: t('errors.httpStatus', { status: res.status }) }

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
