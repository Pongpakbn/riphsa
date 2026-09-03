"use client"

// hook: ค้นหาคลัง — debounce คำค้น + ดัชนีที่คำนวณเฉพาะตอนคลังเปลี่ยน
// แยกจาก RiPhSaApp ให้ logic การค้นหาอยู่ที่เดียว (pure ส่วนอยู่ที่ ./vault-search)
// รับ query แบบ raw (ยังไม่ normalize) — normalize ทำที่นี่ครั้งเดียวต่อค่าที่ settle แล้ว

import { useMemo } from 'react'
import { searchNorm } from '@/lib/utils'
import { useDebounced } from '@/lib/use-debounced'
import { buildSearchIndex, corpusForShelves } from '@/lib/vault-search'
import type { LangData } from '@/lib/types'

export function useVaultSearch(query: string, corpus: LangData) {
  // debounce คำค้น 250ms ก่อน filter (คลังใหญ่ขึ้น → O(n) scan ต่อ keystroke หนัก) แล้ว normalize ครั้งเดียวต่อ query
  const debouncedQuery = useDebounced(query, 250)
  // q = คำค้นที่ normalize แล้ว (ลบวรรคตอน/สระมีอักขระ) เพื่อให้ค้นด้วยเสียงตรงแม้ speech ไม่ส่งเครื่องหมาย
  const q = useMemo(() => searchNorm(debouncedQuery), [debouncedQuery])
  // คำค้นที่นิ่งแล้ว (debounce ซ้อนอีกชั้น) — gate ปุ่ม "หาคำแปลเลย" กันการ์ดหาย→ปุ่มโผล่ใต้นิ้วที่กำลังแตะ
  const settledQuery = useDebounced(debouncedQuery, 300)

  // ดัชนีค้นหาที่ normalize ไว้ล่วงหน้า — คำนวณใหม่เฉพาะตอนคลังเปลี่ยน (write/สลับภาษา) ไม่ใช่ทุก keystroke
  const index = useMemo(() => buildSearchIndex(corpus), [corpus])

  // ข้อมูลสำหรับมุมมอง shelves — กรองเฉพาะคำค้นเท่านั้น (ไม่เอา filter อื่นของ card เพราะ shelves มีหมวดเป็นของตัวเอง)
  const shelvesData = useMemo(() => corpusForShelves(corpus, index, q), [corpus, index, q])

  return { debouncedQuery, settledQuery, q, index, shelvesData }
}
