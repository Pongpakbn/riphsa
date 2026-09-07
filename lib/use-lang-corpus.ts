"use client"

// hook: โหลด/แคชคลังรายภาษา — ภาษา default มาจาก seed (SSR + revalidatePath reconcile)
// ภาษาอื่นโหลด on-demand ผ่าน loadLangCorpus ตอนสลับ แคชไว้ใน state ตลอด session
// แยกจาก RiPhSaApp เพื่อลดขนาดไฟล์หลักและให้ logic โหลดอยู่ที่เดียว

import { useCallback, useEffect, useRef, useState, useTransition } from 'react'
import { loadLangCorpus } from '@/lib/db/actions'
import { LANG_BY_CODE } from '@/lib/languages'
import { useLocalStorage } from '@/lib/use-local-storage'
import type { LangData } from '@/lib/types'

// ภาษาที่กำลังเรียน — persist ภาษาล่าสุดไว้ใน localStorage เพื่อให้กลับเข้าหน้าคลังจากหน้าอื่น
// (/review, /article) หรือเปิดใหม่ แล้วได้ภาษาเดิม ไม่เด้งกลับภาษา default
// (ค่าเพี้ยน/ภาษาถูกปิดใช้งานภายหลัง → ตกกลับ defaultLang)
const LAST_LANG_KEY = 'riphsa:last-lang'

export function useActiveLang(defaultLang: string) {
  const [stored, setStored] = useLocalStorage<string>(LAST_LANG_KEY, defaultLang)
  const activeCode = LANG_BY_CODE[stored]?.enabled ? stored : defaultLang
  // คัดกรองตอน set — ให้ setter ปลอดภัยต่อค่าใดๆ ที่ไหลเข้ามา (dropdown ส่ง code เท่านั้น แต่กันค่าเพี้ยนจากข้างนอก)
  const setActiveCode = useCallback((code: string) => {
    if (LANG_BY_CODE[code]?.enabled) setStored(code)
  }, [setStored])
  return [activeCode, setActiveCode] as const
}

export function useLangCorpus(seed: LangData, defaultLang: string, activeCode: string) {
  // คลังที่โหลดแล้วต่อภาษา — key = lang code, value = LangData
  // เริ่มจากภาษา default (preload ฝั่ง server) ภาษาอื่นโหลด on-demand เมื่อสลับ
  const [loaded, setLoaded] = useState<Record<string, LangData>>({ [defaultLang]: seed })
  // track ภาษาที่กำลัง fetch อยู่ (ref — กัน double-fetch, ไม่ trigger render)
  const inflight = useRef<string | null>(null)
  // ภาษาที่โหลดไม่สำเร็จ (ไม่ cache เข้า loaded — กัน "ว่างเพราะ error" ปลอมเป็น "คลังว่าง") เก็บแยกไว้ให้กดลองใหม่ได้
  const [langErrors, setLangErrors] = useState<Record<string, true>>({})
  // บังคับให้ effect โหลดซ้ำตอนกด retry (loaded ไม่เปลี่ยน → ต้องมีตัวเปลี่ยน deps)
  const [loadNonce, setLoadNonce] = useState(0)
  const [pending, startTransition] = useTransition()

  // โหลดคลังภาษาที่สลับไป (ถ้ายังไม่มี) — ฝั่ง server ผ่าน loadLangCorpus (แบบ strict: โยน error ตอน DB ล่ม)
  // track request ล่าสุดกัน race (สลับเร็วๆ หลายครั้ง → เอาผลของคำขอล่าสุด)
  const loadReqId = useRef(0)
  useEffect(() => {
    if (loaded[activeCode] || inflight.current === activeCode) return
    const reqId = ++loadReqId.current
    inflight.current = activeCode
    startTransition(async () => {
      try {
        const data = await loadLangCorpus(activeCode)
        // ถ้าสลับไปภาษาอื่นระหว่างรอ → ทิ้งผลเก่า ไม่ update state
        if (reqId !== loadReqId.current) return
        setLoaded((prev) => ({ ...prev, [activeCode]: data }))
        setLangErrors((prev) => {
          if (!(activeCode in prev)) return prev
          const next = { ...prev }
          delete next[activeCode]
          return next
        })
      } catch {
        // โหลดไม่สำเร็จ (DB ล่ม ฯลฯ) — จำไว้ให้โชว์ปุ่ม "ลองใหม่" แทน empty state หลอน ๆ
        if (reqId !== loadReqId.current) return
        setLangErrors((prev) => ({ ...prev, [activeCode]: true }))
      } finally {
        if (inflight.current === activeCode) inflight.current = null
      }
    })
  }, [activeCode, loaded, loadNonce])

  // กด "ลองใหม่" หลังโหลดภาษาล้มเหลว — bump nonce ให้ effect วิ่งใหม่
  // (ไม่เคลียร์ error ตรงนี้ — คงการ์ด error ไว้จนกว่าจะโหลดสำเร็จ กัน flash empty-state ระหว่างรอ)
  const retryLangLoad = useCallback(() => {
    setLoadNonce((n) => n + 1)
  }, [])

  // หลังเขียน DB: ภาษา default reconcile ผ่าน seed อัตโนมัติ (revalidatePath)
  // ภาษาอื่นที่โหลด on-demand ต้อง refresh loaded[activeCode] เอง ไม่งั้น useOptimistic
  // จะคืนค่าเก่าตอน transition จบ → ลบ/แก้/สลับโปรด แล้วโผล่กลับเหมือนไม่ได้ทำ
  // ถ้า write สำเร็จแต่รีเฟรชล้ม (เน็ตขาดช่วง) — ห้ามถือว่า "บันทึกไม่สำเร็จ"
  // ทิ้ง cache เก่าของภาษานี้ → effect โหลดใหม่เอง (กัน UI ย้อนกลับค้างไปค่าก่อนเขียนทั้งที่ DB บันทึกแล้ว)
  const refreshAfterWrite = useCallback(async () => {
    if (activeCode === defaultLang) return
    try {
      const data = await loadLangCorpus(activeCode)
      setLoaded((prev) => ({ ...prev, [activeCode]: data }))
    } catch {
      setLoaded((prev) => {
        const next = { ...prev }
        delete next[activeCode]
        return next
      })
    }
  }, [activeCode, defaultLang])

  // base = คลังของภาษาที่กำลังดู (fallback empty ถ้ายังไม่โหลด)
  // สำคัญ: ภาษา default อ้าง seed ตรงๆ เพราะ revalidatePath ส่ง seed ใหม่มาทุกครั้งที่เขียน DB
  // → useOptimistic reconcile กลับได้ถูกต้อง (ลบ/แก้ แล้วไม่โผล่กลับ)
  // ห้ามใช้ loaded[defaultLang] ตรงนี้ — loaded init จาก seed ครั้งเดียวตอน mount แล้วไม่ sync อีก
  const base: LangData = activeCode === defaultLang ? seed : (loaded[activeCode] ?? { sentences: [], vocab: [] })
  // ข้อมูลภาษานี้ "พร้อมแสดง" = ภาษา default (seed) หรือโหลดสำเร็จแล้ว
  // ใช้เป็นเงื่อนไขหลักของ loading/empty state — กัน flash การ์ด "ยังไม่มี" ตอน retry หรือระหว่างโหลดซ้ำหลังเขียน
  const corpusKnown = activeCode === defaultLang || loaded[activeCode] !== undefined
  // โหลดภาษานี้ล้มเหลว (และไม่ได้กำลังรีทราย) → โชว์การ์ด error + ปุ่มลองใหม่ (สำคัญกว่า loading/empty state)
  const langLoadFailed = !corpusKnown && !!langErrors[activeCode] && !pending
  // ยังไม่รู้เนื้อหาของภาษานี้เลย (กำลังโหลดครั้งแรก / โหลดซ้ำ) → การ์ด loading
  const isLoadingThisLang = !corpusKnown && !langLoadFailed

  return { base, langLoadFailed, isLoadingThisLang, retryLangLoad, refreshAfterWrite }
}
