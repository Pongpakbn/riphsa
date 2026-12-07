"use client"

// เล่นเสียง AI สมจริง (Gemini TTS ผ่าน server action speakRealistic) — ใช้ในหน้าแชท
// - cache ระดับ module (text+lang+เพศเสียง → blob URL) กันเรียกซ้ำตอนกดฟังข้อความเดิม (cap จำนวน, revoke ตัวเก่า)
// - เล่นได้ทีละเสียง: เริ่มเสียงใหม่ = หยุดเสียงเดิม + speechSynthesis ของเครื่อง
// - พัง (งบหมด/เน็ต/API) → คืน false ให้ผู้เรียก fallback ไปเสียงของเครื่อง (useSpeak)
//   ชนโควต้า/งบ (rateLimited) → ติด limited:true ให้ผู้เรียกปิดเสียง AI ไปเลย (free tier ของ TTS ~10 ครั้ง/วัน)
// - ออกจากหน้า = หยุดเสียง (เหมือน useSpeak)

import { useCallback, useEffect, useRef, useState } from "react"
import { speakRealistic } from "@/lib/gemini"
import { checkAiBudget, recordAiCall } from "@/lib/ai-budget"
import type { TFunction } from "@/lib/i18n"
import { useThaiRegister } from "@/lib/use-thai-register"

const CACHE_CAP = 30
const cache = new Map<string, string>() // key → blob URL

function base64ToBlobUrl(b64: string): string {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }))
}

function remember(key: string, url: string) {
  cache.set(key, url)
  if (cache.size > CACHE_CAP) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) {
      URL.revokeObjectURL(cache.get(oldest)!)
      cache.delete(oldest)
    }
  }
}

export function useAiVoice(lang: string, t: TFunction) {
  const [gender] = useThaiRegister()
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const reqId = useRef(0)
  const [loadingText, setLoadingText] = useState<string | null>(null)

  const stop = useCallback(() => {
    reqId.current++
    audioRef.current?.pause()
    audioRef.current = null
    setLoadingText(null)
  }, [])

  useEffect(() => stop, [stop])

  // คืน true = เล่นเสียง AI แล้ว / false = ใช้ไม่ได้ (ผู้เรียก fallback เอง) พร้อมข้อความ error
  const play = useCallback(
    // onEnd = เล่นจบตามธรรมชาติ (ไม่เรียกตอนถูก stop/pause) — โหมดคุยต่อเนื่องใช้เปิดไมค์ต่อ
    async (text: string, onEnd?: () => void): Promise<{ ok: true } | { ok: false; error: string; limited?: boolean }> => {
      stop()
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel()
      const id = reqId.current
      const key = `${lang}\u0000${gender}\u0000${text}`
      let url = cache.get(key)
      if (!url) {
        const budget = checkAiBudget(t)
        if (!budget.ok) return { ok: false, error: budget.message, limited: true }
        setLoadingText(text)
        let out: Awaited<ReturnType<typeof speakRealistic>>
        try {
          out = await speakRealistic(text, lang, gender)
        } catch {
          if (id === reqId.current) setLoadingText(null)
          return { ok: false, error: t("errors.networkTimeout") }
        }
        if ("error" in out) {
          if (id === reqId.current) setLoadingText(null)
          return { ok: false, error: out.error, limited: out.rateLimited === true }
        }
        recordAiCall()
        url = base64ToBlobUrl(out.audio)
        remember(key, url)
        if (id !== reqId.current) return { ok: true } // ถูกยกเลิกระหว่างรอ — เก็บ cache ไว้ใช้ครั้งหน้า
        setLoadingText(null)
      }
      const audio = new Audio(url)
      audioRef.current = audio
      if (onEnd) audio.onended = () => { if (audioRef.current === audio) onEnd() }
      try {
        await audio.play()
      } catch {
        // autoplay ถูกบล็อก (ยังไม่มี user gesture) ฯลฯ
        return { ok: false, error: t("chat.aiVoiceFailed") }
      }
      return { ok: true }
    },
    [lang, gender, t, stop],
  )

  return { play, stop, loadingText }
}
