"use client"

// hook: ตัวกรอง/เรียงลำดับ/มุมมอง/หน้าของคลัง + derived lists (กรองแล้ว/แบ่งหน้าแล้ว/คำแนะนำพิมพ์ผิด)
// แยกจาก RiPhSaApp ให้ state การ "ดู" คลังอยู่ที่เดียว (pure logic อยู่ที่ ./vault-query, ./vault-search)
//
// รับ q + index จาก useVaultSearch (ไม่ค้นเองซ้ำ) และคำค้น raw (searchQuery) กับภาษาปัจจุบัน (activeCode)
// จากผู้เรียก — สองค่านี้เป็นเงื่อนไขของการ reset หน้า แต่เจ้าของ state คือ RiPhSaApp

import { useEffect, useMemo, useState } from 'react'
import { hasQMatch, suggestTypos, type SearchIndex } from '@/lib/vault-search'
import {
  filterVaultList, PAGE_SIZE, pageSizeForViewport, paginate, SENTENCE_SORT_KEYS, VOCAB_SORT_KEYS, SORT_MODES,
  type SortMode,
} from '@/lib/vault-query'
import { LEVELS } from '@/lib/level'
import { useLocalStorage } from '@/lib/use-local-storage'
import type { CollectionId } from '@/lib/collections'
import { LEECH_FILTER, isLeech, memoryStatus } from '@/lib/today'
import type { LangData, Level, Sentence, Vocab } from '@/lib/types'

export type ActiveList = 'sentences' | 'vocab'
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
  activeList: ActiveList
  sortMode: SortMode
  onlyFavorite: boolean
  onlyToReview: boolean
  activeTag: string | null
  levelFilter: Level | null
  situation: string | null // หมวดสถานการณ์ (category ของประโยค) จากแถบซ้าย — null = ทั้งหมด
  viewMode: ViewMode
  status: StatusFilter
}
const DEFAULT_VIEW: VaultView = {
  activeList: 'sentences',
  sortMode: 'newest',
  onlyFavorite: false,
  onlyToReview: false,
  activeTag: null,
  levelFilter: null,
  situation: null,
  viewMode: 'list',
  status: 'all',
}

// ค่าจาก localStorage อาจเก่า (schema เปลี่ยน) หรือถูกแก้มือ → ดึงกลับเข้าเซตที่รองรับจริงทุก field
function normalizeView(v: unknown): VaultView {
  const o = (typeof v === 'object' && v !== null ? v : {}) as Partial<VaultView>
  return {
    activeList: o.activeList === 'vocab' ? 'vocab' : 'sentences',
    sortMode: o.sortMode !== undefined && (SORT_MODES as readonly string[]).includes(o.sortMode) ? o.sortMode : 'newest',
    onlyFavorite: o.onlyFavorite === true,
    onlyToReview: o.onlyToReview === true,
    activeTag: typeof o.activeTag === 'string' ? o.activeTag : null,
    levelFilter: o.levelFilter !== null && o.levelFilter !== undefined && (LEVELS as readonly number[]).includes(o.levelFilter) ? o.levelFilter : null,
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
  const { activeList, sortMode, onlyFavorite, onlyToReview, activeTag, levelFilter, situation, viewMode, status } = normalizeView(storedView)
  // setter ทั้งหมดเป็น patch ของก้อน (รับค่าใหม่ตรงๆ ตาม API เดิม) — เขียน localStorage ครั้งเดียวต่อการเปลี่ยน
  // ต้อง patch แบบ functional เท่านั้น: handler เดียวมักเรียกหลาย setter ติดกัน (เช่น onPickList = setViewMode
  // + setActiveList, drillIntoCollection = reset 4 ตัว + set) — ถ้าหยิบ base จาก storedView ตอน render รอบเขียน
  // ถัดไปจะทับค่าของรอบก่อนด้วย base เก่า (คลิกแท็บตอนอยู่ shelves แล้วออกจาก shelves ไม่ได้)
  const patchView = (patch: Partial<VaultView>) => setStoredView((prev) => ({ ...normalizeView(prev), ...patch }))
  const setActiveList = (l: ActiveList) => patchView({ activeList: l })
  const setSortMode = (m: SortMode) => patchView({ sortMode: m })
  const setOnlyFavorite = (v: boolean) => patchView({ onlyFavorite: v })
  const setOnlyToReview = (v: boolean) => patchView({ onlyToReview: v })
  const setActiveTag = (tag: string | null) => patchView({ activeTag: tag })
  const setLevelFilter = (l: Level | null) => patchView({ levelFilter: l })
  const setViewMode = (m: ViewMode) => patchView({ viewMode: m })
  const setStatus = (v: StatusFilter) => patchView({ status: v })
  // เลือกหมวดสถานการณ์ = ดูรายการประโยคของหมวดนั้นทันที (สถานการณ์มีแต่ในประโยค)
  // "คำยาก" (LEECH_FILTER) มีทั้งประโยคและคำศัพท์ → คงคลังที่ดูอยู่ ไม่บังคับไปแท็บประโยค
  const pickSituation = (id: string | null) =>
    patchView(
      id === LEECH_FILTER ? { situation: id, viewMode: 'list' }
        : id ? { situation: id, activeList: 'sentences', viewMode: 'list' }
          : { situation: null },
    )

  // หน้าปัจจุบัน (pagination) — reset กลับหน้า 1 ทุกครั้งที่ตัวกรอง/ภาษา/คลัง/คำค้นเปลี่ยน
  // ปรับตอน render (เทียบ filterKey กับรอบก่อนหน้า) แทน effect — หลีก setState-in-effect/cascading render
  // (filterKey ใช้คำค้น raw ไม่ใช่ค่า debounce — พิมพ์ปุ๊บรีเซ็ตทันที ไม่รอหน่วง)
  const [page, setPage] = useState(1)
  const filterKey = `${searchQuery}|${activeCode}|${activeList}|${sortMode}|${onlyFavorite}|${onlyToReview}|${activeTag ?? ''}|${levelFilter ?? ''}|${situation ?? ''}|${status}`
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey)
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey)
    setPage(1)
  }

  // คลังนี้มีข้อมูลระดับไหม — ไม่มีเลยซ่อนชิปกรองระดับ (กัน UI ตายที่กดแล้วเห็น 0 รายการ)
  const hasLevels = useMemo(
    () => corpus.sentences.some((s) => s.level !== undefined) || corpus.vocab.some((v) => v.level !== undefined),
    [corpus],
  )

  // guard ค่าจาก UI ให้อยู่ในเซตจริง (null = ทุกระดับ)
  const changeLevel = (l: Level | null) => setLevelFilter(l === null || (LEVELS as readonly number[]).includes(l) ? l : null)

  // กรอง + เรียง (โครงเดียวทั้งสองคลัง — ต่างกันแค่ selectors กับ sort keys)
  const filters = useMemo(() => ({ q, onlyFavorite, onlyToReview, activeTag, level: levelFilter }), [q, onlyFavorite, onlyToReview, activeTag, levelFilter])

  const filteredSentences = useMemo(() => filterVaultList<Sentence>(corpus.sentences, {
    id: (s) => s.id,
    haystack: (s) => index.sentences.get(s.id),
    fav: (s) => s.favorite ?? false,
    toReview: (s) => s.toReview ?? false,
    tags: (s) => s.tags ?? [],
    level: (s) => s.level,
  }, filters, sortMode, SENTENCE_SORT_KEYS).filter((s) => !situation || (situation === LEECH_FILTER ? isLeech(s) : s.category === situation)).filter((s) => matchesStatus(s, status)), [corpus, index, filters, sortMode, situation, status])

  const filteredVocab = useMemo(() => filterVaultList<Vocab>(corpus.vocab, {
    id: (v) => v.id,
    haystack: (v) => index.vocab.get(v.id),
    fav: (v) => v.favorite ?? false,
    toReview: (v) => v.toReview ?? false,
    tags: (v) => v.tags ?? [],
    level: (v) => v.level,
  }, filters, sortMode, VOCAB_SORT_KEYS).filter((v) => situation !== LEECH_FILTER || isLeech(v)).filter((v) => matchesStatus(v, status)), [corpus, index, filters, sortMode, situation, status])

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
    const measure = () => setPageSize(pageSizeForViewport(activeList, window.innerWidth, window.innerHeight))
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
  }, [activeList])

  // แบ่งหน้าจากรายการที่กรองแล้ว — clamp เลขหน้าไว้ในขอบเขตจริงกัน edge case ตอนกรองแบบ real-time
  const effectivePageSize = fitRows ?? pageSize
  const pagedSentences = paginate(filteredSentences, page, effectivePageSize)
  const pagedVocab = paginate(filteredVocab, page, effectivePageSize)
  const activePaged = activeList === 'sentences' ? pagedSentences : pagedVocab

  // เจาะเข้า list view ตามคอลเลกชัน — reset ตัวกรองแล้วตั้งค่าให้ตรงชั้นนั้น
  const drillIntoCollection = (id: CollectionId) => {
    patchView({ situation: null, status: 'all' })
    setActiveTag(null)
    setOnlyFavorite(false)
    setOnlyToReview(false)
    setLevelFilter(null)
    switch (id) {
      case 'vocabulary':
        setActiveList('vocab')
        break
      case 'sentences':
        setActiveList('sentences')
        break
      case 'movie-quotes':
        setActiveList('sentences')
        setActiveTag('movie-quote')
        break
      case 'daily':
        // ตัวกรองตาม category เลิกใช้แล้ว → เจาะเข้ามาแล้วเห็นประโยคทั้งหมด (ชั้นเองยังคัดเฉพาะ daily อยู่)
        setActiveList('sentences')
        break
      case 'to-review':
        // ข้ามสอง type → คง activeList เดิม แล้วเปิดเฉพาะกรอง toReview
        setOnlyToReview(true)
        break
    }
    setViewMode('list')
  }

  // ล้างเฉพาะตัวกรองของ list view (แท็ก/โปรด/คั่นหน้า/ระดับ) — คำค้นเป็น state ของ header จึงเคลียร์ที่ต้นทาง
  const resetFilters = () => {
    patchView({ situation: null, status: 'all' })
    setActiveTag(null)
    setOnlyFavorite(false)
    setOnlyToReview(false)
    setLevelFilter(null)
  }

  return {
    // state
    activeList, setActiveList,
    sortMode, setSortMode,
    onlyFavorite, setOnlyFavorite,
    onlyToReview, setOnlyToReview,
    activeTag, setActiveTag,
    levelFilter, changeLevel,
    situation, pickSituation,
    hasLevels,
    viewMode, setViewMode,
    status, setStatus,
    page, setPage,
    pageSize: effectivePageSize,
    // derived
    filteredSentences,
    filteredVocab,
    typoSuggestions,
    pagedSentences,
    pagedVocab,
    activePaged,
    // actions
    drillIntoCollection,
    resetFilters,
  }
}
