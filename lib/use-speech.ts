"use client"

// ระบบอ่านออกเสียง (TTS) — hook กลางใช้ร่วมทั้งหน้าหลัก (RiPhSaApp) และหน้าบทความ (ArticleReader)
// ถอดมาจาก RiPhSaApp (เดิมอยู่ใน component เดียว) เพื่อให้หน้าอื่นเปิดเสียงได้โดยไม่ต้อง duplicate
//
// ทำ: cancel เสียงเดิม → สร้าง utterance เลือก voice ตามภาษา (match ที่ตรงแค่ base ก็ยอม) → speak

import { useCallback, useEffect } from 'react'
import { LANG_BY_CODE } from '@/lib/languages'
import { DEFAULT_SPEECH_RATE, resolveRate } from '@/lib/speech-rate'
import { pickVoice } from '@/lib/speech-voice'
import { useThaiRegister } from '@/lib/use-thai-register'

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

// onEnd = เรียกเมื่ออ่านจบ/ถูกตัด (end หรือ error) — หน้าแชทโหมดคุยต่อเนื่องใช้เปิดไมค์ต่อ
export type SpeakOpts = { rate?: number; lang?: string; onEnd?: () => void }

// defaultLangCode = ภาษาเริ่มต้นของหน้า (opts.lang ระบุทับได้ เช่น หน้าบทความส่ง 'en' ตลอด)
// defaultRate = ความเร็ว base ที่ผู้ใช้ตั้งในเมนูตั้งค่า — opts.rate กลายเป็น "ตัวคูณสัมพัทธ์" กับ base
// (ไม่ส่ง opts.rate = ความเร็ว base เป๊ะ, ส่ง 0.7 = ช้ากว่า base อีก เช่น base 1 → 0.7)
export function useSpeak(defaultLangCode: string, defaultRate: number = DEFAULT_SPEECH_RATE) {
  const [gender] = useThaiRegister() // ตัวเลือก "ผู้พูด" ในตั้งค่าคุมทั้งคำแปลและเสียงอ่าน

  // ออกจากหน้า (unmount) = หยุดเสียง — speechSynthesis เป็นของ tab ไม่ใช่ของ component
  // ไม่ clean ไว้แล้วเสียงจะเล่นตามไปหน้าใหม่จนจบ (กดกลับจากบทความกลาง "อ่านทั้งเรื่อง" แล้วเสียงยังดัง)
  // dep ว่าง = cleanup ทำงานเฉพาะตอน unmount เท่านั้น (hook นี้อยู่แค่ระดับหน้า: RiPhSaApp/ArticleReader/ReviewSession)
  useEffect(() => {
    return () => {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    }
  }, [])

  const speak = useCallback(
    (text: string, opts?: SpeakOpts) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
      const synth = window.speechSynthesis
      synth.cancel() // ตัดเสียงที่กำลังเล่น/ต่อคิวเดิม กันซ้อนกันเวลากดรัวๆ
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.rate = resolveRate(opts?.rate, defaultRate)
      // เลือกเสียงตามภาษา — ถ้าระบุ opts.lang ใช้ของภาษานั้น ไม่ใช่ default ของหน้า
      const tts = opts?.lang ? LANG_BY_CODE[opts.lang]?.tts : LANG_BY_CODE[defaultLangCode]?.tts
      if (tts) {
        utterance.lang = tts
        // เลือก voice ที่ตรีภาษา ถ้ามี — ไม่งั้น browser ใช้ default ซึ่งอาจผิดภาษา
        // เลือกเสียงที่สมจริงที่สุดของภาษานั้น (Natural/Google/Premium ก่อนเสียงระบบ) — ดู lib/speech-voice.ts
        const match = pickVoice(primeVoices(synth), tts, gender)
        if (match) utterance.voice = match
      }
      if (opts?.onEnd) {
        const done = opts.onEnd
        utterance.onend = () => done()
        utterance.onerror = () => done()
      }
      synth.speak(utterance)
    },
    [defaultLangCode, defaultRate, gender],
  )

  return speak
}
