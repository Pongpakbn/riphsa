"use client"

// ระบบอ่านออกเสียง (TTS) — hook กลางใช้ร่วมทั้งหน้าหลัก (RiPhSaApp) และหน้าบทความ (ArticleReader)
// ถอดมาจาก RiPhSaApp (เดิมอยู่ใน component เดียว) เพื่อให้หน้าอื่นเปิดเสียงได้โดยไม่ต้อง duplicate
//
// ทำ: cancel เสียงเดิม → สร้าง utterance เลือก voice ตามภาษา (match ที่ตรงแค่ base ก็ยอม)
//      → speak → บันทึก "ล่าสุด" (chips กดซ้ำตอนคุยจริง, dedup + cap 12)
// skipRecent = ไม่บันทึก "ล่าสุด" — ใช้กับข้อความยาวระดับบทความ (โดน slice(0,120) จนเหลือแค่ chip ขยะ)

import { useCallback } from 'react'
import { LANG_BY_CODE } from '@/lib/languages'
import { useLocalStorage } from '@/lib/use-local-storage'
import type { RecentPlayed } from '@/components/RecentPlayedBar'

// export ให้หน้าหลัก (แสดงแถบ "ล่าสุด") ใช้ตอนอ่าน state เดียวกันที่ hook เขียน
export const RECENT_PLAYED_KEY = 'riphsa:recent-played'
export const EMPTY_RECENT: RecentPlayed[] = []

// cache เสียง TTS ระดับ module — getVoices() ครั้งแรกหลังโหลดหน้าอาจว่าง แล้ว browser เติมทีหลัง (voiceschanged)
let cachedVoices: SpeechSynthesisVoice[] = []
let voicesWired = false
function primeVoices(synth: SpeechSynthesis): SpeechSynthesisVoice[] {
  if (!voicesWired && typeof synth.addEventListener === 'function') {
    voicesWired = true
    synth.addEventListener('voiceschanged', () => { cachedVoices = synth.getVoices() })
  }
  if (cachedVoices.length === 0) cachedVoices = synth.getVoices()
  return cachedVoices
}

export type SpeakOpts = { rate?: number; lang?: string; skipRecent?: boolean }

// defaultLangCode = ภาษาเริ่มต้นของหน้า (opts.lang ระบุทับได้ เช่น หน้าบทความส่ง 'en' ตลอด)
// setRecentPlayed = ผู้ที่แสดงแถบ "ล่าสุด" (RiPhSaApp) ส่ง setter ของตัวเองมาเพื่อเขียน state เดียวกัน —
// ไม่ส่ง (หน้าบทความ) → hook ถือ useLocalStorage ภายในเอง (สองหน้าไม่ได้ mount พร้อมกันจึงไม่ชนกัน)
export function useSpeak(
  defaultLangCode: string,
  setRecentPlayed?: (next: RecentPlayed[] | ((prev: RecentPlayed[]) => RecentPlayed[])) => void,
) {
  const [, ownSetRecent] = useLocalStorage<RecentPlayed[]>(RECENT_PLAYED_KEY, EMPTY_RECENT)
  const setRecent = setRecentPlayed ?? ownSetRecent

  const speak = useCallback(
    (text: string, opts?: SpeakOpts) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
      const synth = window.speechSynthesis
      synth.cancel() // ตัดเสียงที่กำลังเล่น/ต่อคิวเดิม กันซ้อนกันเวลากดรัวๆ
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.rate = Math.max(0.5, Math.min(2, opts?.rate ?? 1))
      // เลือกเสียงตามภาษา — ถ้าระบุ opts.lang (เช่น chip "ล่าสุด" ของภาษาอื่น) ใช้ของภาษานั้น ไม่ใช่ default ของหน้า
      const tts = opts?.lang ? LANG_BY_CODE[opts.lang]?.tts : LANG_BY_CODE[defaultLangCode]?.tts
      if (tts) {
        utterance.lang = tts
        // เลือก voice ที่ตรีภาษา ถ้ามี — ไม่งั้น browser ใช้ default ซึ่งอาจผิดภาษา
        const voices = primeVoices(synth)
        const base = tts.split('-')[0]
        const match = voices.find((v) => v.lang === tts) ?? voices.find((v) => v.lang.startsWith(base))
        if (match) utterance.voice = match
      }
      synth.speak(utterance)
      // บันทึก "ล่าสุด" — ข้อความที่เพิ่งเล่น ไว้กดซ้ำได้ทันทีตอนคุยจริง (dedup + cap 12)
      if (opts?.skipRecent) return
      const code = opts?.lang ?? defaultLangCode
      const trimmed = text.trim()
      if (trimmed) {
        setRecent((prev) => {
          const list = Array.isArray(prev) ? prev : []
          const filtered = list.filter((r) => !(r.text === trimmed && r.langCode === code))
          return [{ text: trimmed.slice(0, 120), langCode: code, ts: Date.now() }, ...filtered].slice(0, 12)
        })
      }
    },
    [defaultLangCode, setRecent],
  )

  return speak
}
