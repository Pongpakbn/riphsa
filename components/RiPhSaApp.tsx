"use client"

import { useCallback, useState, useTransition, useOptimistic, useEffect, useMemo, useRef } from 'react'
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Plus, Search, Star, LogOut, GraduationCap, ChevronDown, Tags, Bookmark, Sparkles, Database } from 'lucide-react'
import SentenceCard from "@/components/SentenceCard"
import VocabCard from "@/components/VocabCard"
import ThemeToggle from "@/components/ThemeToggle"
import Flag from "@/components/Flag"
import EntryFormDialog, { type EntryFormIntent } from "@/components/EntryFormDialog"
import ConfirmDialog from "@/components/ConfirmDialog"
import ReviewDialog from "@/components/ReviewDialog"
import LookupDialog from "@/components/LookupDialog"
import RephraseDialog from "@/components/RephraseDialog"
import ManageDataDialog from "@/components/ManageDataDialog"
import OnlineLookup from "@/components/OnlineLookup"
import CollectionShelves from "@/components/CollectionShelves"
import { type CollectionId, type ShelfItem } from "@/lib/collections"
import { SpeakResultContext, speakScoreMeta, SpeakDiff, type SpeakResult } from "@/components/SpeakButton"
import { VoiceInput } from "@/components/VoiceInput"
import { cn, searchNorm } from "@/lib/utils"
import { useLocalStorage } from "@/lib/use-local-storage"
import { toast } from "@/lib/toast"
import type { Sentence, Vocab, LangData } from "@/lib/types"
import { LANGUAGES, LANG_BY_CODE, SCENARIOS, SCENARIO_BY_ID } from "@/lib/languages"
import { normalizeLangData } from "@/lib/data"
import {
  upsertSentence, deleteSentence as deleteSentenceAction,
  upsertVocab, deleteVocab as deleteVocabAction,
  toggleSentenceFavorite, toggleVocabFavorite,
  toggleSentenceToReview, toggleVocabToReview,
  loadLangCorpus,
} from "@/lib/db/actions"
import { logout } from "@/app/login/actions"

// ชนิดข้อมูล (Sentence, Vocab, LangData) อยู่ใน lib/types.ts — import มาใช้ร่วมกับ component

// รายการภาษา + สถานการณ์ ย้ายไปรวมที่ lib/languages.ts
// เพื่อให้ RiPhSaApp, การ์ด, ฟอร์ม และโหมดทบทวนใช้ร่วมกัน

// items สำหรับ Select.Root เพื่อให้ trigger แสดง flag + label ของภาษาที่เลือกอัตโนมัติ
const SELECT_ITEMS = LANGUAGES.map((l) => ({
  value: l.code,
  label: (<><Flag cc={l.cc} /> {l.label}</>),
}))

// จัดกลุ่มภาษาตามภูมิภาคสำหรับ dropdown (แบบ SelectScrollable ของ shadcn — กลุ่ม + scroll)
const LANG_GROUPS = [
  { label: 'เอเชีย', codes: ['ja', 'ko', 'zh', 'id'] },
  { label: 'ยุโรป', codes: ['en', 'de', 'fr', 'es', 'it', 'pt', 'ru'] },
]

// กลุ่มภาษาที่ "เปิดใช้" เท่านั้นที่จะโผล่ใน dropdown (enabled ที่ lib/languages.ts)
// ซ่อน stub ที่ยังไม่มีเนื้อหาจริงออกจาก dropdown กันรก — ข้ามกลุ่มที่ว่างไปด้วย
const VISIBLE_LANG_GROUPS = LANG_GROUPS
  .map((g) => ({ ...g, codes: g.codes.filter((c) => LANG_BY_CODE[c]?.enabled) }))
  .filter((g) => g.codes.length > 0)

// เรียง array ตาม key สตริง + ทิศทาง (locale-aware, numeric) — คืน array ใหม่ ไม่แก้ของเดิม
function sortStr<T>(items: T[], key: (t: T) => string, dir: 'asc' | 'desc'): T[] {
  const arr = [...items]
  arr.sort((a, b) => {
    const c = key(a).localeCompare(key(b), undefined, { sensitivity: 'base', numeric: true })
    return dir === 'asc' ? c : -c
  })
  return arr
}

// จำนวนรายการต่อหน้า (pagination) — กันรายการยาวจนเลื่อนไม่จบ
const PAGE_SIZE = 8

// รายการ "ล่าสุด" บนหน้าหลัก — ข้อความที่เพิ่งกดฟัง ไว้กดซ้ำทันทีตอนคุยจริง (dedup + cap 12)
type RecentPlayed = { text: string; langCode: string; ts: number }
const RECENT_PLAYED_KEY = 'riphsa:recent-played'
const EMPTY_RECENT: RecentPlayed[] = []

// หน้าที่จะแสดงใน pager: รวมหน้าแรก/หน้าสุดท้าย และ current ± span — ใส่ … ตรงช่องว่างระหว่างหน้าที่ตัดออก
function pageWindow(current: number, total: number, span = 2): (number | '…')[] {
  const set = new Set<number>([1, total])
  for (let p = current - span; p <= current + span; p++) {
    if (p >= 1 && p <= total) set.add(p)
  }
  const sorted = [...set].sort((a, b) => a - b)
  const out: (number | '…')[] = []
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) out.push('…')
    out.push(sorted[i])
  }
  return out
}

// ตัวควบคุม pagination — ปุ่มเลขหน้าเรียงกัน โดยหน้าปัจจุบันเป็นช่องใส่เลข (พิมพ์แล้วกด Enter/blur เพื่อกระโดด)
function Pagination({ current, pageCount, onPageChange }: {
  current: number
  pageCount: number
  onPageChange: (p: number) => void
}) {
  const [draft, setDraft] = useState(String(current))
  // sync เลขในช่องเมื่อหน้าเปลี่ยนจากข้างนอก (เช่น reset ตอนกรอง หรือ กดปุ่มเลขอื่น)
  // ปรับตอน render (เทียบค่า current กับรอบก่อนหน้า) แทน effect — หลีก setState-in-effect/cascading render
  const [lastCurrent, setLastCurrent] = useState(current)
  if (current !== lastCurrent) {
    setLastCurrent(current)
    setDraft(String(current))
  }

  if (pageCount <= 1) return null

  const go = (p: number) => onPageChange(Math.max(1, Math.min(pageCount, p)))
  const commit = () => {
    const n = parseInt(draft, 10)
    if (Number.isFinite(n)) go(n)
    else setDraft(String(current))
  }

  const numBtn = "h-8 min-w-8 px-1 inline-flex items-center justify-center rounded-md border border-border/60 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors tabular-nums"

  return (
    <div className="flex items-center justify-center sm:justify-end gap-1 mt-5 flex-wrap">
      {pageWindow(current, pageCount).map((p, i) =>
        p === '…' ? (
          <span key={`gap-${i}`} className="px-0.5 text-xs text-muted-foreground">…</span>
        ) : p === current ? (
          <input
            key="current"
            type="text"
            inputMode="numeric"
            value={draft}
            onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ''))}
            onBlur={commit}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
            aria-label="หน้าปัจจุบัน — พิมพ์เลขหน้าแล้วกด Enter เพื่อกระโดด"
            className="h-8 w-9 text-center rounded-md border border-primary/60 bg-primary/5 text-xs font-semibold text-foreground tabular-nums focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary"
          />
        ) : (
          <button key={p} type="button" onClick={() => go(p)} className={numBtn}>
            {p}
          </button>
        ),
      )}
    </div>
  )
}

// คลังทั้งหมด (seed + ของที่ผู้ใช้เพิ่ม) อยู่ใน DB — Server Component (app/page.tsx) อ่านแล้วส่งเข้ามาเป็น prop `seed`
// การเขียน (เพิ่ม/แก้/ลบ/โปรด/import) ผ่าน Server Actions (lib/db/actions.ts) → DB → revalidatePath ทำให้ seed refresh
// ระหว่างรอ server ใช้ useOptimistic แสดงผลลัพธ์ทันที → UI ไม่กระตุก

// key สำหรับเก็บโน้ตด่วน (scratchpad) แยกจากคลังข้อมูล (เก็บใน browser เฉพาะที่)
const SCRATCHPAD_KEY = 'riphsa:scratchpad'

// operation ที่ apply ลง optimistic state ทันที (ก่อน server ตอบ) — แต่ละชนิด map กับ Server Action ตัวหนึ่ง
type OptimisticOp =
  | { kind: "upsert-sentence"; item: Sentence }
  | { kind: "upsert-vocab"; item: Vocab }
  | { kind: "delete-sentence"; id: string }
  | { kind: "delete-vocab"; id: string }
  | { kind: "fav-sentence"; id: string }
  | { kind: "fav-vocab"; id: string }
  | { kind: "review-sentence"; id: string }
  | { kind: "review-vocab"; id: string }

// reducer สำหรับ useOptimistic — ปรับ LangData ของภาษาที่กำลังดูอยู่ (single lang) ไม่แก้ state เดิม
function applyOptimistic(state: LangData, op: OptimisticOp): LangData {
  switch (op.kind) {
    case "upsert-sentence": {
      const exists = state.sentences.some((s) => s.id === op.item.id)
      return { ...state, sentences: exists ? state.sentences.map((s) => (s.id === op.item.id ? op.item : s)) : [op.item, ...state.sentences] }
    }
    case "upsert-vocab": {
      const exists = state.vocab.some((v) => v.id === op.item.id)
      return { ...state, vocab: exists ? state.vocab.map((v) => (v.id === op.item.id ? op.item : v)) : [op.item, ...state.vocab] }
    }
    case "delete-sentence":
      return { ...state, sentences: state.sentences.filter((s) => s.id !== op.id) }
    case "delete-vocab":
      return { ...state, vocab: state.vocab.filter((v) => v.id !== op.id) }
    case "fav-sentence":
      return { ...state, sentences: state.sentences.map((s) => (s.id === op.id ? { ...s, favorite: !(s.favorite ?? false) } : s)) }
    case "fav-vocab":
      return { ...state, vocab: state.vocab.map((v) => (v.id === op.id ? { ...v, favorite: !(v.favorite ?? false) } : v)) }
    case "review-sentence":
      return { ...state, sentences: state.sentences.map((s) => (s.id === op.id ? { ...s, toReview: !(s.toReview ?? false) } : s)) }
    case "review-vocab":
      return { ...state, vocab: state.vocab.map((v) => (v.id === op.id ? { ...v, toReview: !(v.toReview ?? false) } : v)) }
  }
}

// debounce: คืนค่าที่ delay หน่วงไว้ — ใช้กับช่องค้นหา กัน filter รันทุก keystroke บนคลังใหญ่ (O(n) ต่อรอบ)
function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(t)
  }, [value, delayMs])
  return debounced
}

export default function RiPhSaApp({ seed, defaultLang }: { seed: LangData; defaultLang: string }) {
  // state ค้นหา + ภาษาปัจจุบัน
  const [searchQuery, setSearchQuery] = useState('')
  const [activeCode, setActiveCode] = useState(defaultLang)

  // useTransition สำหรับ Server Actions (เขียน DB) — pending = กำลังรอ server ตอบ
  const [pending, startTransition] = useTransition()

  // คลังที่โหลดแล้วต่อภาษา — key = lang code, value = LangData
  // เริ่มจากภาษา default (preload ฝั่ง server) ภาษาอื่นโหลด on-demand เมื่อสลับ
  const [loaded, setLoaded] = useState<Record<string, LangData>>({ [defaultLang]: seed })
  // track ภาษาที่กำลัง fetch อยู่ (ref — กัน double-fetch, ไม่ trigger render)
  const inflight = useRef<string | null>(null)

  // โหลดคลังภาษาที่สลับไป (ถ้ายังไม่มี) — ฝั่ง server ผ่าน loadLangCorpus
  // track request ล่าสุดกัน race (สลับเร็วๆ หลายครั้ง → เอาผลของคำขอล่าสุด)
  const loadReqId = useRef(0)
  useEffect(() => {
    if (loaded[activeCode] || inflight.current === activeCode) return
    const reqId = ++loadReqId.current
    inflight.current = activeCode
    startTransition(async () => {
      const data = await loadLangCorpus(activeCode)
      // ถ้าสลับไปภาษาอื่นระหว่างรอ → ทิ้งผลเก่า ไม่ update state
      if (reqId !== loadReqId.current) return
      setLoaded((prev) => ({ ...prev, [activeCode]: data }))
      if (inflight.current === activeCode) inflight.current = null
    })
  }, [activeCode, loaded])

  // optimistic layer: แสดงผลจากตัวนี้แทนคลังจริง → เขียนแล้ว UI อัปเดตทันทีก่อน server ตอบ
  // base = คลังของภาษาที่กำลังดู (fallback empty ถ้ายังไม่โหลด)
  // สำคัญ: ภาษา default อ้าง seed ตรงๆ เพราะ revalidatePath ส่ง seed ใหม่มาทุกครั้งที่เขียน DB
  // → useOptimistic reconcile กลับได้ถูกต้อง (ลบ/แก้ แล้วไม่โผล่กลับ)
  // ห้ามใช้ loaded[defaultLang] ตรงนี้ — loaded init จาก seed ครั้งเดียวตอน mount แล้วไม่ sync อีก
  const base: LangData = activeCode === defaultLang ? seed : (loaded[activeCode] ?? { sentences: [], vocab: [] })
  const [optimisticData, addOptimistic] = useOptimistic<LangData, OptimisticOp>(base, applyOptimistic)
  // loading = transition กำลังรัน และภาษานี้ยังไม่มีข้อมูล (write actions ก็ใช้ transition แต่ตอนนั้น loaded มีอยู่แล้ว → ไม่ติด)
  const isLoadingThisLang = pending && !loaded[activeCode]

  // Dialog ฟอร์ม (เพิ่ม/แก้) — เปิดด้วย "intent" ที่บอกว่าจะเพิ่ม/แก้อะไร
  // openNonce เปลี่ยนทุกครั้งที่เปิด → ส่งเป็น key ให้ EntryFormDialog remount แล้ว lazy-init ฟอร์มใหม่จาก intent
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [dialogIntent, setDialogIntent] = useState<EntryFormIntent | null>(null)
  const [openNonce, setOpenNonce] = useState(0)

  // Dialog ยืนยันการลบ (แทน window.confirm)
  const [confirmDel, setConfirmDel] = useState<{ kind: "delete-sentence" | "delete-vocab"; id: string } | null>(null)

  // state ตัวกรอง/เรียง/มุมมอง
  const [activeCategory, setActiveCategory] = useState('all')
  const [activeList, setActiveList] = useState<'sentences' | 'vocab'>('sentences')
  const [sortMode, setSortMode] = useState<'newest' | 'oldest' | 'az' | 'thai'>('newest')
  const [onlyFavorite, setOnlyFavorite] = useState(false)
  const [onlyToReview, setOnlyToReview] = useState(false)
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'list' | 'shelves'>('list')

  // Scratchpad ย่อได้ (ปิดเริ่มต้น — ไม่ให้กินพื้นที่เหนือเนื้อหาหลัก) + เปิด/ปิดโหมดทบทวน
  const [scratchpadOpen, setScratchpadOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [lookupOpen, setLookupOpen] = useState(false) // dialog "แปลออนไลน์" (การกระทำหลัก)
  const [rephraseTarget, setRephraseTarget] = useState<Sentence | null>(null) // dialog "พูดอีกแบบ"
  const [manageDataOpen, setManageDataOpen] = useState(false) // dialog "จัดการข้อมูล" (import/export)

  // ผลฝึกพูดล่าสุด — SpeakButton ส่งขึ้นผ่าน SpeakResultContext → แสดงใน column ขวา (aside)
  const [speakResult, setSpeakResult] = useState<SpeakResult | null>(null)
  const speakMeta = speakResult ? speakScoreMeta(speakResult.score) : null

  // หน้าปัจจุบัน (pagination) — reset กลับหน้า 1 ทุกครั้งที่ตัวกรอง/ภาษา/คลัง/คำค้นเปลี่ยน
  // ปรับตอน render (เทียบ filterKey กับรอบก่อนหน้า) แทน effect — หลีก setState-in-effect/cascading render
  const [page, setPage] = useState(1)
  const filterKey = `${searchQuery}|${activeCode}|${activeCategory}|${activeList}|${sortMode}|${onlyFavorite}|${onlyToReview}|${activeTag ?? ''}`
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey)
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey)
    setPage(1)
  }

  // โน้ตด่วน (scratchpad) — เก็บถาวรใน localStorage แยกจากคลังข้อมูลหลัก
  const [scratchpad, setScratchpad] = useLocalStorage<string>(SCRATCHPAD_KEY, '')

  // รายการ "ล่าสุด" — ข้อความที่เพิ่งกดฟัง (บันทึกใน handleSpeak) ไว้กดซ้ำได้ทันที
  const [recentPlayed, setRecentPlayed] = useLocalStorage<RecentPlayed[]>(RECENT_PLAYED_KEY, EMPTY_RECENT)

  // ข้อมูลของภาษาที่กำลังดู — normalize เติม field ใหม่ (favorite/tags/createdAt) ให้ครบ
  // มาจาก optimistic layer (single lang) แล้ว normalize ทีเดียว
  const current: LangData = useMemo(() => normalizeLangData(optimisticData), [optimisticData])
  const activeLang = LANG_BY_CODE[activeCode]

  // ---- เปิด Dialog ฟอร์ม: ตั้ง intent + เพิ่ม nonce (remount) + เปิด ----
  // useCallback เพื่อให้ openAdd* คงตัว → effect คีย์ลัด (ด้านล่าง) ไม่ต้อง re-bind ทุก render
  const openForm = useCallback((intent: EntryFormIntent) => {
    setDialogIntent(intent)
    setOpenNonce((n) => n + 1)
    setIsFormOpen(true)
  }, [])
  const openAddSentence = useCallback(() => openForm({ kind: "add-sentence" }), [openForm])
  const openEditSentence = (item: Sentence) => openForm({ kind: "edit-sentence", item })
  const openAddVocab = useCallback(() => openForm({ kind: "add-vocab" }), [openForm])
  const openEditVocab = (item: Vocab) => openForm({ kind: "edit-vocab", item })

  // เอาข้อความใน scratchpad ไปเปิดฟอร์มเพิ่มประโยค (preload) — โหมดนี้ Dialog จะแจ้งกลับให้ล้าง scratchpad หลังบันทึกจริง
  const addFromScratchpad = () => {
    const text = scratchpad.trim()
    if (!text) return
    openForm({ kind: "add-sentence", prefill: text, fromScratchpad: true })
  }
  const clearScratchpad = () => setScratchpad('')

  // คีย์ลัด: "/" = โฟกัสช่องค้นหา, "n" = เพิ่มรายการใหม่ (ตามคลังที่กำลังดู) — ข้ามตอนกำลังพิมพ์/เปิด Dialog
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (isFormOpen || reviewOpen || confirmDel) return
      const t = e.target as HTMLElement | null
      const typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
      if (typing) return
      if (e.key === '/') {
        e.preventDefault()
        document.getElementById('search-input')?.focus()
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault()
        ;(activeList === 'vocab' ? openAddVocab : openAddSentence)()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeList, isFormOpen, reviewOpen, confirmDel, openAddSentence, openAddVocab])

  // gimmick "Atelier": ฉีดสี accent ตามภาษาที่เลือกลง CSS var --lang-accent (ดาวโปรด/แถบ progress/selection)
  useEffect(() => {
    const accent = LANG_BY_CODE[activeCode]?.accent
    if (accent) document.documentElement.style.setProperty('--lang-accent', accent)
  }, [activeCode])

  // หลังเขียน DB: ภาษา default reconcile ผ่าน seed อัตโนมัติ (revalidatePath)
  // ภาษาอื่นที่โหลด on-demand ต้อง refresh loaded[activeCode] เอง ไม่งั้น useOptimistic
  // จะคืนค่าเก่าตอน transition จบ → ลบ/แก้/สลับโปรด แล้วโผล่กลับเหมือนไม่ได้ทำ
  const refreshAfterWrite = async () => {
    if (activeCode === defaultLang) return
    const data = await loadLangCorpus(activeCode)
    setLoaded((prev) => ({ ...prev, [activeCode]: data }))
  }

  // ---- บันทึก (Dialog ประกอบ item สมบูรณ์ส่งมา) → optimistic + Server Action ----
  const saveSentence = (item: Sentence) => {
    startTransition(async () => {
      try {
        addOptimistic({ kind: "upsert-sentence", item })
        await upsertSentence(activeCode, item)
        await refreshAfterWrite()
        toast("บันทึกประโยคแล้ว")
      } catch {
        toast("บันทึกประโยคไม่สำเร็จ", { tone: "error" })
      }
    })
  }
  const saveVocab = (item: Vocab) => {
    startTransition(async () => {
      try {
        addOptimistic({ kind: "upsert-vocab", item })
        await upsertVocab(activeCode, item)
        await refreshAfterWrite()
        toast("บันทึกคำศัพท์แล้ว")
      } catch {
        toast("บันทึกคำศัพท์ไม่สำเร็จ", { tone: "error" })
      }
    })
  }

  // ---- ลบ: แค่ขอยืนยันก่อน (เปิด ConfirmDialog) ----
  const requestDeleteSentence = (id: string) => setConfirmDel({ kind: "delete-sentence", id })
  const requestDeleteVocab = (id: string) => setConfirmDel({ kind: "delete-vocab", id })
  // กดยืนยันแล้ว → optimistic + Server Action
  const confirmDelete = () => {
    if (!confirmDel) return
    const { kind, id } = confirmDel
    startTransition(async () => {
      try {
        addOptimistic(kind === "delete-sentence" ? { kind: "delete-sentence", id } : { kind: "delete-vocab", id })
        if (kind === "delete-sentence") await deleteSentenceAction(activeCode, id)
        else await deleteVocabAction(activeCode, id)
        await refreshAfterWrite()
        toast(kind === "delete-sentence" ? "ลบประโยคแล้ว" : "ลบคำศัพท์แล้ว")
      } catch {
        toast("ลบไม่สำเร็จ", { tone: "error" })
      }
    })
  }

  // ---- สลับรายการโปรด ----
  const toggleSentenceFav = (id: string) => {
    startTransition(async () => { addOptimistic({ kind: "fav-sentence", id }); await toggleSentenceFavorite(activeCode, id); await refreshAfterWrite() })
  }
  const toggleVocabFav = (id: string) => {
    startTransition(async () => { addOptimistic({ kind: "fav-vocab", id }); await toggleVocabFavorite(activeCode, id); await refreshAfterWrite() })
  }

  // ---- สลับ "คั่นหน้าเพื่อทบทวน" (toReview) ----
  const toggleSentenceReview = (id: string) => {
    startTransition(async () => { addOptimistic({ kind: "review-sentence", id }); await toggleSentenceToReview(activeCode, id); await refreshAfterWrite() })
  }
  const toggleVocabReview = (id: string) => {
    startTransition(async () => { addOptimistic({ kind: "review-vocab", id }); await toggleVocabToReview(activeCode, id); await refreshAfterWrite() })
  }

  // เจาะเข้า list view ตามคอลเลกชัน — reset ตัวกรองแล้วตั้งค่าให้ตรงชั้นนั้น
  const drillIntoCollection = (id: CollectionId) => {
    setActiveCategory('all')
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
        setActiveList('sentences')
        setActiveCategory('daily')
        break
      case 'to-review':
        // ข้ามสอง type → คง activeList เดิม แล้วเปิดเฉพาะกรอง toReview
        setOnlyToReview(true)
        break
      case 'online':
        // ข้ามสอง type → คง activeList เดิม แล้วกรอง tag 'online' (ของที่ save จากการค้นออนไลน์)
        setActiveTag('online')
        break
    }
    setViewMode('list')
  }

  // คำที่เคยค้น (chip "ล่าสุด") → ตั้งคำค้น + ภาษา ให้ตรง แล้ว OnlineLookup จะถูก remount + โหลด cache เอง
  const pickRecent = useCallback((q: string, langCode: string) => {
    setActiveCode(langCode)
    setSearchQuery(q)
  }, [])

  // ฟังก์ชันระบบอ่านออกเสียง (TTS) — cancel เสียงเดิมก่อนเริ่มใหม่ + เลือก voice ตามภาษาที่เลือก
  const handleSpeak = useCallback((text: string, opts?: { rate?: number; lang?: string }) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return
    const synth = window.speechSynthesis
    synth.cancel() // ตัดเสียงที่กำลังเล่น/ต่อคิวเดิม กันซ้อนกันเวลากดรัวๆ
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.rate = Math.max(0.5, Math.min(2, opts?.rate ?? 1))
    // เลือกเสียงตามภาษา — ถ้าระบุ opts.lang (เช่น chip "ล่าสุด" ของภาษาอื่น) ใช้ของภาษานั้น ไม่ใช่ activeLang
    const tts = opts?.lang ? LANG_BY_CODE[opts.lang]?.tts : activeLang?.tts
    if (tts) {
      utterance.lang = tts
      // เลือก voice ที่ตรีภาษา ถ้ามี — ไม่งั้น browser ใช้ default ซึ่งอาจผิดภาษา
      // (getVoices() อาจว่างตอนโหลดครั้งแรก; ในกรณีนั้น lang hint จะทำหน้าที่เลือกให้อยู่แล้ว)
      const voices = synth.getVoices()
      const base = tts.split("-")[0]
      const match = voices.find((v) => v.lang === tts) ?? voices.find((v) => v.lang.startsWith(base))
      if (match) utterance.voice = match
    }
    synth.speak(utterance)
    // บันทึก "ล่าสุด" — ข้อความที่เพิ่งเล่น ไว้กดซ้ำได้ทันทีตอนคุยจริง (dedup + cap 12)
    const code = opts?.lang ?? activeCode
    const trimmed = text.trim()
    if (trimmed) {
      setRecentPlayed((prev) => {
        const filtered = prev.filter((r) => !(r.text === trimmed && r.langCode === code))
        return [{ text: trimmed.slice(0, 120), langCode: code, ts: Date.now() }, ...filtered].slice(0, 12)
      })
    }
  }, [activeLang?.tts, activeCode, setRecentPlayed])

  // กรอง + เรียงลำดับ — ใช้ร่วมกับ search/category/โปรด/แท็ก และ sortMode
  // q = คำค้นที่ normalize แล้ว (ลบวรรคตอน/สระมีอักขระ) เพื่อให้ค้นด้วยเสียงตรงแม้ speech ไม่ส่งเครื่องหมาย
  // debounce คำค้น 250ms ก่อน filter (คลังใหญ่ขึ้น → O(n) scan ต่อ keystroke หนัก) แล้ว normalize ครั้งเดียวต่อ query
  const debouncedQuery = useDebounced(searchQuery, 250)
  const q = useMemo(() => searchNorm(debouncedQuery), [debouncedQuery])

  // ข้อมูลสำหรับมุมมอง shelves — กรองเฉพาะคำค้นเท่านั้น (ไม่เอา filter อื่นของ card เพราะ shelves มีหมวดเป็นของตัวเอง)
  // ทำให้ shelves สอดคล้องกับช่อง search — ช่องว่าง = ภาพรวมทั้งหมด (เหมือนเดิม), พิมพ์ค้น = เห็นการกระจายของผลค้นข้ามหมวด
  const shelvesData: LangData = useMemo(() => q ? {
    sentences: current.sentences.filter((s) => searchNorm(s.sentence).includes(q) || searchNorm(s.thai).includes(q)),
    vocab: current.vocab.filter((v) => searchNorm(v.word).includes(q) || searchNorm(v.thai).includes(q)),
  } : current, [q, current])
  const passesFilters = useCallback((opts: {
    text: string
    thai: string
    fav: boolean
    toReview: boolean
    tags: string[]
    category?: string
  }) => {
    if (q && !searchNorm(opts.text).includes(q) && !searchNorm(opts.thai).includes(q)) return false
    if (onlyFavorite && !opts.fav) return false
    if (onlyToReview && !opts.toReview) return false
    if (activeTag && !opts.tags.includes(activeTag)) return false
    if (opts.category !== undefined && activeCategory !== 'all' && opts.category !== activeCategory) return false
    return true
  }, [q, onlyFavorite, onlyToReview, activeTag, activeCategory])

  const filteredSentences = useMemo(() => {
    const filtered = current.sentences.filter((s) =>
      passesFilters({
        text: s.sentence,
        thai: s.thai,
        fav: s.favorite ?? false,
        toReview: s.toReview ?? false,
        tags: s.tags ?? [],
        category: s.category,
      }),
    )
    if (sortMode === 'newest') return sortStr(filtered, (s) => s.createdAt ?? '', 'desc')
    if (sortMode === 'oldest') return sortStr(filtered, (s) => s.createdAt ?? '', 'asc')
    if (sortMode === 'thai') return sortStr(filtered, (s) => s.thai, 'asc')
    return sortStr(filtered, (s) => s.sentence, 'asc')
  }, [current, passesFilters, sortMode])

  const filteredVocab = useMemo(() => {
    const filtered = current.vocab.filter((v) =>
      passesFilters({
        text: v.word,
        thai: v.thai,
        fav: v.favorite ?? false,
        toReview: v.toReview ?? false,
        tags: v.tags ?? [],
      }),
    )
    if (sortMode === 'newest') return sortStr(filtered, (v) => v.createdAt ?? '', 'desc')
    if (sortMode === 'oldest') return sortStr(filtered, (v) => v.createdAt ?? '', 'asc')
    if (sortMode === 'thai') return sortStr(filtered, (v) => v.thai, 'asc')
    return sortStr(filtered, (v) => v.word, 'asc')
  }, [current, passesFilters, sortMode])

  // แบ่งหน้าจากรายการที่กรองแล้ว — clamp เลขหน้าไว้ในขอบเขตจริง กัน edge case ตอนกรองแบบ real-time
  const pageOf = <T,>(items: T[]) => {
    const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
    const current = Math.min(page, pageCount)
    return { pageCount, current, slice: items.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE) }
  }
  const pagedSentences = pageOf(filteredSentences)
  const pagedVocab = pageOf(filteredVocab)
  const activePaged = activeList === 'sentences' ? pagedSentences : pagedVocab

  // แท็กทั้งหมดที่มีในภาษาปัจจุบัน (รวมประโยค+คำศัพท์) → เป็นตัวเลือกใน Select กรองตามแท็ก
  // memoize บน current (ที่ถูก memo แล้ว) → ไม่คำนวณซ้ำทุก render
  const availableTags = useMemo(() => {
    const set = new Set<string>()
    current.sentences.forEach((s) => (s.tags ?? []).forEach((t) => set.add(t)))
    current.vocab.forEach((v) => (v.tags ?? []).forEach((t) => set.add(t)))
    return [...set].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
  }, [current])

  return (
    <div className="relative min-h-screen bg-background text-foreground overflow-x-hidden">

      {/* พื้นผิวกระดาษเรียบ (paper grain บางๆ) */}
      <div aria-hidden className="paper-grain pointer-events-none fixed inset-0 z-0 opacity-[0.04]" />

      {/* ================= HEADER สีเข้ม (GitHub-style, sticky) — brand + ค้นหา =================
          มือถือ: 2 บรรทัด (brand+ปุ่ม / search เต็ม) — กัน horizontal scroll
          desktop (sm+): 1 บรรทัดเหมือนเดิม */}
      <header className="sticky top-0 z-40 bg-zinc-900 text-zinc-100 border-b border-black/40">
        <div className="w-full px-4 md:px-8 lg:px-12 flex flex-wrap items-center gap-2 py-2 sm:gap-3 sm:flex-nowrap sm:py-0 sm:h-14">
          <span className="font-display text-lg font-bold tracking-tight text-white shrink-0">riphsa</span>
          {/* search: มือถือ → ขึ้นบรรทัดใหม่เต็มความกว้าง (order-last + basis-full);
              desktop → inline ซ้าย (sm:flex-1 sm:max-w-md) */}
          <div className="order-last basis-full sm:order-0 sm:basis-auto sm:flex-1 sm:max-w-md">
            <VoiceInput
              id="search-input"
              value={searchQuery}
              onChange={setSearchQuery}
              onClear={() => setSearchQuery('')}
              lang={activeLang?.tts ?? 'en-US'}
              leadingIcon={<Search className="h-4 w-4" />}
              placeholder="ค้นหาประโยคหรือคำศัพท์..."
              className="w-full h-9 rounded-md bg-white/10 border-white/15 text-zinc-100 placeholder:text-zinc-400 focus-visible:border-white/30 focus-visible:ring-white/20"
            />
          </div>
          {/* แปลออนไลน์ (AI) — การกระทำหลักของ reference tool: เปิดได้ตลอด ไม่ต้องรอค้นคลังไม่เจอ */}
          <button
            type="button"
            onClick={() => setLookupOpen(true)}
            title="แปล/หาประโยคใหม่ด้วย AI (Gemini)"
            aria-label="แปลออนไลน์"
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-white/10 border border-white/15 px-2.5 sm:px-3 text-zinc-200 hover:bg-white/15 hover:text-white transition-colors shrink-0"
          >
            <Sparkles className="h-4 w-4" />
            <span className="hidden sm:inline text-xs font-medium">แปลออนไลน์</span>
          </button>
          {/* spacer ดันกลุ่มขวา (lang/toggle/logout) ชิดขวาบน desktop — ซ่อนมือถือ */}
          <div className="hidden sm:block sm:flex-1" />
          {/* เลือกภาษา */}
          <div className="w-32 sm:w-44 shrink-0">
            <Select
              value={activeCode}
              onValueChange={(v) => {
                if (typeof v !== 'string') return
                setActiveCode(v)
                setSearchQuery('') // เปลี่ยนภาษา → ล้างคำค้นเดิม
              }}
              items={SELECT_ITEMS}
            >
              <SelectTrigger className="w-full h-9 bg-white/10 border-white/15 text-zinc-100 hover:bg-white/15 focus-visible:border-white/30 focus-visible:ring-white/20 [&_svg]:text-zinc-400">
                <SelectValue placeholder="เลือกภาษา" />
              </SelectTrigger>
              <SelectContent align="end" alignItemWithTrigger={false}>
                {VISIBLE_LANG_GROUPS.map((g) => (
                  <SelectGroup key={g.label}>
                    <SelectLabel>{g.label}</SelectLabel>
                    {g.codes.map((code) => {
                      const l = LANG_BY_CODE[code]
                      if (!l) return null
                      return (
                        <SelectItem key={code} value={code}>
                          <Flag cc={l.cc} /> {l.label}
                        </SelectItem>
                      )
                    })}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </div>
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setManageDataOpen(true)}
            aria-label="จัดการข้อมูล (นำเข้า/ส่งออก)"
            title="จัดการข้อมูล (นำเข้า/ส่งออก)"
            className="h-9 w-9 inline-flex items-center justify-center rounded-md text-zinc-300 hover:bg-white/10 hover:text-white transition-colors"
          >
            <Database className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => logout()}
            aria-label="ออกจากระบบ"
            className="h-9 w-9 inline-flex items-center justify-center rounded-md text-zinc-300 hover:bg-white/10 hover:text-white transition-colors"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* ================= เนื้อหาหลัก ================= */}
      {/* มือถือ: ปล่อย flow ตามธรรมชาติ + scroll ทั้งหน้า (min-h) เพื่อให้การ์ด+controls อ่านได้ครบ
          desktop (lg): lock ความสูง + scroll เฉพาะพื้นที่การ์ด/aside (h + overflow-hidden) */}
      <main className="relative z-10 w-full px-4 md:px-8 lg:px-12 py-4 md:py-6 flex flex-col gap-4 min-h-[60vh] lg:min-h-0 lg:h-[calc(100dvh-3.5rem)] lg:overflow-hidden">

        {/* toggle มุมมอง: รายการ / ชั้นหนังสือ */}
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-border/60 p-0.5 bg-card">
            {([
              { id: 'list', th: 'รายการ', en: 'List' },
              { id: 'shelves', th: 'ชั้นหนังสือ', en: 'Shelves' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setViewMode(opt.id)}
                aria-pressed={viewMode === opt.id}
                className={cn(
                  "h-8 rounded px-3 font-semibold text-xs sm:text-sm transition-all flex items-center gap-1.5",
                  viewMode === opt.id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {opt.th}
                <span className={cn("hidden sm:inline font-normal", viewMode === opt.id ? "text-primary-foreground/70" : "text-muted-foreground/60")}>{opt.en}</span>
              </button>
            ))}
          </div>
        </div>

        {/* แถบ "ล่าสุด" — ข้อความที่เพิ่งกดฟัง กดซ้ำได้ทันที ตอบ core loop "ใช้ตอนคุยจริง" */}
        {viewMode === 'list' && recentPlayed.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scroll-faded">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/60 shrink-0">ล่าสุด</span>
            {recentPlayed.map((r, i) => {
              const l = LANG_BY_CODE[r.langCode]
              return (
                <button
                  key={`${r.langCode}-${r.text}-${i}`}
                  type="button"
                  onClick={() => handleSpeak(r.text, { lang: r.langCode })}
                  title={r.text}
                  className="inline-flex items-center gap-1.5 shrink-0 text-xs font-medium px-2.5 py-1.5 rounded-full border border-border/60 bg-background hover:bg-muted text-foreground transition-colors"
                >
                  {l && <Flag cc={l.cc} className="h-3 w-3" />}
                  <span className="truncate max-w-28">{r.text}</span>
                </button>
              )
            })}
            <button
              type="button"
              onClick={() => setRecentPlayed(EMPTY_RECENT)}
              aria-label="ล้างรายการล่าสุด"
              className="shrink-0 text-[10px] font-medium text-muted-foreground/60 hover:text-red-600 px-1.5"
            >
              ล้าง
            </button>
          </div>
        )}

        {/* desktop: การ์ดซ้าย / ตัวเลือก+ปุ่มขวา (sticky) — มือถือ 1 คอลัมน์ (controls อยู่บน การ์ดล่าง) */}
        <SpeakResultContext.Provider value={setSpeakResult}>
        {viewMode === 'list' ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_24rem] lg:items-stretch lg:flex-1 lg:min-h-0">
          {/* ห้ามใส่ lg:sticky/lg:top-* ที่นี่ — ใน layout ความสูงคงที่ + main overflow-hidden มันไม่มี scroll ให้ติด
              แต่จะไปกด aside ลง (offset เท่ากับค่า top) จน toggle ไม่ชิดขอบบนเท่ากับการ์ดด้านซ้าย
              มือถือ: aside อยู่หลังการ์ด (order-2) → ผู้ใช้เห็นเนื้อหาก่อน controls ต่างๆ */}
          <aside className="flex flex-col gap-4 order-2 lg:order-0 lg:col-start-2 lg:row-start-1 lg:self-start lg:max-h-[calc(100vh-5rem)] lg:overflow-y-auto">

          {/* toggle คลัง ประโยค/คำศัพท์ (พร้อมจำนวน) */}
          <Card className="w-full rounded-md p-1">
            <div className="grid grid-cols-2 gap-1">
              {([
                { id: 'sentences', th: 'ประโยค', en: 'Sentences' },
                { id: 'vocab', th: 'คำศัพท์', en: 'Vocabulary' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setActiveList(opt.id)}
                  aria-pressed={activeList === opt.id}
                  className={cn(
                    "h-9 rounded px-3 font-semibold text-xs sm:text-sm transition-all flex items-center justify-center gap-1.5",
                    activeList === opt.id
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {opt.th}
                  <span className={cn("hidden md:inline font-normal", activeList === opt.id ? "text-primary-foreground/70" : "text-muted-foreground/60")}>{opt.en}</span>
                  <span className={cn("hidden sm:inline tabular-nums text-[10px]", activeList === opt.id ? "text-primary-foreground/60" : "text-muted-foreground/50")}>
                    {opt.id === 'sentences' ? current.sentences.length : current.vocab.length}
                  </span>
                </button>
              ))}
            </div>
          </Card>

          {/* Quick Note / Scratchpad — ย่อได้ (ปิดเริ่มต้น) แปะโน้ตด่วนแล้วส่งไปเพิ่มเป็นประโยคได้ */}
          <div className="bg-muted/30 p-3 sm:p-4 rounded-md border border-border/60">
            <div className="flex items-center justify-between px-0.5">
              <button
                type="button"
                onClick={() => setScratchpadOpen((o) => !o)}
                aria-expanded={scratchpadOpen}
                aria-controls="scratchpad-body"
                className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground/90 uppercase tracking-wider hover:text-foreground transition-colors"
              >
                <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", !scratchpadOpen && "-rotate-90")} />
                Quick Note
                {scratchpad && !scratchpadOpen && (
                  <span className="rounded-full bg-primary/15 text-primary px-1.5 py-0.5 text-[10px] font-semibold normal-case tracking-normal">มีโน้ต</span>
                )}
              </button>
              {scratchpad && (
                <button
                  type="button"
                  onClick={clearScratchpad}
                  className="text-[10px] font-medium text-muted-foreground hover:text-red-600"
                >
                  ล้าง
                </button>
              )}
            </div>
            {scratchpadOpen && (
              <div id="scratchpad-body" className="mt-2">
                <Textarea
                  placeholder="ก๊อปปี้ข้อความ หรือโน้ตแปะไว้ตรงนี้ด่วนๆ ก่อนได้เลย..."
                  className="resize-none min-h-40 bg-background border-border/40 focus-visible:ring-1 text-sm rounded-xl p-3"
                  value={scratchpad}
                  onChange={(e) => setScratchpad(e.target.value)}
                />
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full mt-2 rounded-xl h-9 text-sm gap-1.5"
                  onClick={addFromScratchpad}
                  disabled={!scratchpad.trim()}
                >
                  <Plus className="h-4 w-4" /> ส่งไปเพิ่มเป็นประโยค
                </Button>
              </div>
            )}
          </div>

          {/* toolbar: 2 แถว × 2 คอลัมน์ — sort|tag (บน), โปรด|ทบทวน (ล่าง) แบ่งซ้ายขวา */}
          <div className="flex flex-col gap-2">
            {/* sort + tag — ซ้ายขวา */}
            <div className="flex gap-2">
              <div className="flex-1 min-w-0">
                <Select value={sortMode} onValueChange={(v) => { if (typeof v === 'string') setSortMode(v as 'newest' | 'oldest' | 'az' | 'thai') }}>
                  <SelectTrigger className="h-9 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    <SelectItem value="newest">ใหม่ล่าสุด</SelectItem>
                    <SelectItem value="oldest">เก่าสุด</SelectItem>
                    <SelectItem value="az">A-Z</SelectItem>
                    <SelectItem value="thai">คำแปล A-Z</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {availableTags.length > 0 && (
                <div className="flex-1 min-w-0">
                  <Select value={activeTag ?? '__all'} onValueChange={(v) => { if (typeof v === 'string') setActiveTag(v === '__all' ? null : v) }}>
                    <SelectTrigger className="h-9 w-full gap-1.5">
                      <Tags className="h-3.5 w-3.5" />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent alignItemWithTrigger={false}>
                      <SelectItem value="__all">ทุกแท็ก</SelectItem>
                      {availableTags.map((t) => (
                        <SelectItem key={t} value={t}>#{t}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            {/* โปรด + ทบทวน — ซ้ายขวา */}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setOnlyFavorite((v) => !v)}
                aria-pressed={onlyFavorite}
                className={cn(
                  "h-9 flex-1 inline-flex items-center justify-center gap-1.5 px-3 rounded-md border text-xs font-medium transition-colors",
                  onlyFavorite ? "bg-primary/10 border-primary/40 text-primary" : "bg-background border-border/60 text-muted-foreground hover:text-foreground",
                )}
              >
                <Star className={cn("h-3.5 w-3.5", onlyFavorite && "fill-(--lang-accent) text-(--lang-accent)")} /> โปรด
              </button>
              <button
                type="button"
                onClick={() => setOnlyToReview((v) => !v)}
                aria-pressed={onlyToReview}
                className={cn(
                  "h-9 flex-1 inline-flex items-center justify-center gap-1.5 px-3 rounded-md border text-xs font-medium transition-colors",
                  onlyToReview ? "bg-primary/10 border-primary/40 text-primary" : "bg-background border-border/60 text-muted-foreground hover:text-foreground",
                )}
              >
                <Bookmark className={cn("h-3.5 w-3.5", onlyToReview && "fill-(--lang-accent) text-(--lang-accent)")} /> คั่นหน้า
              </button>
              <Button
                type="button"
                variant="outline"
                className="h-9 flex-1 rounded-md text-xs font-medium gap-1.5"
                onClick={() => setReviewOpen(true)}
                disabled={current.sentences.length + current.vocab.length === 0}
                title="ทบทวนประโยคและคำศัพท์ (พลิกการ์ด + ฝึกออกเสียง)"
              >
                <GraduationCap className="h-3.5 w-3.5" /> ทบทวน
              </Button>
            </div>
          </div>

          {/* chip กรองตามสถานการณ์ — แสดงเฉพาะคลังประโยคที่มีข้อมูล */}
          {activeList === 'sentences' && current.sentences.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {[{ id: 'all', label: 'ทั้งหมด' }, ...SCENARIOS].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveCategory(s.id)}
                  aria-pressed={activeCategory === s.id}
                  className={cn(
                    "text-xs font-medium px-3 py-1.5 rounded-full border transition-colors",
                    activeCategory === s.id
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-muted-foreground border-border/60 hover:border-border",
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}

          {/* ผลฝึกพูดล่าสุด — โผล่ที่นี่แทน overlay ติดปุ่ม (กดปุ่มไมค์ในการ์ดแล้ผลจะมาแสดงตรงนี้) */}
          {speakResult && speakMeta && (
            <div className="rounded-md border border-border/60 bg-muted/30 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">ผลฝึกพูด</span>
                <button type="button" onClick={() => setSpeakResult(null)} aria-label="ปิดผลฝึกพูด" className="text-muted-foreground hover:text-foreground leading-none">✕</button>
              </div>
              <p className="mt-1.5 text-sm text-foreground/85 leading-snug">{speakResult.target}</p>
              <span className={cn('inline-block mt-2 text-xs font-semibold px-2 py-0.5 rounded-md', speakMeta.className)}>
                {speakMeta.text} ({speakResult.score}%)
              </span>
              <p className="mt-1.5 text-[10px] text-muted-foreground/60">วัดความถูกต้องของคำที่พูด ไม่ใช่คุณภาพการออกเสียง</p>
              {/* diff ระดับ unit: เขียว=ตรง, แดงขีด=พูดผิด/หาย, อำพัน=พูดเกิน */}
              {speakResult.score < 100 && (
                <p className="text-xs mt-2 leading-relaxed">
                  <SpeakDiff diff={speakResult.diff} />
                </p>
              )}
            </div>
          )}
          </aside>

          {/* การ์ดทางซ้าย */}
          <section className="flex flex-col gap-4 min-w-0 min-h-0 order-1 lg:order-0 lg:col-start-1 lg:row-start-1">
            {/* คลังประโยค */}
            {activeList === 'sentences' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 items-start content-start gap-3 lg:flex-1 lg:min-h-0 lg:overflow-y-auto scroll-faded lg:pr-1">
              {isLoadingThisLang ? (
                <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-foreground/15 col-span-full">
                  <p className="text-sm text-muted-foreground animate-pulse">กำลังโหลดประโยค{activeLang?.label}...</p>
                </div>
              ) : current.sentences.length === 0 ? (
                <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-foreground/15 col-span-full">
                  <p className="text-sm text-muted-foreground">
                    ยังไม่มีประโยคภาษา {activeLang && <Flag cc={activeLang.cc} className="mx-0.5" />} {activeLang?.label}
                  </p>
                  <button
                    type="button"
                    onClick={openAddSentence}
                    className="mt-2 text-sm font-medium text-primary hover:underline"
                  >
                    กดเพื่อเพิ่มประโยคแรก
                  </button>
                </div>
              ) : filteredSentences.length === 0 ? (
                <div className="py-8 px-4 rounded-2xl border border-dashed border-foreground/15 col-span-full space-y-4">
                  <p className="text-sm text-muted-foreground text-center">
                    ไม่พบประโยคที่ตรงกับ “{searchQuery}”
                  </p>
                  {searchQuery.trim() && (
                    <OnlineLookup
                      key={`sentence-${activeCode}-${searchQuery.trim()}`}
                      query={searchQuery.trim()}
                      langCode={activeCode}
                      langLabel={activeLang?.label ?? ''}
                      mode="sentence"
                      onSpeak={handleSpeak}
                      onSaveVocab={saveVocab}
                      onSaveSentence={saveSentence}
                      onPickRecent={pickRecent}
                    />
                  )}
                </div>
              ) : (
                pagedSentences.slice.map((item, i) => (
                  <div key={item.id} className="animate-rise h-full" style={{ animationDelay: `${Math.min(i, 6) * 55}ms` }}>
                    <SentenceCard
                      item={item}
                      scenarioLabel={SCENARIO_BY_ID[item.category]?.label}
                      tts={activeLang?.tts ?? 'en-US'}
                      onSpeak={handleSpeak}
                      onEdit={openEditSentence}
                      onDelete={requestDeleteSentence}
                      onPickCategory={setActiveCategory}
                      onToggleFavorite={toggleSentenceFav}
                      onToggleToReview={toggleSentenceReview}
                      onTagClick={(t) => setActiveTag(t)}
                      onRephrase={setRephraseTarget}
                    />
                  </div>
                ))
              )}
            </div>
            )}

            {/* คลังคำศัพท์ */}
            {activeList === 'vocab' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 items-start content-start gap-3 lg:flex-1 lg:min-h-0 lg:overflow-y-auto scroll-faded lg:pr-1">
              {isLoadingThisLang ? (
                <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-foreground/15 col-span-full">
                  <p className="text-sm text-muted-foreground animate-pulse">กำลังโหลดคำศัพท์{activeLang?.label}...</p>
                </div>
              ) : current.vocab.length === 0 ? (
                <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-foreground/15 col-span-full">
                  <p className="text-sm text-muted-foreground">
                    ยังไม่มีคำศัพท์ภาษา {activeLang && <Flag cc={activeLang.cc} className="mx-0.5" />} {activeLang?.label}
                  </p>
                  <button
                    type="button"
                    onClick={openAddVocab}
                    className="mt-2 text-sm font-medium text-primary hover:underline"
                  >
                    กดเพื่อเพิ่มคำศัพท์แรก
                  </button>
                </div>
              ) : filteredVocab.length === 0 ? (
                <div className="py-8 px-4 rounded-2xl border border-dashed border-foreground/15 col-span-full space-y-4">
                  <p className="text-sm text-muted-foreground text-center">
                    ไม่พบคำศัพท์ที่ตรงกับ “{searchQuery}”
                  </p>
                  {searchQuery.trim() && (
                    <OnlineLookup
                      key={`vocab-${activeCode}-${searchQuery.trim()}`}
                      query={searchQuery.trim()}
                      langCode={activeCode}
                      langLabel={activeLang?.label ?? ''}
                      mode="word"
                      onSpeak={handleSpeak}
                      onSaveVocab={saveVocab}
                      onSaveSentence={saveSentence}
                      onPickRecent={pickRecent}
                    />
                  )}
                </div>
              ) : (
                pagedVocab.slice.map((item, i) => (
                  <div key={item.id} className="animate-rise h-full" style={{ animationDelay: `${Math.min(i, 6) * 55}ms` }}>
                    <VocabCard
                      item={item}
                      tts={activeLang?.tts ?? 'en-US'}
                      onSpeak={handleSpeak}
                      onEdit={openEditVocab}
                      onDelete={requestDeleteVocab}
                      onToggleFavorite={toggleVocabFav}
                      onToggleToReview={toggleVocabReview}
                      onTagClick={(t) => setActiveTag(t)}
                    />
                  </div>
                ))
              )}
            </div>
            )}

            {/* pagination ล่าง */}
            <Pagination current={activePaged.current} pageCount={activePaged.pageCount} onPageChange={setPage} />
          </section>
        </div>
        ) : (
          <CollectionShelves
            data={shelvesData}
            accent={activeLang?.accent}
            onDrillIn={drillIntoCollection}
            onSpineClick={(item: ShelfItem) => handleSpeak(item.primary)}
            onSpineRemove={(item: ShelfItem) => (item.kind === 'sentence' ? toggleSentenceReview(item.id) : toggleVocabReview(item.id))}
          />
        )}
        </SpeakResultContext.Provider>

      </main>

      {/* Floating Action Button (+) — แสดงทุกขนาดจอ */}
      <Button
        aria-label={activeList === 'vocab' ? "เพิ่มคำศัพท์ใหม่" : "เพิ่มประโยคใหม่"}
        size="icon"
        onClick={() => (activeList === 'vocab' ? openAddVocab() : openAddSentence())}
        className="fixed bottom-6 right-6 h-12 w-12 rounded-full shadow-lg z-50"
      >
        <Plus className="h-6 w-6" />
      </Button>

      {/* Dialog ฟอร์มบันทึกข้อมูล (แยก component — คุมด้วย intent + open)
          key = openNonce เปลี่ยนทุกครั้งที่เปิด → remount → lazy-init ฟอร์มใหม่จาก intent (ไม่ต้องใช้ effect) */}
      <EntryFormDialog
        key={openNonce}
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        activeCode={activeCode}
        activeLang={activeLang}
        categories={SCENARIOS}
        intent={dialogIntent}
        pending={pending}
        onSaveSentence={saveSentence}
        onSaveVocab={saveVocab}
        onConsumedScratchpad={() => setScratchpad('')}
      />

      {/* โหมดทบทวน (flashcard) — นำคลังกลับมาฝึก ตามเป้าหมาย "ทบทวน/ฝึกออกเสียง" ของแอป */}
      <ReviewDialog
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        langLabel={activeLang?.label}
        tts={activeLang?.tts ?? 'en-US'}
        sentences={current.sentences}
        vocab={current.vocab}
        onSpeak={handleSpeak}
      />

      {/* แปลออนไลน์ (AI) — เปิดได้ตลอดจากปุ่มใน header; prefill ด้วยคำค้นปัจจุบัน */}
      <LookupDialog
        open={lookupOpen}
        onOpenChange={setLookupOpen}
        langCode={activeCode}
        langLabel={activeLang?.label ?? ''}
        initialQuery={searchQuery}
        onSpeak={handleSpeak}
        onSaveVocab={saveVocab}
        onSaveSentence={saveSentence}
      />

      {/* พูดอีกแบบ (Gemini) — เปิดจากเมนูการ์ดประโยค; เสนอแบบอื่นที่เป็นธรรมชาติกว่า */}
      <RephraseDialog
        open={!!rephraseTarget}
        onOpenChange={(o) => { if (!o) setRephraseTarget(null) }}
        text={rephraseTarget?.sentence ?? ''}
        thai={rephraseTarget?.thai ?? ''}
        langCode={activeCode}
        langLabel={activeLang?.label ?? ''}
        onSpeak={handleSpeak}
        onSaveSentence={saveSentence}
      />

      {/* จัดการข้อมูล — ส่งออก/นำเข้าคลังเป็น JSON (สำรอง/ย้าย/เพิ่มเนื้อหา) */}
      <ManageDataDialog open={manageDataOpen} onOpenChange={setManageDataOpen} />

      {/* Dialog ยืนยันการลบ (แทน window.confirm) */}
      <ConfirmDialog
        open={!!confirmDel}
        onOpenChange={(o) => { if (!o) setConfirmDel(null) }}
        title="ลบรายการนี้?"
        description="รายการที่ลบจะถูกเอาออกจากคลัง ไม่สามารถยกเลิกได้"
        confirmLabel="ลบ"
        destructive
        onConfirm={confirmDelete}
      />

    </div>
  )
}
