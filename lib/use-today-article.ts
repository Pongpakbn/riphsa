"use client"

// hook: บทความของวัน (/article) — ดึงผ่าน server action + fallback ฉบับที่เก็บไว้ตอนออฟไลน์
// แยกจาก components/ArticleReader.tsx (UI เก็บแค่การแสดงผล + การแตะคำ)
// ส่วนใหญ่เป็น DB read ฟรี จึงไม่ pre-check budget ฝั่ง client (server เช็คเองตอนเจนจริง)

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { ensureTodayArticle } from '@/lib/article-actions'
import { recordAiCall } from '@/lib/ai-budget'
import { readCachedArticle, writeCachedArticle } from '@/lib/article-cache'
import type { Article } from '@/lib/types'

export type TodayArticleStatus = 'loading' | 'done' | 'error'

export function useTodayArticle(lang: string) {
  const [status, setStatus] = useState<TodayArticleStatus>('loading')
  const [article, setArticle] = useState<Article | null>(null)
  const [fromCache, setFromCache] = useState(false) // กำลังโชว์ฉบับที่เก็บไว้ (โหลดจริงไม่สำเร็จ) → ติดป้ายบอก
  const [errorMsg, setErrorMsg] = useState('')

  // เปลี่ยนภาษา (ตัวเลือกบนแถบบน) → กลับไปสถานะกำลังโหลดทันที ไม่ปล่อยบทความภาษาเก่าค้างจอใต้ชื่อภาษาใหม่
  // ระหว่างรอ (บทความแรกของวันเจน 10-20 วิ) — ปรับ state ตอน render ตามแบบ "adjust state when a prop changes"
  const [shownLang, setShownLang] = useState(lang)
  if (shownLang !== lang) {
    setShownLang(lang)
    setStatus('loading')
    setArticle(null)
    setFromCache(false)
    setErrorMsg('')
  }

  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // runId: ออกจากหน้า/ขอใหม่ก่อน response ถึง → ตอบมาทีหลังก็ทิ้ง
  const runId = useRef(0)

  const fetchArticle = () => {
    const id = ++runId.current
    ensureTodayArticle(lang).then((out) => {
      if (!mounted.current || id !== runId.current) return
      if ('error' in out) {
        // ออฟไลน์/DB ล่ม → มีฉบับที่เคยเก็บไว้ก็โชว์ก่อน (ติดป้ายว่าเป็นสำเนา) — อ่านต่อได้เสมอ
        const cached = readCachedArticle(lang)
        if (cached) {
          setArticle(cached.article)
          setFromCache(true)
          setStatus('done')
          return
        }
        setErrorMsg(out.error)
        setStatus('error')
        return
      }
      setArticle(out.article)
      setFromCache(false)
      setStatus('done')
      // นับ usage เฉพาะครั้งที่เพิ่งเจนจริง — อ่านของเดิมจาก DB ฟรี
      if (out.generated) recordAiCall()
      writeCachedArticle(out.article, lang) // เก็บไว้ใช้ตอนออฟไลน์รอบหน้า
    })
  }

  // useEffectEvent: fetchArticle อ่านค่าล่าสุดเสมอ — ดึงใหม่เมื่อภาษาบทความเปลี่ยน (ปกติคือตอน mount ครั้งเดียว)
  const loadArticle = useEffectEvent(() => fetchArticle())
  useEffect(() => {
    loadArticle()
  }, [lang])

  const retry = () => {
    setStatus('loading')
    setErrorMsg('')
    fetchArticle()
    // หมายเหตุ: ถ้าครั้งก่อนเจนสำเร็จแต่ response หายกลางทาง รอบนี้จะเจอใน DB = ทันที ไม่เผา quota ซ้ำ
  }

  return { status, article, fromCache, errorMsg, retry }
}
