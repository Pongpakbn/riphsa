// Server Action "บทความอ่านรายวัน" — ดึงบทความของวันนี้จาก DB ถ้ามี ไม่มีก็ให้ Gemini เขียน 1 เรื่อง
// แล้วเก็บถาวร (วันเดียวกันเปิดกี่ครั้งก็อ่านจาก DB = ใช้ quota สูงสุด 1 ครั้ง/วัน)
// กันเรื่องซ้ำ: แปะชื่อเรื่องย้อนหลังเข้า prompt ให้เลี่ยง + หมุนประเภท/หัวข้อตามวันที่ (lib/article.ts)
// 'use server' เหมือน lib/gemini.ts — แต่ต่างกันที่อันนี้เขียน DB (บทความเป็นของเก็บถาวร ไม่ใช่ผลชั่วคราว)
// ผู้ใช้บันทึกคำจากบทความ → วนกลับไปใช้ upsertVocab เดิม (ดู components/ArticleReader.tsx)

'use server'

import { assertAuthed } from '@/lib/auth-guard'
import { checkGeminiBudget } from '@/lib/gemini-rate-limit'
import { callGemini } from '@/lib/gemini-client'
import { getT } from '@/lib/i18n/server'
import type { TFunction } from '@/lib/i18n'
import { getDb } from '@/lib/db'
import { articles } from '@/lib/db/schema'
import { getArticleListStrict, getArticleStrict, getRecentArticleMetaStrict } from '@/lib/db/queries'
import { archiveSince, isArchiveId, type ArticleSummary } from '@/lib/article-archive'
import type { Article } from '@/lib/types'
import {
  ARTICLE_LEVEL,
  ARTICLE_LIMIT,
  ARTICLE_SCHEMA,
  ARTICLE_DIALOGUE_SCHEMA,
  DEFINE_SCHEMA,
  articleIdFor,
  articleTypeForDate,
  buildArticleSystemPrompt,
  buildArticleUserPrompt,
  buildDefineSystemPrompt,
  buildDefineUserPrompt,
  coerceArticle,
  coerceDefinition,
  isArticleLang,
  todayBangkok,
  topicForDate,
  type WordDefinition,
} from '@/lib/article'

// ตรวจสิทธิ์แบบไม่ throw — เหมือนใน lib/gemini.ts (ไฟล์นี้ก็ใช้ convention "คืน { error }")
async function authError(t: TFunction): Promise<string | null> {
  try {
    await assertAuthed()
    return null
  } catch {
    return t('errors.sessionExpired')
  }
}

export type TodayArticleResult = { article: Article; generated: boolean } | { error: string }

// บทความของวันนี้ — คืน { article, generated } (generated=true = เพิ่งเจนในครั้งนี้ ใช้ quota 1 ครั้ง)
// หรือ { error } ไม่ throw (client เรียกจาก dialog ตรงๆ)
export async function ensureTodayArticle(lang: string): Promise<TodayArticleResult> {
  const { t } = await getT()
  // 0. lang ต้องเป็นภาษาที่เปิดบทความ (whitelist ใน lib/article.ts) — ค่าอื่นคืน error โดยไม่แตะ auth/DB/quota
  if (!isArticleLang(lang)) return { error: t('errors.invalidLang') }

  // 1. ตรวจสิทธิ์ก่อนแตะข้อมูลทั้งหมด
  const auth = await authError(t)
  if (auth) return { error: auth }

  // 2. ค้นด้วย PK ว่าวันนี้ (เวลา Bangkok) เคยเจนแล้วหรือยัง — เจอ = คืนเลย ไม่แตะ budget
  //    นี่คือหลักประกัน "สูงสุด 1 call/วัน" ตัวจริง (ไม่ใช่ rate limiter ที่เป็น per-instance)
  const date = todayBangkok()
  const id = articleIdFor(date, ARTICLE_LEVEL)
  let existing: Article | null
  try {
    existing = await getArticleStrict(lang, id)
  } catch (err) {
    // log จริงไว้ดูใน server log (เช่น Vercel) — ที่เจอบ่อยสุด: ยังไม่ได้ db:push จนไม่มีตาราง articles
    console.error('[article] อ่านบทความของวันไม่สำเร็จ:', err)
    return { error: t('errors.articleLoadFailed') }
  }
  if (existing) return { article: existing, generated: false }

  // 3. rate limit ฝั่ง server — งบร่วมกับ lookup/rephrase ต่อ IP (วันละ 1 ครั้งก็ยังเข้ากรอบเดียวกัน)
  const limit = await checkGeminiBudget(t)
  if (!limit.ok) return { error: limit.message }

  // 4. รายชื่อเรื่องย้อนหลัง (anti-dup) + ประเภท/หัวข้อของวัน — ล้มตรงนี้ก็เจนแบบไม่มีบล็อกกันซ้ำ
  //    ดีกว่าพังทั้งฟีเจอร์ (แค่เสี่ยงเรื่องคล้ายเดิมมากกว่า)
  const recent = await getRecentArticleMetaStrict(lang, 14).catch(() => [])
  // ประเภทของวัน — วัน dialogue ใช้สคีมาบทพูด (turns) แทนย่อหน้า ส่วนวันอื่นจับ pattern ก่อนหน้าไว้เดิม
  const typeInfo = articleTypeForDate(date)
  const isDialogueDay = typeInfo.id === 'dialogue'
  const body = {
    systemInstruction: { parts: [{ text: buildArticleSystemPrompt(lang, typeInfo.id) }] },
    contents: [
      { role: 'user', parts: [{ text: buildArticleUserPrompt(typeInfo.hint, topicForDate(date), date, recent) }] },
    ],
    generationConfig: {
      temperature: 0.9, // งานเขียนสร้างสรรค์ (เทียบ: 0.3 lookup / 0.5 rephrase)
      maxOutputTokens: 4096, // บทความ + keyVocab ≈ 1500–2500 tokens — ใช้ 1024 เหมือน action เดิมจะโดนตัดกลาง JSON
      responseMimeType: 'application/json',
      responseSchema: isDialogueDay ? ARTICLE_DIALOGUE_SCHEMA : ARTICLE_SCHEMA,
    },
  }

  // 5. เจน + coerce — รูปร่างพัง (ย่อหน้าว่าง/ไม่มี title) = ไม่บันทึก ให้ลองใหม่
  // ลองซ้ำ 1 ครั้งเมื่อ Gemini ค้าง/503 — บทความเจนวันละครั้ง พังแล้วผู้ใช้ต้องรออีกรอบ 10–20 วิ
  const out = await callGemini(body, 'errors.blockedArticle', t, { retries: 1 })
  if ('error' in out) return out
  const article = coerceArticle(out.data, date, ARTICLE_LEVEL)
  if (!article) return { error: t('errors.badResponse') }

  // 6. เก็บลง DB — onConflictDoNothing กัน race (เปิดสอง tab พร้อมกันจนแจ้งเตือน/เที่ยงคืนพอดี:
  //    สอง call เจนพร้อมกัน แต่ insert ตัวเดียวชนะ) แล้ว re-SELECT คืนของจริงที่อยู่ใน DB
  try {
    const db = getDb()
    await db
      .insert(articles)
      .values({
        lang,
        id: article.id,
        date: article.date,
        level: article.level,
        title: article.title,
        topic: article.topic,
        type: article.type,
        wordCount: article.wordCount,
        paragraphs: article.paragraphs,
        turns: article.turns, // undefined วัน prose → drizzle ข้าม → NULL
        keyVocab: article.keyVocab,
      })
      .onConflictDoNothing()
    const saved = await getArticleStrict(lang, id)
    if (saved) return { article: saved, generated: true }
    // re-SELECT ไม่เจอแต่ insert ไม่ throw — กรณีแปลกๆ: ใช้ของที่ coerce ไว้ ไม่ต้องพังต่อหน้า user
    return { article, generated: true }
  } catch (err) {
    console.error('[article] บันทึกบทความไม่สำเร็จ:', err)
    return { error: t('errors.articleSaveFailed') }
  }

  // หมายเหตุ: ไม่เรียก revalidatePath — บทความไม่ได้ render ใน app/page.tsx (ต่างจาก lib/db/actions.ts)
  // dialog ดึงใหม่ผ่าน action นี้ทุกครั้งที่เปิด ข้อมูลจึงสดอยู่แล้ว
}

// ย้อนอ่าน: รายการ 7 วันล่าสุด และเนื้อหาของเรื่องที่เลือก — อ่าน DB อย่างเดียว ไม่เจนและไม่ใช้ quota
export async function listRecentArticles(lang: string): Promise<ArticleSummary[]> {
  await assertAuthed()
  if (!isArticleLang(lang)) return []
  return getArticleListStrict(lang, ARTICLE_LEVEL, archiveSince(todayBangkok()))
}

export async function loadRecentArticle(lang: string, id: string): Promise<Article | null> {
  await assertAuthed()
  if (!isArticleLang(lang) || !isArchiveId(String(id), todayBangkok(), ARTICLE_LEVEL)) return null
  return getArticleStrict(lang, id)
}

// ให้ความหมายคำภาษาเป้าหมายตามบริบทประโยค (เป้าหมาย→ไทย — ต่างทิศกับ lookupOnline ที่เป็นไทย→เป้าหมาย)
// ใช้ตอนแตะคำในบทความที่ไม่ได้อยู่ใน keyVocab — keyVocab ของเรื่องนั้นดูฟรีจาก DB
export async function defineWord(word: string, sentence: string, lang: string): Promise<WordDefinition | { error: string }> {
  const { t } = await getT()
  // 1. validate input (ทุก input จาก client ถือว่าไม่น่าเชื่อถือ — ตาม data-security.md)
  const w = String(word ?? '').trim().slice(0, ARTICLE_LIMIT.defineWord)
  if (!w) return { error: t('errors.noWord') }
  const s = String(sentence ?? '').trim().slice(0, ARTICLE_LIMIT.defineSentence)
  if (!isArticleLang(lang)) return { error: t('errors.invalidLang') }

  // 2. rate limit ก่อนตรวจสิทธิ์ (เหตุผลเดียวกับ lookupOnline: ยิงรัวโดยไม่ auth ก็เผา window ตัวเอง)
  const limit = await checkGeminiBudget(t)
  if (!limit.ok) return { error: limit.message }

  const auth = await authError(t)
  if (auth) return { error: auth }

  const body = {
    systemInstruction: { parts: [{ text: buildDefineSystemPrompt(lang) }] },
    contents: [{ role: 'user', parts: [{ text: buildDefineUserPrompt(w, s) }] }],
    generationConfig: {
      temperature: 0.3,
      maxOutputTokens: 512,
      responseMimeType: 'application/json',
      responseSchema: DEFINE_SCHEMA,
    },
  }

  const out = await callGemini(body, 'errors.blockedDefine', t, { retries: 1 })
  if ('error' in out) return out
  const def = coerceDefinition(out.data, w)
  if (!def) return { error: t('errors.noDefinition') }
  return def
}
