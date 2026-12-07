"use client"

// hook: อัดเสียงด้วย MediaRecorder แล้วเก็บลงเครื่อง + รายการที่เคยอัด

import { useCallback, useEffect, useRef, useState } from 'react'
import { todayBangkok } from '@/lib/article'
import type { SpeakingCheck } from '@/lib/speaking-check'
import { deleteCheck, listChecks, saveCheck } from '@/lib/speaking-check-store'

export type RecordError = 'denied' | 'failed' | null

export function useSpeakingCheck() {
  const [checks, setChecks] = useState<SpeakingCheck[]>([])
  const [recording, setRecording] = useState(false)
  const [error, setError] = useState<RecordError>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const alive = useRef(true)

  const reload = useCallback(() => {
    listChecks()
      .then((rows) => { if (alive.current) setChecks(rows.sort((a, b) => b.date.localeCompare(a.date))) })
      .catch(() => {}) // เบราว์เซอร์ปิด IndexedDB (โหมดส่วนตัว) = แค่ไม่มีรายการ
  }, [])

  useEffect(() => {
    alive.current = true
    reload()
    return () => {
      alive.current = false
      // ปิดหน้า/ปิดกล่องระหว่างอัด → หยุดไมค์ ไม่บันทึก
      const rec = recorder.current
      if (rec) {
        rec.onstop = null
        rec.stream.getTracks().forEach((t) => t.stop())
        recorder.current = null
      }
    }
  }, [reload])

  const start = async () => {
    setError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!alive.current) return stream.getTracks().forEach((t) => t.stop())
      const rec = new MediaRecorder(stream)
      const chunks: Blob[] = []
      rec.ondataavailable = (e) => chunks.push(e.data)
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        recorder.current = null
        saveCheck({ date: todayBangkok(), audio: new Blob(chunks, { type: rec.mimeType }) })
          .then(reload)
          .catch(() => setError('failed'))
      }
      recorder.current = rec
      rec.start()
      setRecording(true)
    } catch (e) {
      setError((e as DOMException)?.name === 'NotAllowedError' ? 'denied' : 'failed')
    }
  }

  const stop = () => {
    recorder.current?.stop()
    setRecording(false)
  }

  const remove = (date: string) => { deleteCheck(date).then(reload).catch(() => setError('failed')) }

  return { checks, recording, error, start, stop, remove }
}
