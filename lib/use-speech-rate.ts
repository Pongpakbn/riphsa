"use client"

// ความเร็วเสียงอ่านที่ผู้ใช้เลือก (ค่า base ที่ useSpeak คูณต่อ) — เก็บใน localStorage ข้าม session
// sync ข้ามแท็บอัตโนมัติผ่าน storage event ของ useLocalStorage

import { useCallback } from 'react'
import { useLocalStorage } from '@/lib/use-local-storage'
import {
  DEFAULT_SPEECH_RATE,
  SPEECH_RATE_KEY,
  normalizeStoredRate,
  type SpeechRate,
} from '@/lib/speech-rate'

export function useSpeechRate(): [SpeechRate, (rate: SpeechRate) => void] {
  // อ่านค่าแล้ว normalize — ค่าเพี้ยนจากการแก localStorage มือกลับเป็น default
  // (แค่ normalize ตอนอ่าน ไม่เขียนกลับ — เขียนกลับจะเด้ง storage event ที่ตัวเองฟังอยู่ จน loop)
  const [stored, setStored] = useLocalStorage<SpeechRate>(SPEECH_RATE_KEY, DEFAULT_SPEECH_RATE)
  const rate = normalizeStoredRate(stored)

  const setRate = useCallback((next: SpeechRate) => setStored(next), [setStored])

  return [rate, setRate] as const
}
