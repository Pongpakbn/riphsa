"use client"

// hook: ตัวกรอง/เรียงลำดับ/มุมมอง/หน้าของคลัง + derived lists (กรองแล้ว/แบ่งหน้าแล้ว/คำแนะนำพิมพ์ผิด)
// แยกจาก RiPhSaApp ให้ state การ "ดู" คลังอยู่ที่เดียว (pure logic อยู่ที่ ./vault-query, ./vault-search)
//
// รับ q + index จาก useVaultSearch (ไม่ค้นเองซ้ำ) และคำค้น raw (searchQuery) กับภาษาปัจจุบัน (activeCode)
// จากผู้เรียก — สองค่านี้เป็นเงื่อนไขของการ reset หน้า แต่เจ้าของ state คือ RiPhSaApp

import { useEffect, useMemo, useState } from 'react'
import { hasQMatch, suggestTypos, type SearchIndex } from '@/lib/vault-search'
import {
  filterVaultList, PAGE_SIZE, pageSizeForViewport, paginate, SENTENCE_SORT_KEYS, SORT_MODES,
  type SortMode,
} from '@/lib/vault-query'
import { useLocalStorage } from '@/lib/use-local-storage'
import type { CollectionId } from '@/lib/collections'
import { LEECH_FILTER, isLeech, memoryStatus } from '@/lib/today'
import type { LangData, Sentence } from '@/lib/types'

export type ViewMode = 'list' | 'shelves'
// ตัวกรองสถานะความจำ (ชิปบนรายการ) — hard = คำยาก (isLeech); ที่เหลือมาจาก memoryStatus
export type StatusFilter = 'all' | 'new' | 'learning' | 'known' | 'hard'
const STATUS_FILTERS: readonly StatusFilter[] = ['all', 'new', 'learning', 'known', 'hard']
const matchesStatus = (item: { srs?: import('@/lib/types').SrsState }, status: StatusFilter) =>
  status === 'all' || (status === 'hard' ? isLeech(item) : memoryStatus(item) === status)

// state การ "ดู" คลัง (ตัวกรอง/เรียง/มุมมอง) — persist เป็นก้อนเดียวใน localStorage
// ให้กลับจากหน้าอื่น (/review, /article) หรือเปิดใหม่แล้วได้สภาพเดิม ไม่ reset เป็น default
// (เลขหน้าไม่รวม — เป็นตำแหน่งภายในตัวกรอง เริ่มหน้า 1 ใหม่ตามธรรมเนียม pagination)
const VIEW_KEY = 'riphsa:vault-view'
type VaultView = {
  sortMode: SortMode
  onlyFavorite: boolean
  onlyToReview: boolean
  activeTag: string | null
  situation: string | null // หมวดสถานการณ์ (category ของประโยค) จากแถบซ้าย — null = ทั้งหมด
  viewMode: ViewMode
  status: StatusFilter
}
const DEFAULT_VIEW: VaultView = {
  sortMode: 'newest',
  onlyFavorite: false,
  onlyToReview: false,
  activeTag: null,
  situation: null,
  viewMode: 'list',
  status: 'all',
}

// ค่าจาก localStorage อาจเก่า (schema เปลี่ยน) หรือถูกแก้มือ → ดึงกลับเข้าเซตที่รองรับจริงทุก field
function normalizeView(v: unknown): VaultView {
  const o = (typeof v === 'object' && v !== null ? v : {}) as Partial<VaultView>
  return {
    sortMode: o.sortMode !== undefined && (SORT_MODES as readonly string[]).includes(o.sortMode) ? o.sortMode : 'newest',
    onlyFavorite: o.onlyFavorite === true,
    onlyToReview: o.onlyToReview === true,
    activeTag: typeof o.activeTag === 'string' ? o.activeTag : null,
    situation: typeof o.situation === 'string' && o.situation ? o.situation : null,
    viewMode: o.viewMode === 'shelves' ? 'shelves' : 'list',
    status: o.status !== undefined && STATUS_FILTERS.includes(o.status) ? o.status : 'all',
  }
}

export function useVaultQuery({ searchQuery, activeCode, corpus, q, index, fitRows }: {
  searchQuery: string // คำค้น raw จาก header (ยังไม่ debounce/normalize)
  activeCode: string // ภาษาที่กำลังดู
  corpus: LangData // คลังของภาษานั้น (ผ่าน optimistic + normalize แล้ว)
  q: string // คำค้นที่ searchNorm แล้ว (จาก useVaultSearch)
  index: SearchIndex // ดัชนีค้นหาของ corpus (จาก useVaultSearch)
  // desktop: จำนวนแถวที่วัดได้ว่าเห็นครบในกล่องรายการ (RiPhSaApp) — มีค่าเมื่อไหร่ใช้แทนค่าประมาณจาก viewport
  fitRows?: number | null
}) {
  // state ตัวกรอง/เรียง/มุมมอง — ก้อนเดียว persist (normalize ทุกครั้งก่อนใช้/ก่อนเขียน)
  const [storedView, setStoredView] = useLocalStorage<VaultView>(VIEW_KEY, DEFAULT_VIEW)
  const { sortMode, onlyFavorite, onlyToReview, activeTag, situation, viewMode, status } = normalizeView(storedView)
  // setter ทั้งหมดเป็น patch ของก้อน (รับค่าใหม่ตรงๆ ตาม API เดิม) — เขียน localStorage ครั้งเดียวต่อการเปลี่ยน
  // ต้อง patch แบบ functional เท่านั้น: handler เดียวมักเรียกหลาย setter ติดกัน (เช่น onPickList = setViewMode
  // + setActiveList, drillIntoCollection = reset 4 ตัว + set) — ถ้าหยิบ base จาก storedView ตอน render รอบเขียน
  // ถัดไปจะทับค่าของรอบก่อนด้วย base เก่า (คลิกแท็บตอนอยู่ shelves แล้วออกจาก shelves ไม่ได้)
  const patchView = (patch: Partial<VaultView>) => setStoredView((prev) => ({ ...normalizeView(prev), ...patch }))
  const setSortMode = (m: SortMode) => patchView({ sortMode: m })
  const setOnlyFavorite = (v: boolean) => patchView({ onlyFavorite: v })
  const setOnlyToReview = (v: boolean) => patchView({ onlyToReview: v })
  const setActiveTag = (tag: string | null) => patchView({ activeTag: tag })
  const setViewMode = (m: ViewMode) => patchView({ viewMode: m })
  const setStatus = (v: StatusFilter) => patchView({ status: v })
  // เลือกหน่วย/คำยาก = ดูรายการของกลุ่มนั้นทันที
  const pickSituation = (id: string | null) => patchView(id ? { situation: id, viewMode: 'list' } : { situation: null })

  // หน้าปัจจุบัน (pagination) — reset กลับหน้า 1 ทุกครั้งที่ตัวกรอง/ภาษา/คลัง/คำค้นเปลี่ยน
  // ปรับตอน render (เทียบ filterKey กับรอบก่อนหน้า) แทน effect — หลีก setState-in-effect/cascading render
  // (filterKey ใช้คำค้น raw ไม่ใช่ค่า debounce — พิมพ์ปุ๊บรีเซ็ตทันที ไม่รอหน่วง)
  const [page, setPage] = useState(1)
  const filterKey = `${searchQuery}|${activeCode}|${sortMode}|${onlyFavorite}|${onlyToReview}|${activeTag ?? ''}|${situation ?? ''}|${status}`
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey)
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey)
    setPage(1)
  }

  // กรอง + เรียง
  const filters = useMemo(() => ({ q, onlyFavorite, onlyToReview, activeTag, level: null }), [q, onlyFavorite, onlyToReview, activeTag])

  const filteredSentences = useMemo(() => filterVaultList<Sentence>(corpus.sentences, {
    id: (s) => s.id,
    haystack: (s) => index.sentences.get(s.id),
    fav: (s) => s.favorite ?? false,
    toReview: (s) => s.toReview ?? false,
    tags: (s) => s.tags ?? [],
    level: (s) => s.level,
  }, filters, sortMode, SENTENCE_SORT_KEYS).filter((s) => !situation || (situation === LEECH_FILTER ? isLeech(s) : s.category === situation)).filter((s) => matchesStatus(s, status)), [corpus, index, filters, sortMode, situation, status])

  // "เหมือนว่าจะหมายถึง..." — ทำงานเฉพาะตอน no-match ทั้งสองคลัง (เห็นผลใน VaultListState)
  // hasMatch ดูจากผลค้น "เฉพาะ q" ไม่ใช่ list ที่กรองแล้ว — ไม่งั้นเปิดกรองโปรดแล้วคำที่มีจริงโดนเสนอ typo ผิด ๆ
  const typoSuggestions = useMemo(
    () => suggestTypos(q, corpus, hasQMatch(corpus, index, q)),
    [q, corpus, index],
  )

  // ขนาดหน้าตามจอ — เริ่ม PAGE_SIZE ให้ตรง render แรก (SSR ไม่รู้จอ) แล้ววัดจอจริงหลัง mount
  // สลับคลัง/ย่อ-ขยายหน้าต่าง (debounce กันพร้อมกันสุดๆ) ก็ปรับตาม: pageCount เปลี่ยนแล้ว paginate
  // clamp เลขหน้าให้อยู่ในขอบเขตจริงอยู่แล้ว ไม่ต้องรีเซ็ตหน้าเอง
  const [pageSize, setPageSize] = useState(PAGE_SIZE)
  useEffect(() => {
    let timer: number | undefined
    const measure = () => setPageSize(pageSizeForViewport('sentences', window.innerWidth, window.innerHeight))
    measure()
    const onResize = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(measure, 150)
    }
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      window.clearTimeout(timer)
    }
  }, [])

  // แบ่งหน้าจากรายการที่กรองแล้ว — clamp เลขหน้าไว้ในขอบเขตจริงกัน edge case ตอนกรองแบบ real-time
  const effectivePageSize = fitRows ?? pageSize
  const pagedSentences = paginate(filteredSentences, page, effectivePageSize)

  // เจาะเข้า list view ตามคอลเลกชัน — reset ตัวกรองแล้วตั้งค่าให้ตรงชั้นนั้น
  const drillIntoCollection = (id: CollectionId) => {
    patchView({
      situation: null,
      status: 'all',
      activeTag: id === 'movie-quotes' ? 'movie-quote' : null,
      onlyFavorite: false,
      onlyToReview: id === 'to-review',
      viewMode: 'list',
    })
  }

  // ล้างเฉพาะตัวกรองของ list view (แท็ก/โปรด/คั่นหน้า) — คำค้นเป็น state ของ header จึงเคลียร์ที่ต้นทาง
  const resetFilters = () => {
    patchView({ situation: null, status: 'all' })
    setActiveTag(null)
    setOnlyFavorite(false)
    setOnlyToReview(false)
  }

  return {
    // state
    sortMode, setSortMode,
    onlyFavorite, setOnlyFavorite,
    onlyToReview, setOnlyToReview,
    activeTag, setActiveTag,
    situation, pickSituation,
    viewMode, setViewMode,
    status, setStatus,
    page, setPage,
    pageSize: effectivePageSize,
    // derived
    filteredSentences,
    typoSuggestions,
    pagedSentences,
    // actions
    drillIntoCollection,
    resetFilters,
  }
}
