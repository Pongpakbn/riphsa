"use client"

// hook: ย้อนอ่านบทความ 7 วันล่าสุด — อ่านจาก DB อย่างเดียว ไม่เจนของวันเก่า (ไม่ใช้ quota)
// โหลดรายการเมื่อ ready (บทความของวันนี้จบแล้ว) เพื่อให้เรื่องที่เพิ่งเจนติดมาในรายการด้วย

import { useEffect, useRef, useState } from 'react'
import { listRecentArticles, loadRecentArticle } from '@/lib/article-actions'
import type { ArticleSummary } from '@/lib/article-archive'
import type { Article } from '@/lib/types'

export function useArticleArchive(lang: string, ready: boolean) {
  const [list, setList] = useState<ArticleSummary[]>([])
  const [past, setPast] = useState<Article | null>(null)
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const runId = useRef(0)

  // เปลี่ยนภาษา → ล้างของภาษาเก่าตอน render
  const [shownLang, setShownLang] = useState(lang)
  if (shownLang !== lang) {
    setShownLang(lang)
    setList([])
    setPast(null)
    setLoadingId(null)
    setFailed(false)
  }

  useEffect(() => {
    if (!ready) return
    let alive = true
    // รายการย้อนหลังเป็นของเสริม โหลดไม่ได้ (ออฟไลน์) ก็แค่ไม่แสดง
    listRecentArticles(lang)
      .then((rows) => { if (alive) setList(rows) })
      .catch(() => {})
    return () => { alive = false }
  }, [lang, ready])

  // null = กลับไปบทความของวันนี้
  const select = (id: string | null) => {
    const run = ++runId.current
    setFailed(false)
    if (!id) {
      setPast(null)
      setLoadingId(null)
      return
    }
    setLoadingId(id)
    loadRecentArticle(lang, id)
      .catch(() => null)
      .then((article) => {
        if (run !== runId.current) return
        setLoadingId(null)
        if (article) setPast(article)
        else setFailed(true)
      })
  }

  return { list, past, loadingId, failed, select }
}
