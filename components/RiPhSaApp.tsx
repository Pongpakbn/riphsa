"use client"

import { useCallback, useState, useEffect, useMemo } from 'react'
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Plus, Search, Star, LogOut, GraduationCap, Tags, Bookmark, Languages, Database, Newspaper, X } from 'lucide-react'
import SentenceCard from "@/components/SentenceCard"
import VocabCard from "@/components/VocabCard"
import ThemeToggle from "@/components/ThemeToggle"
import Flag from "@/components/Flag"
import EntryFormDialog, { type EntryFormIntent } from "@/components/EntryFormDialog"
import ConfirmDialog from "@/components/ConfirmDialog"
import ReviewDialog from "@/components/ReviewDialog"
import LookupDialog from "@/components/LookupDialog"
import ArticleDialog from "@/components/ArticleDialog"
import RephraseDialog from "@/components/RephraseDialog"
import ManageDataDialog from "@/components/ManageDataDialog"
import CollectionShelves from "@/components/CollectionShelves"
import Pagination from "@/components/Pagination"
import RecentPlayedBar, { type RecentPlayed } from "@/components/RecentPlayedBar"
import ScratchpadCard from "@/components/ScratchpadCard"
import SpeakResultPanel from "@/components/SpeakResultPanel"
import VaultListState from "@/components/VaultListState"
import OfflineBanner from "@/components/OfflineBanner"
import { SpeakResultContext, type SpeakResult } from "@/components/SpeakButton"
import { VoiceInput } from "@/components/VoiceInput"
import { type CollectionId, type ShelfItem, visibleTags } from "@/lib/collections"
import { cn, searchNorm } from "@/lib/utils"
import { editDistance } from "@/lib/levenshtein"
import { useLocalStorage } from "@/lib/use-local-storage"
import { useDebounced } from "@/lib/use-debounced"
import { useLangCorpus } from "@/lib/use-lang-corpus"
import { useCorpusWrites } from "@/lib/use-corpus-writes"
import { useOnlineStatus } from "@/lib/use-online-status"
import { useOfflineSnapshot, useBootSnapshot } from "@/lib/use-offline-snapshot"
import { clearLocalCorpus } from "@/lib/clear-local-data"
import { toast } from "@/lib/toast"
import type { Sentence, Vocab, LangData } from "@/lib/types"
import { LANGUAGES, LANG_BY_CODE, SCENARIOS, SCENARIO_BY_ID } from "@/lib/languages"
import { normalizeLangData } from "@/lib/data"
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
// (type RecentPlayed อยู่ที่ components/RecentPlayedBar.tsx)
const RECENT_PLAYED_KEY = 'riphsa:recent-played'
const EMPTY_RECENT: RecentPlayed[] = []

// คลังทั้งหมด (seed + ของที่ผู้ใช้เพิ่ม) อยู่ใน DB — Server Component (app/page.tsx) อ่านแล้วส่งเข้ามาเป็น prop `seed`
// การเขียน (เพิ่ม/แก้/ลบ/โปรด/import) ผ่าน Server Actions (lib/db/actions.ts) → DB → revalidatePath ทำให้ seed refresh
// ระหว่างรอ server ใช้ useOptimistic แสดงผลลัพธ์ทันที (ชั้น optimistic อยู่ที่ lib/use-corpus-writes.ts)

// key สำหรับเก็บโน้ตด่วน (scratchpad) แยกจากคลังข้อมูล (เก็บใน browser เฉพาะที่)
const SCRATCHPAD_KEY = 'riphsa:scratchpad'
// cap ความยาวโน้ตด่วน — key เดียวใน localStorage ที่ไม่มีขอบเขต กันวางข้อความยักษ์จนบวม
const SCRATCHPAD_MAX = 10_000

// cache เสียง TTS ระดับ module — getVoices() ครั้งแรกหลังโหลดหน้าอาจว่าง แล้ว browser เติมทีหลัง (voiceschanged)
let cachedVoices: SpeechSynthesisVoice[] = []
let voicesWired = false
function primeVoices(synth: SpeechSynthesis): SpeechSynthesisVoice[] {
  if (!voicesWired && typeof synth.addEventListener === 'function') {
    voicesWired = true
    synth.addEventListener('voiceschanged', () => { cachedVoices = synth.getVoices() })
  }
  if (cachedVoices.length === 0) cachedVoices = synth.getVoices()
  return cachedVoices
}

// โหมดเรียงลำดับที่รับได้ (guard ค่าจาก Select ที่เป็น string ก่อน cast)
const SORT_MODES = ['newest', 'oldest', 'az', 'thai'] as const
type SortMode = typeof SORT_MODES[number]

// เรียงผลที่กรองแล้วตามโหมด — โครงเดียวใช้ทั้งประโยค/คำศัพท์ (ต่างกันแค่ key selector)
function applySort<T>(items: T[], mode: SortMode, keys: { createdAt: (t: T) => string; text: (t: T) => string; thai: (t: T) => string }): T[] {
  if (mode === 'newest') return sortStr(items, keys.createdAt, 'desc')
  if (mode === 'oldest') return sortStr(items, keys.createdAt, 'asc')
  if (mode === 'thai') return sortStr(items, keys.thai, 'asc')
  return sortStr(items, keys.text, 'asc')
}

// toggle คลัง ประโยค/คำศัพท์ (พร้อมจำนวน) — แยกเป็น component เพื่อ render สองที่:
// ใน aside (desktop) และแถวเหนือการ์ด (มือถือ) — สลับคลังเป็น action ที่ถี่ที่สุด
// ไม่ควรต้องเลื่อนผ่านการ์ด 8 ใบ + pagination ก่อนถึงปุ่ม (เดิม aside เป็น order-2 บนมือถือ)
function LibraryToggle({ active, sentences, vocab, onPick, className }: {
  active: 'sentences' | 'vocab'
  sentences: number
  vocab: number
  onPick: (id: 'sentences' | 'vocab') => void
  className?: string
}) {
  return (
    <Card className={cn("w-full rounded-full p-1", className)}>
      <div className="grid grid-cols-2 gap-1">
        {([
          { id: 'sentences', th: 'ประโยค', en: 'Sentences' },
          { id: 'vocab', th: 'คำศัพท์', en: 'Vocabulary' },
        ] as const).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onPick(opt.id)}
            aria-pressed={active === opt.id}
            className={cn(
              "h-9 rounded-full px-3 font-semibold text-xs sm:text-sm transition-all flex items-center justify-center gap-1.5",
              active === opt.id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {opt.th}
            <span className={cn("hidden md:inline font-normal", active === opt.id ? "text-primary-foreground/70" : "text-muted-foreground")}>{opt.en}</span>
            <span className={cn("hidden sm:inline tabular-nums text-[11px]", active === opt.id ? "text-primary-foreground/80" : "text-muted-foreground")}>
              {opt.id === 'sentences' ? sentences : vocab}
            </span>
          </button>
        ))}
      </div>
    </Card>
  )
}

export default function RiPhSaApp({ seed, defaultLang, seedFailed }: { seed: LangData; defaultLang: string; seedFailed?: boolean }) {
  // state ค้นหา + ภาษาปัจจุบัน
  const [searchQuery, setSearchQuery] = useState('')
  const [activeCode, setActiveCode] = useState(defaultLang)

  // ---- offline bootstrap ----
  // snapshot คลังล่าสุด — อ่านแบบ hydration-safe (server เห็น null ก่อน ผ่าน useSyncExternalStore)
  // seedFailed (DB ล่มตอน render) แต่มี snapshot ของภาษา default → เริ่มจาก snapshot แทนการ์ด error ตายๆ
  // (ครอบทั้ง case offline และ online-but-DB-down)
  const bootSnapshot = useBootSnapshot(defaultLang)
  const usingSnapshot = !!seedFailed && !!bootSnapshot
  const effSeed = usingSnapshot && bootSnapshot ? bootSnapshot.data : seed

  // ---- คลังรายภาษา + ชั้นเขียน optimistic (แยกเป็น hooks — ดู lib/use-lang-corpus.ts / lib/use-corpus-writes.ts) ----
  const { base, langLoadFailed, isLoadingThisLang, retryLangLoad, refreshAfterWrite } = useLangCorpus(effSeed, defaultLang, activeCode)
  const {
    optimisticData, pending, confirmDel, setConfirmDel,
    saveSentence, saveVocab, requestDeleteSentence, requestDeleteVocab, confirmDelete,
    toggleSentenceFav, toggleVocabFav, toggleSentenceReview, toggleVocabReview,
  } = useCorpusWrites(base, activeCode, refreshAfterWrite)

  // Dialog ฟอร์ม (เพิ่ม/แก้) — เปิดด้วย "intent" ที่บอกว่าจะเพิ่ม/แก้อะไร
  // openNonce เปลี่ยนทุกครั้งที่เปิด → ส่งเป็น key ให้ EntryFormDialog remount แล้ว lazy-init ฟอร์มใหม่จาก intent
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [dialogIntent, setDialogIntent] = useState<EntryFormIntent | null>(null)
  const [openNonce, setOpenNonce] = useState(0)

  // state ตัวกรอง/เรียง/มุมมอง
  const [activeCategory, setActiveCategory] = useState('all')
  const [activeList, setActiveList] = useState<'sentences' | 'vocab'>('sentences')
  const [sortMode, setSortMode] = useState<SortMode>('newest')
  const [onlyFavorite, setOnlyFavorite] = useState(false)
  const [onlyToReview, setOnlyToReview] = useState(false)
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'list' | 'shelves'>('list')

  // Scratchpad ย่อได้ (ปิดเริ่มต้น — ไม่ให้กินพื้นที่เหนือเนื้อหาหลัก) + เปิด/ปิดโหมดทบทวน
  const [scratchpadOpen, setScratchpadOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [lookupOpen, setLookupOpen] = useState(false) // dialog "หาคำแปล" (การกระทำหลัก)
  const [articleOpen, setArticleOpen] = useState(false) // dialog "บทความวันนี้" (อ่านรายวัน)
  const [rephraseTarget, setRephraseTarget] = useState<Sentence | null>(null) // dialog "พูดอีกแบบ"
  const [manageDataOpen, setManageDataOpen] = useState(false) // dialog "จัดการข้อมูล" (import/export)

  // ผลฝึกพูดล่าสุด — SpeakButton ส่งขึ้นผ่าน SpeakResultContext → แสดงใน column ขวา (aside)
  const [speakResult, setSpeakResult] = useState<SpeakResult | null>(null)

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

  // ---- offline: สถานะเน็ต + snapshot คลังลง localStorage ต่อเนื่อง (ไว้ใช้รอบหน้าที่เน็ตตาย) ----
  const online = useOnlineStatus()
  useOfflineSnapshot(current, activeCode)

  // ---- กันบันทึกซ้ำ — ทุกทางเข้าบันทึก (ฟอร์ม/หาคำแปล/พูดอีกแบบ) ผ่าน guard นี้ ----
  // เช็ค normalized key ในคลังปัจจุบัน: มีอยู่แล้ว → ไม่บันทึก + แจ้ง toast
  // (โหมดแก้มี id ของตัวเอง → เทียบเฉพาะรายการอื่น กันแก้แล้วบันทึกตัวเองไม่ได้)
  // คืน Promise<boolean>: true = ซ้ำไม่ผ่าน guard และ server บันทึกสำเร็จจริง / false = ซ้ำ หรือ write ล้ม
  // (ผู้เรียกใช้ต้อง await ก่อนปิดฟอร์ม/ติ๊ก "บันทึกแล้ว")
  // หมายเหตุ: ไม่เติมคำค้นพาไปเห็นรายการเดิมแล้ว — ทุกทางเรียกตอนนี้มาจาก dialog ที่เปิดทับอยู่
  // เดิม setSearchQuery วิ่งจากหลัง modal จนผู้ใช้ปิดมาเจอคลังโดนกรองโดยไม่ได้ตั้งใจ (คำค้นเดิมหายเงียบๆ)
  const saveSentenceGuarded = useCallback(async (item: Sentence): Promise<boolean> => {
    const key = searchNorm(item.sentence)
    const dup = current.sentences.find((s) => s.id !== item.id && searchNorm(s.sentence) === key)
    if (dup) {
      toast("มีประโยคนี้ในคลังแล้ว")
      return false
    }
    return saveSentence(item)
  }, [current, saveSentence])
  const saveVocabGuarded = useCallback(async (item: Vocab): Promise<boolean> => {
    const key = searchNorm(item.word)
    const dup = current.vocab.find((v) => v.id !== item.id && searchNorm(v.word) === key)
    if (dup) {
      toast(`มี "${item.word}" ในคลังแล้ว`)
      return false
    }
    return saveVocab(item)
  }, [current, saveVocab])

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
      // มี dialog ใดเปิดอยู่ → ปุ่มลัดไม่ทะลุ (กัน n// ไปสั่งอะไรที่อยู่หลัง modal)
      if (isFormOpen || reviewOpen || confirmDel || lookupOpen || articleOpen || !!rephraseTarget || manageDataOpen) return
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
  }, [activeList, isFormOpen, reviewOpen, confirmDel, lookupOpen, articleOpen, rephraseTarget, manageDataOpen, openAddSentence, openAddVocab])

  // gimmick "Atelier": ฉีดสี accent ตามภาษาที่เลือกลง CSS var --lang-accent (ดาวโปรด/แถบ progress/selection)
  useEffect(() => {
    const accent = LANG_BY_CODE[activeCode]?.accent
    if (accent) document.documentElement.style.setProperty('--lang-accent', accent)
  }, [activeCode])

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
    }
    setViewMode('list')
  }

  // ฟังก์ชันระบบอ่านออกเสียง (TTS) — cancel เสียงเดิมก่อนเริ่มใหม่ + เลือก voice ตามภาษาที่เลือก
  // skipRecent = ไม่บันทึกลง "ล่าสุด" — ใช้กับข้อความยาวระดับบทความ (โดน slice(0,120) แล้วเหลือแค่ chip ขยะ)
  const handleSpeak = useCallback((text: string, opts?: { rate?: number; lang?: string; skipRecent?: boolean }) => {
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
      // (ผ่าน cache ระดับ module + voiceschanged — กันครั้งแรกหลังโหลดหน้าได้ list ว่าง)
      const voices = primeVoices(synth)
      const base = tts.split("-")[0]
      const match = voices.find((v) => v.lang === tts) ?? voices.find((v) => v.lang.startsWith(base))
      if (match) utterance.voice = match
    }
    synth.speak(utterance)
    // บันทึก "ล่าสุด" — ข้อความที่เพิ่งเล่น ไว้กดซ้ำได้ทันทีตอนคุยจริง (dedup + cap 12)
    const code = opts?.lang ?? activeCode
    if (opts?.skipRecent) return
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
  // คำค้นที่นิ่งแล้ว (debounce ซ้อนอีกชั้น) — gate ปุ่ม "หาคำแปลเลย" กันการ์ดหาย→ปุ่มโผล่ใต้นิ้วที่กำลังแตะ
  const settledQuery = useDebounced(debouncedQuery, 300)

  // ดัชนีค้นหาที่ normalize ไว้ล่วงหน้า — คำนวณใหม่เฉพาะตอนคลังเปลี่ยน (write/สลับภาษา) ไม่ใช่ทุก keystroke
  // เดิม searchNorm วิ่งใหม่ทุก field ทุกครั้งที่พิมพ์ (NFD + regex) — คลังหลายพันรายการจะหนักมาก
  // รวมช่อง reading/note/example ด้วย — โน้ตกับตัวอย่างมักเก็บ "คำตอบ" ที่ผู้ใช้ตามหาตอนคุยจริง
  const searchIndex = useMemo(() => {
    const s = new Map<string, string>()
    for (const it of current.sentences) {
      s.set(it.id, [it.sentence, it.thai, it.reading ?? '', it.note ?? ''].map(searchNorm).join('\n'))
    }
    const v = new Map<string, string>()
    for (const it of current.vocab) {
      v.set(it.id, [it.word, it.thai, it.reading ?? '', it.example ?? ''].map(searchNorm).join('\n'))
    }
    return { s, v }
  }, [current])

  // ข้อมูลสำหรับมุมมอง shelves — กรองเฉพาะคำค้นเท่านั้น (ไม่เอา filter อื่นของ card เพราะ shelves มีหมวดเป็นของตัวเอง)
  // ทำให้ shelves สอดคล้องกับช่อง search — ช่องว่าง = ภาพรวมทั้งหมด (เหมือนเดิม), พิมพ์ค้น = เห็นการกระจายของผลค้นข้ามหมวด
  const shelvesData: LangData = useMemo(() => q ? {
    sentences: current.sentences.filter((s) => searchIndex.s.get(s.id)?.includes(q)),
    vocab: current.vocab.filter((v) => searchIndex.v.get(v.id)?.includes(q)),
  } : current, [q, current, searchIndex])
  const passesFilters = useCallback((opts: {
    haystack: string
    fav: boolean
    toReview: boolean
    tags: string[]
    category?: string
  }) => {
    if (q && !opts.haystack.includes(q)) return false
    if (onlyFavorite && !opts.fav) return false
    if (onlyToReview && !opts.toReview) return false
    if (activeTag && !opts.tags.includes(activeTag)) return false
    if (opts.category !== undefined && activeCategory !== 'all' && opts.category !== activeCategory) return false
    return true
  }, [q, onlyFavorite, onlyToReview, activeTag, activeCategory])

  const filteredSentences = useMemo(() => {
    const filtered = current.sentences.filter((s) =>
      passesFilters({
        haystack: searchIndex.s.get(s.id) ?? '',
        fav: s.favorite ?? false,
        toReview: s.toReview ?? false,
        tags: s.tags ?? [],
        category: s.category,
      }),
    )
    return applySort(filtered, sortMode, { createdAt: (s) => s.createdAt ?? '', text: (s) => s.sentence, thai: (s) => s.thai })
  }, [current, searchIndex, passesFilters, sortMode])

  const filteredVocab = useMemo(() => {
    const filtered = current.vocab.filter((v) =>
      passesFilters({
        haystack: searchIndex.v.get(v.id) ?? '',
        fav: v.favorite ?? false,
        toReview: v.toReview ?? false,
        tags: v.tags ?? [],
      }),
    )
    return applySort(filtered, sortMode, { createdAt: (v) => v.createdAt ?? '', text: (v) => v.word, thai: (v) => v.thai })
  }, [current, searchIndex, passesFilters, sortMode])

  // "เหมือนว่าจะหมายถึง..." — ค้นไม่เจอเลยทั้งสองคลัง + คำค้นยาวพอ → หา token ใกล้สุดในคลังด้วย edit distance
  // ทนพิมพ์ผิดเล็กน้อยได้เลยโดยไม่ต้องเผา quota ไป "หาคำแปล" ใหม่ (DP เล็กๆ ทำงานเฉพาะตอน no-match)
  // ไทยไม่มีช่องว่าง → token ไทยทั้งประโยคจะยาวเกินกว่าจะใกล้คำค้น = ไม่เกิด false hit โดยธรรมชาติ
  const typoSuggestions = useMemo(() => {
    if (q.length < 3 || filteredSentences.length > 0 || filteredVocab.length > 0) return []
    const maxD = Math.max(1, Math.floor(q.length / 3))
    const cands: { text: string; d: number }[] = []
    const scan = (primary: string) => {
      for (const tok of primary.split(/\s+/).filter(Boolean)) {
        const nt = searchNorm(tok)
        if (!nt || nt === q) continue
        const d = editDistance(q, nt)
        if (d <= maxD) cands.push({ text: tok, d })
      }
    }
    current.sentences.forEach((s) => scan(s.sentence))
    current.vocab.forEach((v) => scan(v.word))
    const seen = new Set<string>()
    return cands
      .sort((a, b) => a.d - b.d)
      .filter((c) => {
        const k = searchNorm(c.text)
        if (seen.has(k)) return false
        seen.add(k)
        return true
      })
      .slice(0, 3)
      .map((c) => c.text)
  }, [q, filteredSentences.length, filteredVocab.length, current])

  // แบ่งหน้าจากรายการที่กรองแล้ว — clamp เลขหน้าไว้ในขอบเขตจริง กัน edge case ตอนกรองแบบ real-time
  const pageOf = <T,>(items: T[]) => {
    const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
    const clampedPage = Math.min(page, pageCount)
    return { pageCount, current: clampedPage, slice: items.slice((clampedPage - 1) * PAGE_SIZE, clampedPage * PAGE_SIZE) }
  }
  const pagedSentences = pageOf(filteredSentences)
  const pagedVocab = pageOf(filteredVocab)
  const activePaged = activeList === 'sentences' ? pagedSentences : pagedVocab

  // แท็กทั้งหมดที่มีในภาษาปัจจุบัน (รวมประโยค+คำศัพท์) → เป็นตัวเลือกใน Select กรองตามแท็ก
  // memoize บน current (ที่ถูก memo แล้ว) → ไม่คำนวณซ้ำทุก render
  const availableTags = useMemo(() => {
    const set = new Set<string>()
    current.sentences.forEach((s) => visibleTags(s.tags).forEach((t) => set.add(t)))
    current.vocab.forEach((v) => visibleTags(v.tags).forEach((t) => set.add(t)))
    return [...set].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
  }, [current])

  // ---- chip ตัวกรองที่กำลังใช้ (แสดงเหนือกริดการ์ด) ----
  // เดิม feedback ของตัวกรองอยู่แค่ปุ่ม/ดรอปดาวน์ใน sidebar ซึ่งจางเกิน จนกด "ดูทั้งหมด" จากชั้นหนังสือ
  // แล้วเหมือนมาหน้าแรกเฉยๆ — แถวนี้ทำให้เห็นชัดว่ากำลังกรองอะไรอยู่ และปิดทีละตัวได้ในคลิกเดียว
  const filterChips: { key: string; label: string; icon?: typeof Star; clear: () => void }[] = []
  // chip คำค้น — เดิมค้นอย่างเดียวไม่มี chip/จำนวนผล (แถว chip โผล่เฉพาะตัวกรองอื่น) → เห็นว่ากำลังกรองด้วยอะไร + ปิดได้ที่ content เอง
  // (ตัดยาวด้วย CSS truncate ที่ span ด้านล่าง — ไม่ slice ใน JS เพราะตัดกลาง Thai combining mark พัง และ aria-label ได้คำค้นเต็ม)
  const trimmedQuery = debouncedQuery.trim()
  if (trimmedQuery) filterChips.push({ key: 'q', label: `ค้นหา: “${trimmedQuery}”`, icon: Search, clear: () => setSearchQuery('') })
  if (activeTag) filterChips.push({ key: 'tag', label: `#${activeTag}`, icon: Tags, clear: () => setActiveTag(null) })
  if (activeCategory !== 'all') {
    filterChips.push({ key: 'category', label: `หมวด: ${SCENARIO_BY_ID[activeCategory]?.label ?? activeCategory}`, clear: () => setActiveCategory('all') })
  }
  if (onlyFavorite) filterChips.push({ key: 'fav', label: 'รายการโปรด', icon: Star, clear: () => setOnlyFavorite(false) })
  if (onlyToReview) filterChips.push({ key: 'review', label: 'คั่นหน้าทบทวน', icon: Bookmark, clear: () => setOnlyToReview(false) })

  const clearAllFilters = () => {
    setSearchQuery('')
    setActiveTag(null)
    setActiveCategory('all')
    setOnlyFavorite(false)
    setOnlyToReview(false)
  }

  // "พูดอีกแบบ" ใช้ Gemini → ออฟไลน์กันเปิดด้วย toast แทนการ์ด error ใน dialog
  const openRephrase = (item: Sentence) => {
    if (!online) {
      toast("ออฟไลน์ — ใช้ 'พูดอีกแบบ' ไม่ได้ชั่วคราว", { tone: "error" })
      return
    }
    setRephraseTarget(item)
  }

  // seed หน้าแรกโหลดไม่สำเร็จ (DB ล่มตอน render) — โชว์การ์ดเต็มหน้าแทน empty state หลอน ๆ
  // ยกเว้นมี offline snapshot → ใช้ snapshot ต่อ + แถบ "ฉบับบันทึกไว้" (usingSnapshot)
  // (วางหลัง hooks ทั้งหมด — ลำดับ hook ไม่เปลี่ยน / seedFailed มาจาก server คงที่ตลอดชีวิต component)
  if (seedFailed && !usingSnapshot) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
        <div className="text-center max-w-sm rounded-2xl border border-dashed border-destructive/40 px-6 py-10">
          <p className="text-sm font-semibold">โหลดคลังข้อมูลไม่สำเร็จ</p>
          <p className="mt-1.5 text-xs text-muted-foreground">เชื่อมต่อฐานข้อมูลไม่ได้ในตอนนี้ ลองเข้าใหม่อีกครั้ง</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-4 text-sm font-medium text-primary hover:underline">
            ลองใหม่
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="relative min-h-screen bg-background text-foreground overflow-x-hidden">

      {/* พื้นผิวกระดาษเรียบ (paper grain บางๆ) */}
      <div aria-hidden className="paper-grain pointer-events-none fixed inset-0 z-0 opacity-[0.04]" />

      {/* ================= HEADER สีเข้ม (GitHub-style, sticky) — brand + ค้นหา =================
          มือถือ: 2 บรรทัด (brand+ปุ่ม / search เต็ม) — กัน horizontal scroll
          desktop (sm+): 1 บรรทัดเหมือนเดิม */}
      <header className="sticky top-0 z-40 bg-zinc-900 text-zinc-100 border-b border-black/40">
        <div className="w-full px-4 md:px-8 lg:px-12 flex flex-wrap items-center gap-2 py-2 sm:gap-3 sm:flex-nowrap sm:py-0 sm:h-14">
          <h1 className="font-display text-lg font-bold tracking-tight text-white shrink-0">riphsa</h1>
          {/* search: มือถือ → ขึ้นบรรทัดใหม่เต็มความกว้าง (order-last + basis-full);
              desktop → inline ซ้าย (sm:flex-1 sm:max-w-md) */}
          <div className="relative order-last basis-full sm:order-0 sm:basis-auto sm:flex-1 sm:max-w-md" title="กด / เพื่อโฟกัสช่องค้นหา">
            {/* บอกทางลัด "/" แบบเห็นด้วยตา (desktop) — เดิมซ่อนใน title ที่ต้อง hover ถึงเห็น
                แสดงเฉพาะตอนยังไม่พิมพ์ กันชนปุ่ม X ล้างค่า (X โผล่เฉพาะมีค่า) */}
            {!searchQuery && (
              <span
                aria-hidden
                className="pointer-events-none absolute right-10 top-1/2 -translate-y-1/2 hidden sm:inline-flex h-5 min-w-5 items-center justify-center rounded border border-white/20 bg-white/10 px-1 font-mono text-[10px] leading-none text-zinc-400"
              >
                /
              </span>
            )}
            <VoiceInput
              id="search-input"
              value={searchQuery}
              onChange={setSearchQuery}
              onClear={() => setSearchQuery('')}
              lang={activeLang?.tts ?? 'en-US'}
              leadingIcon={<Search className="h-4 w-4" />}
              placeholder="ค้นหาประโยคหรือคำศัพท์..."
              variant="onDark"
              className="w-full"
            />
          </div>
          {/* หาคำแปล (AI) — การกระทำหลักของ reference tool: เปิดได้ตลอด ไม่ต้องรอค้นคลังไม่เจอ
              (ออฟไลน์ใช้ไม่ได้ — Gemini ต้องมีเน็ต → disable ไปเลยกัน dead-end เงียบๆ) */}
          <button
            type="button"
            onClick={() => setLookupOpen(true)}
            disabled={!online}
            title={online ? "หาคำแปล — เปิดได้ตลอด" : "ออฟไลน์ — หาคำแปลใช้ไม่ได้ชั่วคราว"}
            aria-label="หาคำแปล"
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-white/10 border border-white/15 px-2.5 sm:px-3 text-zinc-200 hover:bg-white/15 hover:text-white transition-colors shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Languages className="h-4 w-4" />
            <span className="hidden sm:inline text-xs font-medium">หาคำแปล</span>
          </button>
          {/* บทความวันนี้ (AI) — อ่านภาษาอังกฤษรายวัน เจนครั้งแรกของวันแล้วเก็บใน DB (ใช้ quota วันละ 1 ครั้ง)
              (ออฟไลน์ใช้ไม่ได้เหมือนหาคำแปล — ต้องมีเน็ตถึงดึง/เจนได้ → disable กัน dead-end) */}
          <button
            type="button"
            onClick={() => setArticleOpen(true)}
            disabled={!online}
            title={online ? "บทความวันนี้ — อ่านภาษาอังกฤษประจำวัน" : "ออฟไลน์ — บทความใช้ไม่ได้ชั่วคราว"}
            aria-label="บทความวันนี้"
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-white/10 border border-white/15 px-2.5 sm:px-3 text-zinc-200 hover:bg-white/15 hover:text-white transition-colors shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Newspaper className="h-4 w-4" />
            <span className="hidden sm:inline text-xs font-medium">บทความวันนี้</span>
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
              <SelectTrigger variant="onDark" className="w-full">
                <SelectValue placeholder="เลือกภาษา" />
              </SelectTrigger>
              <SelectContent align="end">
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
            onClick={() => {
              // เคลียร์ของสำเนาบนเครื่อง (snapshot + cache ของ SW) คู่กับ logout —
              // กันเปิดคลังเก่าได้จาก cache บนเครื่องที่ใช้ร่วมกันทั้งที่ออกจากระบบแล้ว
              void clearLocalCorpus()
              logout().catch(() => toast("ออกจากระบบไม่สำเร็จ", { tone: "error" }))
            }}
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

        {/* แถบสถานะ — ออฟไลน์ / กำลังดูฉบับ snapshot (DB ล่มขณะ online) */}
        {!online && <OfflineBanner kind="offline" />}
        {usingSnapshot && <OfflineBanner kind="stale" savedAt={bootSnapshot?.savedAt} />}

        {/* toggle มุมมอง + toggle คลัง (มือถือ: คลังอยู่แถวนี้เลย — ไม่ต้องเลื่อนผ่านการ์ด; desktop คลังอยู่ใน aside) */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-border/60 p-1 bg-card">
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
                  "h-8 rounded-full px-3 font-semibold text-xs sm:text-sm transition-all flex items-center gap-1.5",
                  viewMode === opt.id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {opt.th}
                <span className={cn("hidden sm:inline font-normal", viewMode === opt.id ? "text-primary-foreground/70" : "text-muted-foreground")}>{opt.en}</span>
              </button>
            ))}
          </div>
          {viewMode === 'list' && (
            <LibraryToggle
              className="lg:hidden w-full sm:w-auto"
              active={activeList}
              sentences={current.sentences.length}
              vocab={current.vocab.length}
              onPick={setActiveList}
            />
          )}
        </div>

        {/* แถบ "ล่าสุด" — ข้อความที่เพิ่งกดฟัง กดซ้ำได้ทันที ตอบ core loop "ใช้ตอนคุยจริง" */}
        {viewMode === 'list' && recentPlayed.length > 0 && (
          <RecentPlayedBar items={recentPlayed} onSpeak={handleSpeak} onClear={() => setRecentPlayed(EMPTY_RECENT)} />
        )}

        {/* desktop: การ์ดซ้าย / ตัวเลือก+ปุ่มขวา (sticky) — มือถือ 1 คอลัมน์ (controls อยู่บน การ์ดล่าง) */}
        <SpeakResultContext.Provider value={setSpeakResult}>
        {viewMode === 'list' ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_24rem] lg:items-stretch lg:flex-1 lg:min-h-0">
          {/* ห้ามใส่ lg:sticky/lg:top-* ที่นี่ — ใน layout ความสูงคงที่ + main overflow-hidden มันไม่มี scroll ให้ติด
              แต่จะไปกด aside ลง (offset เท่ากับค่า top) จน toggle ไม่ชิดขอบบนเท่ากับการ์ดด้านซ้าย
              มือถือ: aside อยู่หลังการ์ด (order-2) → ผู้ใช้เห็นเนื้อหาก่อน controls ต่างๆ */}
          {/* pb = เว้นโซน FAB ล่างขวา (fixed bottom-6 right-6 h-12 = สูง 72px): มือถือ aside ปิดท้ายหน้า
              desktop aside เป็น scroll container ที่ FAB ลอยทับเป๊ะ — ไม่เว้นแล้ว control ตัวสุดท้ายเลื่อนไปใต้ปุ่ม */}
          <aside className="flex flex-col gap-4 order-2 lg:order-0 lg:col-start-2 lg:row-start-1 lg:self-start lg:max-h-[calc(100vh-5rem)] lg:overflow-y-auto pb-20 lg:pb-16">

          {/* toggle คลัง ประโยค/คำศัพท์ — desktop เท่านั้น (มือถือโผล่แถวเหนือการ์ด ดู LibraryToggle ด้านบน) */}
          <LibraryToggle
            className="hidden lg:block"
            active={activeList}
            sentences={current.sentences.length}
            vocab={current.vocab.length}
            onPick={setActiveList}
          />

          {/* Quick Note / Scratchpad — ย่อได้ (ปิดเริ่มต้น) แปะโน้ตด่วนแล้วส่งไปเพิ่มเป็นประโยคได้ */}
          <ScratchpadCard
            open={scratchpadOpen}
            onToggleOpen={() => setScratchpadOpen((o) => !o)}
            value={scratchpad}
            onChange={(v) => setScratchpad(v.slice(0, SCRATCHPAD_MAX))}
            onSend={addFromScratchpad}
            onClear={clearScratchpad}
          />

          {/* toolbar: 2 แถว × 2 คอลัมน์ — sort|tag (บน), โปรด|ทบทวน (ล่าง) แบ่งซ้ายขวา */}
          <div className="flex flex-col gap-2">
            {/* sort + tag — ซ้ายขวา */}
            <div className="flex gap-2">
              <div className="flex-1 min-w-0">
                <Select value={sortMode} onValueChange={(v) => { if (typeof v === 'string' && (SORT_MODES as readonly string[]).includes(v)) setSortMode(v as SortMode) }}>
                  <SelectTrigger className="w-full" aria-label="เรียงลำดับ">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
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
                    <SelectTrigger className="w-full gap-1.5" aria-label="กรองตามแท็ก">
                      <Tags />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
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
                <Star className={cn("h-3.5 w-3.5", onlyFavorite && "fill-(--lang-accent-ink) text-(--lang-accent-ink)")} /> โปรด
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
                <Bookmark className={cn("h-3.5 w-3.5", onlyToReview && "fill-(--lang-accent-ink) text-(--lang-accent-ink)")} /> คั่นหน้า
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

          {/* ผลฝึกพูดล่าสุด — โผล่ที่นี่แทน overlay ติดปุ่ม (กดปุ่มไมค์ในการ์ดแล้วผลจะมาแสดงตรงนี้) */}
          {speakResult && <SpeakResultPanel result={speakResult} onDismiss={() => setSpeakResult(null)} />}
          </aside>

          {/* การ์ดทางซ้าย — pb-20 (มือถือ) เว้นโซน FAB ล่างขวา กันปุ่มเลขหน้า/การ์ดแถวสุดท้ายโดนทับ */}
          <section className="flex flex-col gap-4 min-w-0 min-h-0 order-1 lg:order-0 lg:col-start-1 lg:row-start-1 pb-20 lg:pb-0">
            {/* chip ตัวกรองที่กำลังใช้ — กด chip = ปิดตัวกรองนั้นทันที (พร้อมจำนวนผลลัพธ์) */}
            {filterChips.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {filterChips.map((c) => {
                  const Icon = c.icon
                  return (
                    <button
                      key={c.key}
                      type="button"
                      onClick={c.clear}
                      title={`ปิดตัวกรอง: ${c.label}`}
                      aria-label={`ปิดตัวกรอง: ${c.label}`}
                      className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full border border-border/60 bg-muted/50 text-foreground/80 hover:border-foreground/30 hover:text-foreground transition-colors max-w-60"
                    >
                      {Icon && <Icon aria-hidden className="h-3 w-3 opacity-70 shrink-0" />}
                      <span className="truncate min-w-0">{c.label}</span>
                      <X aria-hidden className="h-3 w-3 opacity-70 shrink-0" />
                    </button>
                  )
                })}
                <span className="text-xs text-muted-foreground tabular-nums">
                  พบ {activeList === 'sentences' ? filteredSentences.length : filteredVocab.length} รายการ
                </span>
                {filterChips.length >= 2 && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="text-[11px] font-medium text-muted-foreground hover:text-destructive transition-colors px-1"
                  >
                    ล้างทั้งหมด
                  </button>
                )}
              </div>
            )}

            {/* คลังประโยค */}
            {activeList === 'sentences' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 items-start content-start gap-3 lg:flex-1 lg:min-h-0 lg:overflow-y-auto scroll-faded lg:pr-1">
              {langLoadFailed ? (
                <VaultListState kind="sentences" state="load-failed" langLabel={activeLang?.label ?? ''} onRetry={retryLangLoad} />
              ) : isLoadingThisLang ? (
                <VaultListState kind="sentences" state="loading" langLabel={activeLang?.label ?? ''} />
              ) : !q && current.sentences.length === 0 ? (
                <VaultListState kind="sentences" state="empty-corpus" langLabel={activeLang?.label ?? ''} langCc={activeLang?.cc} onAddFirst={openAddSentence} />
              ) : filteredSentences.length === 0 ? (
                <VaultListState
                  kind="sentences"
                  state="no-match"
                  langLabel={activeLang?.label ?? ''}
                  query={debouncedQuery}
                  showCta={!!settledQuery.trim() && online}
                  onFindTranslation={() => setLookupOpen(true)}
                  suggestions={typoSuggestions}
                  onPickSuggestion={setSearchQuery}
                />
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
                      onRephrase={openRephrase}
                    />
                  </div>
                ))
              )}
            </div>
            )}

            {/* คลังคำศัพท์ */}
            {activeList === 'vocab' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 items-start content-start gap-3 lg:flex-1 lg:min-h-0 lg:overflow-y-auto scroll-faded lg:pr-1">
              {langLoadFailed ? (
                <VaultListState kind="vocab" state="load-failed" langLabel={activeLang?.label ?? ''} onRetry={retryLangLoad} />
              ) : isLoadingThisLang ? (
                <VaultListState kind="vocab" state="loading" langLabel={activeLang?.label ?? ''} />
              ) : !q && current.vocab.length === 0 ? (
                <VaultListState kind="vocab" state="empty-corpus" langLabel={activeLang?.label ?? ''} langCc={activeLang?.cc} onAddFirst={openAddVocab} />
              ) : filteredVocab.length === 0 ? (
                <VaultListState
                  kind="vocab"
                  state="no-match"
                  langLabel={activeLang?.label ?? ''}
                  query={debouncedQuery}
                  showCta={!!settledQuery.trim() && online}
                  onFindTranslation={() => setLookupOpen(true)}
                  suggestions={typoSuggestions}
                  onPickSuggestion={setSearchQuery}
                />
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
        ) : langLoadFailed ? (
          // ชั้นหนังสือก็ต้องรู้ว่าโหลดพัง/กำลังโหลด เหมือน list view — เดิม render ชั้นเปล่าทั้ง 6 ชั้น
          // ให้เข้าใจผิดว่า "คลังว่าง" ทั้งที่จริงคือ DB พัง/กำลังดึงข้อมูล
          <VaultListState kind="sentences" scope="all" state="load-failed" langLabel={activeLang?.label ?? ''} onRetry={retryLangLoad} />
        ) : isLoadingThisLang ? (
          <VaultListState kind="sentences" scope="all" state="loading" langLabel={activeLang?.label ?? ''} />
        ) : !q && current.sentences.length === 0 && current.vocab.length === 0 ? (
          // คลังว่างจริงๆ → การ์ดชวนเพิ่มรายการแรก แทนกล่อง dashed 6 ชั้นที่กดอะไรไม่ได้
          <VaultListState kind="sentences" scope="all" state="empty-corpus" langLabel={activeLang?.label ?? ''} langCc={activeLang?.cc} onAddFirst={openAddSentence} />
        ) : settledQuery.trim() && shelvesData.sentences.length === 0 && shelvesData.vocab.length === 0 ? (
          // ค้นไม่ตรงเลยทุกชั้น (รอคำค้นนิ่งก่อนสลับ view — กันปุ่มโผล่ใต้นิ้วที่กำลังแตะ) → เหลือแค่การ์ดแนะนำหาคำแปล
          <div className="py-8 px-4 rounded-2xl border border-dashed border-foreground/15 text-center space-y-4">
            <p className="text-sm text-muted-foreground">
              ไม่พบ “{debouncedQuery}” ในคลังของภาษา{activeLang?.label ?? ''}
            </p>
            <Button
              type="button"
              variant="outline"
              className="rounded-xl gap-1.5"
              onClick={() => setLookupOpen(true)}
            >
              <Languages className="h-4 w-4 text-(--lang-accent)" /> หาคำแปลเลย
            </Button>
          </div>
        ) : (
          <CollectionShelves
            data={shelvesData}
            accent={activeLang?.accent}
            searching={!!q}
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
        title={`${activeList === 'vocab' ? "เพิ่มคำศัพท์ใหม่" : "เพิ่มประโยคใหม่"} (กด n)`}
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
        onSaveSentence={saveSentenceGuarded}
        onSaveVocab={saveVocabGuarded}
        onSpeak={handleSpeak}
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

      {/* หาคำแปล (AI) — เปิดได้ตลอดจากปุ่มใน header; prefill ด้วยคำค้นปัจจุบัน */}
      <LookupDialog
        open={lookupOpen}
        onOpenChange={setLookupOpen}
        langCode={activeCode}
        langLabel={activeLang?.label ?? ''}
        initialQuery={searchQuery}
        onSpeak={handleSpeak}
        onSaveVocab={saveVocabGuarded}
        onSaveSentence={saveSentenceGuarded}
      />

      {/* บทความวันนี้ (AI) — อ่านภาษาอังกฤษรายวัน แตะคำดูความหมาย/บันทึกเป็นคำศัพท์ได้ */}
      <ArticleDialog
        open={articleOpen}
        onOpenChange={setArticleOpen}
        onSpeak={handleSpeak}
        onSaveVocab={saveVocabGuarded}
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
        onSaveSentence={saveSentenceGuarded}
      />

      {/* จัดการข้อมูล — ส่งออก/นำเข้าคลังเป็น JSON (สำรอง/ย้าย/เพิ่มเนื้อหา) */}
      <ManageDataDialog open={manageDataOpen} onOpenChange={setManageDataOpen} onImported={() => { void refreshAfterWrite() }} />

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
