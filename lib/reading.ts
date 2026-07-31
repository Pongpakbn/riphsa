"use client"

// สร้างคำอ่าน (reading) อัตโนมัติจากข้อความ — ช่วยผู้เริ่มต้นที่อ่านตัวอักษรภาษาเป้าหมายไม่ออก
// รองรับ: zh (pinyin), ko (Revised Romanization), ja (kana → romaji)
// ภาษาอื่นยังไม่รองรับอัตโนมัติ → คืน null (ผู้ใช้กรอกเองในช่องคำอ่านได้)
//
// dynamic import โมดูลต่อภาษา → dictionary/โมดูลหนักโหลดเฉพาะตอนกดจริง ไม่บวม bundle หลัก

export const AUTO_READING_LANGS = ['zh', 'ko', 'ja'] as const

export function canAutoRead(lang: string): boolean {
  return (AUTO_READING_LANGS as readonly string[]).includes(lang)
}

export async function generateReading(text: string, lang: string): Promise<string | null> {
  if (!text.trim()) return null
  if (!canAutoRead(lang)) return null
  // เลือกโมดูลตามภาษา → dynamic import (code-split แยก)
  const mod =
    lang === 'zh' ? await import('@/lib/reading/zh')
      : lang === 'ko' ? await import('@/lib/reading/ko')
        : await import('@/lib/reading/ja')
  return mod.toReading(text)
}
