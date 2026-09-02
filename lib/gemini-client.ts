// แกนกลางการเรียก Gemini (fetch + timeout + map error + ดึง JSON ออก)
// แยกเป็น module ต่างหากเพราะ lib/gemini.ts เป็น 'use server' — export อะไรจากที่นั่น
// กลายเป็น endpoint สาธารณะที่ใครก็เรียกได้ callGemini(body) รับ body อะไรก็ได้
// จึงห้ามอยู่ในไฟล์ 'use server' (เหตุผลเดียวกับ lib/gemini-rate-limit.ts)
// ใช้ร่วมทั้ง lookup/rephrase (lib/gemini.ts) และบทความรายวัน (lib/article-actions.ts)

const MODEL = 'gemini-3.1-flash-lite' // free-tier flash-lite ตัวเล็ก/เร็ว (bench เร็วสุดในกลุ่มที่ใช้ได้)
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`
const TIMEOUT_MS = 20_000

// ---- helpers ----
export function clamp(v: unknown, max: number): string {
  return String(v ?? '').slice(0, max)
}

// เรียก Gemini ครั้งเดียว — คืน { data } (JSON ที่ parse แล้ว) หรือ { error } ไม่ throw
// blockedMsg = ข้อความตอนโดน safety block (ต่างกันตาม action: "คำค้นนี้..." / "ประโยคนี้..." / "เรื่องนี้...")
export async function callGemini(body: unknown, blockedMsg: string): Promise<{ data: unknown } | { error: string }> {
  const key = process.env.GEMINI_API_KEY
  if (!key) {
    console.error('[gemini] GEMINI_API_KEY ไม่ได้ตั้ง — ดูใน .env.example')
    return { error: 'ระบบแปลยังไม่พร้อมใช้งาน — ลองอีกครั้งภายหลัง' }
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
    return { error: 'การเชื่อมต่อไม่สำเร็จ (เน็ต/หมดเวลา) — ลองอีกครั้ง' }
  } finally {
    clearTimeout(timer)
  }

  if (res.status === 429) return { error: 'ระบบยุ่งอยู่ ช้าๆ หน่อยแล้วลองใหม่ (รอสักครู่)' }
  if (res.status === 401 || res.status === 403) {
    console.error('[gemini] API key ถูกปฏิเสธ (401/403) — ตรวจ GEMINI_API_KEY')
    return { error: 'ระบบแปลยังไม่พร้อมใช้งาน — ลองอีกครั้งภายหลัง' }
  }
  if (!res.ok) return { error: `เซิร์ฟเวอร์ตอบ HTTP ${res.status}` }

  let json: unknown
  try {
    json = await res.json()
  } catch {
    return { error: 'รูปแบบผลลัพธ์ไม่ถูกต้อง — ลองใหม่' }
  }

  const data = json as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>
    promptFeedback?: { blockReason?: string }
  }

  // safety block
  if (data.promptFeedback?.blockReason) return { error: blockedMsg }
  const finishReason = data.candidates?.[0]?.finishReason
  if (finishReason === 'SAFETY' || finishReason === 'RECITATION' || finishReason === 'PROHIBITED_CONTENT') {
    return { error: blockedMsg }
  }

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text
  if (!text) return { error: 'ไม่ได้รับผลลัพธ์ — ลองใหม่อีกครั้ง' }

  try {
    return { data: JSON.parse(text) }
  } catch {
    return { error: 'รูปแบบผลลัพธ์ไม่ถูกต้อง — ลองใหม่อีกครั้ง' }
  }
}
