"use client"

// hook: ตัวกรอง/เรียงลำดับ/มุมมอง/หน้าของคลัง + derived lists (กรองแล้ว/แบ่งหน้าแล้ว/คำแนะนำพิมพ์ผิด)
// แยกจาก RiPhSaApp ให้ state การ "ดู" คลังอยู่ที่เดียว (pure logic อยู่ที่ ./vault-query, ./vault-search)
//
// รับ q + index จาก useVaultSearch (ไม่ค้นเองซ้ำ) และคำค้น raw (searchQuery) กับภาษาปัจจุบัน (activeCode)
// จากผู้เรียก — สองค่านี้เป็นเงื่อนไขของการ reset หน้า แต่เจ้าของ state คือ RiPhSaApp

import { useMemo, useState } from 'react'
import { hasQMatch, suggestTypos, type SearchIndex } from '@/lib/vault-search'
import {
  filterVaultList, paginate, SENTENCE_SORT_KEYS, VOCAB_SORT_KEYS,
  type SortMode,
} from '@/lib/vault-query'
import type { CollectionId } from '@/lib/collections'
import type { LangData, Sentence, Vocab } from '@/lib/types'

export type ActiveList = 'sentences' | 'vocab'
export type ViewMode = 'list' | 'shelves'

export function useVaultQuery({ searchQuery, activeCode, corpus, q, index }: {
  searchQuery: string // คำค้น raw จาก header (ยังไม่ debounce/normalize)
  activeCode: string // ภาษาที่กำลังดู
  corpus: LangData // คลังของภาษานั้น (ผ่าน optimistic + normalize แล้ว)
  q: string // คำค้นที่ searchNorm แล้ว (จาก useVaultSearch)
  index: SearchIndex // ดัชนีค้นหาของ corpus (จาก useVaultSearch)
}) {
  // state ตัวกรอง/เรียง/มุมมอง
  const [activeList, setActiveList] = useState<ActiveList>('sentences')
  const [sortMode, setSortMode] = useState<SortMode>('newest')
  const [onlyFavorite, setOnlyFavorite] = useState(false)
  const [onlyToReview, setOnlyToReview] = useState(false)
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<ViewMode>('list')

  // หน้าปัจจุบัน (pagination) — reset กลับหน้า 1 ทุกครั้งที่ตัวกรอง/ภาษา/คลัง/คำค้นเปลี่ยน
  // ปรับตอน render (เทียบ filterKey กับรอบก่อนหน้า) แทน effect — หลีก setState-in-effect/cascading render
  // (filterKey ใช้คำค้น raw ไม่ใช่ค่า debounce — พิมพ์ปุ๊บรีเซ็ตทันที ไม่รอหน่วง)
  const [page, setPage] = useState(1)
  const filterKey = `${searchQuery}|${activeCode}|${activeList}|${sortMode}|${onlyFavorite}|${onlyToReview}|${activeTag ?? ''}`
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey)
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey)
    setPage(1)
  }

  // กรอง + เรียง (โครงเดียวทั้งสองคลัง — ต่างกันแค่ selectors กับ sort keys)
  const filters = useMemo(() => ({ q, onlyFavorite, onlyToReview, activeTag }), [q, onlyFavorite, onlyToReview, activeTag])

  const filteredSentences = useMemo(() => filterVaultList<Sentence>(corpus.sentences, {
    id: (s) => s.id,
    haystack: (s) => index.sentences.get(s.id),
    fav: (s) => s.favorite ?? false,
    toReview: (s) => s.toReview ?? false,
    tags: (s) => s.tags ?? [],
  }, filters, sortMode, SENTENCE_SORT_KEYS), [corpus, index, filters, sortMode])

  const filteredVocab = useMemo(() => filterVaultList<Vocab>(corpus.vocab, {
    id: (v) => v.id,
    haystack: (v) => index.vocab.get(v.id),
    fav: (v) => v.favorite ?? false,
    toReview: (v) => v.toReview ?? false,
    tags: (v) => v.tags ?? [],
  }, filters, sortMode, VOCAB_SORT_KEYS), [corpus, index, filters, sortMode])

  // "เหมือนว่าจะหมายถึง..." — ทำงานเฉพาะตอน no-match ทั้งสองคลัง (เห็นผลใน VaultListState)
  // hasMatch ดูจากผลค้น "เฉพาะ q" ไม่ใช่ list ที่กรองแล้ว — ไม่งั้นเปิดกรองโปรดแล้วคำที่มีจริงโดนเสนอ typo ผิด ๆ
  const typoSuggestions = useMemo(
    () => suggestTypos(q, corpus, hasQMatch(corpus, index, q)),
    [q, corpus, index],
  )

  // แบ่งหน้าจากรายการที่กรองแล้ว — clamp เลขหน้าไว้ในขอบเขตจริงกัน edge case ตอนกรองแบบ real-time
  const pagedSentences = paginate(filteredSentences, page)
  const pagedVocab = paginate(filteredVocab, page)
  const activePaged = activeList === 'sentences' ? pagedSentences : pagedVocab

  // เจาะเข้า list view ตามคอลเลกชัน — reset ตัวกรองแล้วตั้งค่าให้ตรงชั้นนั้น
  const drillIntoCollection = (id: CollectionId) => {
    setActiveTag(null)
    setOnlyFavorite(false)
    setOnlyToReview(false)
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

  // ล้างเฉพาะตัวกรองของ list view (แท็ก/โปรด/คั่นหน้า) — คำค้นเป็น state ของ header จึงเคลียร์ที่ต้นทาง
  const resetFilters = () => {
    setActiveTag(null)
    setOnlyFavorite(false)
    setOnlyToReview(false)
  }

  return {
    // state
    activeList, setActiveList,
    sortMode, setSortMode,
    onlyFavorite, setOnlyFavorite,
    onlyToReview, setOnlyToReview,
    activeTag, setActiveTag,
    viewMode, setViewMode,
    page, setPage,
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
