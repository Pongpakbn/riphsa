"use client"

// ระบบอ่านออกเสียง (TTS) — hook กลางใช้ร่วมทั้งหน้าหลัก (RiPhSaApp) และหน้าบทความ (ArticleReader)
// ถอดมาจาก RiPhSaApp (เดิมอยู่ใน component เดียว) เพื่อให้หน้าอื่นเปิดเสียงได้โดยไม่ต้อง duplicate
//
// ทำ: cancel เสียงเดิม → สร้าง utterance เลือก voice ตามภาษา (match ที่ตรงแค่ base ก็ยอม) → speak

import { useCallback } from 'react'
import { LANG_BY_CODE } from '@/lib/languages'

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

export type SpeakOpts = { rate?: number; lang?: string }

// defaultLangCode = ภาษาเริ่มต้นของหน้า (opts.lang ระบุทับได้ เช่น หน้าบทความส่ง 'en' ตลอด)
export function useSpeak(defaultLangCode: string) {
  const speak = useCallback(
    (text: string, opts?: SpeakOpts) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
      const synth = window.speechSynthesis
      synth.cancel() // ตัดเสียงที่กำลังเล่น/ต่อคิวเดิม กันซ้อนกันเวลากดรัวๆ
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.rate = Math.max(0.5, Math.min(2, opts?.rate ?? 1))
      // เลือกเสียงตามภาษา — ถ้าระบุ opts.lang ใช้ของภาษานั้น ไม่ใช่ default ของหน้า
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
    },
    [defaultLangCode],
  )

  return speak
}
