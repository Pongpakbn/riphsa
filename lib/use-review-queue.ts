"use client"

// hook: ส่งคะแนนทบทวนของ session ที่จบแล้ว — โครงเดียวกับ runWrite ใน use-corpus-writes
// (action → refreshAfterWrite → markOnline / พังแบบ network → latch offline + เก็บคิว)
// ส่วนต่าง: ไม่มี optimistic state (คะแนนไม่โชว์กลางคัน) และพังตอนออฟไลน์ = "เก็บไว้ก่อน"
// ไม่ใช่ error — ส่งต่อเมื่อกลับมาออนไลน์ (flush ทีละหัวคิว กันส่งซ้ำกรณีส่งครึ่งทาง)

import { useCallback, useEffect, useRef } from 'react'
import { toast } from '@/lib/toast'
import type { TFunction } from '@/lib/i18n'
import { markEffectivelyOffline, markOnline, useOnlineStatus } from '@/lib/use-online-status'
import { applyReviewGrades } from '@/lib/db/actions'
import { appendReviewSession, dropQueuedHead, readReviewQueue } from '@/lib/review-queue'
import type { ReviewGradeInput } from '@/lib/types'

export type ReviewSubmitResult = 'saved' | 'queued' | 'error'

export function useReviewGrades(refreshAfterWrite: () => Promise<void>, t: TFunction) {
  const online = useOnlineStatus()
  // กัน submit กับ flush วิ่งพร้อมกัน (ส่งซ้ำ) — คิวมีชีวิตเฉพาะตอน flush
  const flushingRef = useRef(false)

  // flush: ส่งหัวคิวทีละรายการ สำเร็จแล้วค่อยตัดออกจากคิวทีละตัว
  // (ส่ง session แรกสำเร็จ session สองล้ม → ครั้งหน้าเริ่มใหม่จาก session สอง ไม่ส่งซ้ำตัวแรก)
  const flushQueue = useCallback(async (): Promise<boolean> => {
    if (flushingRef.current) return false
    let queue = readReviewQueue()
    if (queue.length === 0) return false
    flushingRef.current = true
    let flushedAny = false
    try {
      while (queue.length > 0) {
        const head = queue[0]
        try {
          await applyReviewGrades(head.lang, head.grades)
        } catch {
          break // ยังออฟไลน์อยู่ — คิวคงเดิม รอ online รอบหน้า
        }
        queue = dropQueuedHead()
        flushedAny = true
      }
    } finally {
      flushingRef.current = false
    }
    if (flushedAny) {
      markOnline()
      toast(t('toasts.reviewFlushed'))
      await refreshAfterWrite()
    }
    return flushedAny
  }, [refreshAfterWrite, t])

  // ตื่นตอนออนไลน์ (event online / เคลียร์ latch) หรือตอน mount ที่มีคิวค้าง
  useEffect(() => {
    if (!online) return
    void flushQueue()
  }, [online, flushQueue])

  // ส่งคะแนนของ session ปัจจุบัน — ออฟไลน์อยู่ก็ "สำเร็จ" ในความรู้สึกผู้ใช้ (เก็บแล้ว จะส่งให้เอง)
  const submitGrades = useCallback(
    async (lang: string, grades: ReviewGradeInput[]): Promise<ReviewSubmitResult> => {
      if (grades.length === 0) return 'saved'
      if (!online) {
        appendReviewSession(lang, grades)
        return 'queued'
      }
      try {
        await applyReviewGrades(lang, grades)
        markOnline()
        await refreshAfterWrite()
        return 'saved'
      } catch (err) {
        if (err instanceof TypeError) {
          // fetch พัง = network-level (lie-fi) — เก็บคิวแทนการตาย
          markEffectivelyOffline()
          appendReviewSession(lang, grades)
          return 'queued'
        }
        return 'error' // validation/server error — คิวไม่ช่วย ให้ UI แจ้งผู้ใช้
      }
    },
    [refreshAfterWrite, online],
  )

  return { submitGrades }
}
