"use client"

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

// Web Speech API (SpeechRecognition) ยังเป็น draft จึงไม่มี type ใน lib.dom.d.ts
// ประกาศ type ขั้นต่ำที่เราใช้เท่านั้น
type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start: () => void
  stop: () => void
  abort: () => void
  onresult: ((e: SpeechRecognitionEventLike) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type SpeechRecognitionEventLike = {
  resultIndex: number
  results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }>
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike

// เอา SpeechRecognition constructor ออกมาจาก window (เช็คทั้งสองชื่อ)
function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/**
 * Singleton สำหรับ "ไมค์ตัวเดียวทำงานได้พร้อมกัน"
 *
 * ทำไมต้องมี? SpeechRecognition หลาย instance รันพร้อมกันแล้ว browser จะสับสน
 * (หรือ throw "already started") และ UX ก็ไม่ควรให้ฟัง 2 ช่องพร้อมกันอยู่แล้ว
 *
 * ก่อน start ตัวใหม่จะเรียก stop ของ "ตัวที่กำลังฟังอยู่" ก่อนเสมอ → มี listener อยู่ได้ทีละตัว
 * แม้จะอยู่คนละ component (เช่น ปุ่มไมค์ของช่องประโยค vs ช่อง search)
 */
let activeStop: (() => void) | null = null
function takeMic(stop: () => void) {
  if (activeStop && activeStop !== stop) {
    try { activeStop() } catch { /* ตัวเก่าอาจจบไปแล้ว → ข้าม */ }
  }
  activeStop = stop
}
function releaseMic(stop: () => void) {
  if (activeStop === stop) activeStop = null
}

/**
 * ตรวจว่าอยู่ฝั่ง browser และ "hydrate เสร็จแล้ว" จริงๆ
 *
 * ทำไมต้องมี? เพราะการเช็ค browser API (เช่น SpeechRecognition) ตอน render
 * จะได้ค่าต่างกันระหว่างฝั่งเซิร์ฟเวอร์ (ไม่มี) กับฝั่ง browser (มี) = "hydration mismatch"
 *
 * useSyncExternalStore ทำให้ hydrate-safe:
 * - ฝั่งเซิร์ฟเวอร์และฝั่ง browser render รอบแรก ได้ false เท่ากัน (จาก getServerSnapshot)
 * - หลัง mount, subscribe callback จะตั้ง ref เป็น true แล้วเรียก onChange → re-render
 *   รอบถัดมาจึงคืน true และแสดงปุ่มได้
 */
function useHydrated() {
  const mountedRef = useRef(false)
  return useSyncExternalStore(
    (onChange) => {
      mountedRef.current = true
      onChange()
      return () => {}
    },
    () => mountedRef.current,
    () => false,
  )
}

// เครื่องนี้มี speech recognition ไหม (hydrate-safe) — ใช้ตัดสินว่าจะเสนอโหมดพูดหรือไม่ โดยไม่สร้าง instance
export function useSpeechSupported(): boolean {
  const hydrated = useHydrated()
  return hydrated && !!getRecognitionCtor()
}

/**
 * ห่อ Web Speech API สำหรับจับเสียงพูด (speech-to-text)
 *
 * รับ `lang` เป็นรหัส BCP-47 เช่น "en-US", "ja-JP" ตามภาษาที่เลือก
 * เปลี่ยนภาษา → effect สร้าง recognition instance ใหม่ให้อัตโนมัติ
 *
 * รองรับการที่บาง browser ไม่มี (Firefox) ผ่านฟิลด์ `supported`
 */
export function useSpeechRecognition(
  lang: string,
  opts?: { onResult?: (text: string, isFinal: boolean) => void },
) {
  const hydrated = useHydrated()
  const [isListening, setIsListening] = useState(false)
  const [transcript, setTranscript] = useState('') // ผลลัพธ์ล่าสุด (interim + final) — สำหรับแสดง live
  const [finalTranscript, setFinalTranscript] = useState('') // ผลเมื่อจบประโยคเท่านั้น — สำหรับให้คะแนน
  const [error, setError] = useState<string | null>(null)
  const recRef = useRef<SpeechRecognitionLike | null>(null)
  // เก็บ stop function ของ instance นี้ไว้ใน ref → ใช้ reference เดียวกันสำหรับ takeMic/releaseMic
  const stopFnRef = useRef<(() => void) | null>(null)

  // เก็บ onResult ล่าสุดใน ref → อ่านใน event handler โดยที่ effect ไม่ต้องรี-run และไม่ stale
  const onResultRef = useRef(opts?.onResult)
  useEffect(() => {
    onResultRef.current = opts?.onResult
  })

  // เช็ค supported หลัง hydrate เท่านั้น → กัน hydration mismatch
  const supported = hydrated && !!getRecognitionCtor()

  useEffect(() => {
    const Ctor = getRecognitionCtor()
    if (!Ctor) return
    const rec = new Ctor()
    rec.continuous = false // หยุดเองหลังพูดจบประโยค
    rec.interimResults = true // แสดงผลทีละคำขณะพูด (live) แทนที่จะรอผลลัพธ์สุดท้าย
    rec.onresult = (e) => {
      // rebuild transcript ใหม่ทุก event (เริ่มจาก index 0) เพื่อกันนับซ้ำ และได้ข้อความล่าสุดเสมอ
      let text = ''
      let isFinal = false
      for (let i = 0; i < e.results.length; i++) {
        text += e.results[i][0].transcript
        if (e.results[i].isFinal) isFinal = true
      }
      text = text.trim()
      setTranscript(text)
      if (isFinal) setFinalTranscript(text) // จบประโยคแล้ว → เก็บเป็นคำตอบสุดท้ายสำหรับให้คะแนน
      // ส่งผลให้ component เจ้าของช่อง (ถ้ามี) เพื่อเขียนลง controlled value
      onResultRef.current?.(text, isFinal)
    }
    rec.onerror = (e) => {
      setError(e.error)
      setIsListening(false)
    }
    // stop function ของ instance นี้ — reference เดียวกันตลอดอายุ rec (ใช้กับ singleton takeMic/releaseMic)
    const stopFn = () => { try { rec.stop() } catch { /* ยังไม่ได้ start หรือจบไปแล้ว → ข้าม */ } }
    stopFnRef.current = stopFn
    rec.onend = () => {
      setIsListening(false)
      releaseMic(stopFn)
    }
    recRef.current = rec
    return () => {
      rec.abort()
      releaseMic(stopFn)
      stopFnRef.current = null
      recRef.current = null
    }
  }, [])

  // เริ่มฟัง — ตั้ง lang ตามภาษาที่เลือกทุกครั้ง แล้วเคลียร์ผลเดิม
  const start = useCallback(() => {
    const rec = recRef.current
    const stopFn = stopFnRef.current
    if (!rec || !stopFn) return
    setError(null)
    setTranscript('')
    setFinalTranscript('')
    rec.lang = lang
    // หยุด listener อื่นที่อาจกำลังฟังอยู่ก่อน → มีไมค์ทำงานได้ทีละตัว (กันชนกันระหว่างหลายช่อง)
    takeMic(stopFn)
    try {
      rec.start()
      setIsListening(true)
    } catch {
      // start ซ้ำขณะกำลังฟังอยู่จะ throw → ข้ามไป
    }
  }, [lang])

  const stop = useCallback(() => {
    recRef.current?.stop()
    setIsListening(false)
  }, [])

  const reset = useCallback(() => {
    setTranscript('')
    setFinalTranscript('')
    setError(null)
  }, [])

  return { isListening, transcript, finalTranscript, error, supported, start, stop, reset }
}
