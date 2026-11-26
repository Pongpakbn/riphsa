"use client"

import { useCallback, useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from "@/components/ui/button"
import { IconButton } from "@pongpakbn/ui"
import { BookmarkIcon, LanguagesIcon, PlusIcon, SearchIcon, SignalIcon, StarIcon, StickyNoteIcon, TagsIcon, XIcon } from "@pongpakbn/icons"
import SentenceCard from "@/components/vault/SentenceCard"
import VocabCard from "@/components/vault/VocabCard"
import ThemeToggle from "@/components/shared/ThemeToggle"
import LanguageToggle from "@/components/shared/LanguageToggle"
import EntryFormDialog, { type EntryFormIntent } from "@/components/vault/EntryFormDialog"
import EntryDetailSheet, { type DetailEntry } from "@/components/vault/EntryDetailSheet"
import ConfirmDialog from "@/components/shared/ConfirmDialog"
import LookupDialog from "@/components/lookup/LookupDialog"
import RephraseDialog from "@/components/lookup/RephraseDialog"
import ManageDataDialog from "@/components/settings/ManageDataDialog"
import CollectionShelves from "@/components/vault/CollectionShelves"
import { VaultTabs, ViewToggle } from "@/components/vault/VaultTabs"
import VaultToolbar from "@/components/vault/VaultToolbar"
import LanguageSelect from "@/components/vault/LanguageSelect"
import LibrarySidebar from "@/components/vault/LibrarySidebar"
import { AppRail, MobileTabBar } from "@/components/layout/AppNav"
import Pagination from "@/components/vault/Pagination"
import ScratchpadSheet from "@/components/settings/ScratchpadSheet"
import SettingsSheet from "@/components/settings/SettingsSheet"
import SpeakResultPanel from "@/components/speak/SpeakResultPanel"
import VaultListState from "@/components/vault/VaultListState"
import OfflineBanner from "@/components/shared/OfflineBanner"
import { SpeakResultContext, type SpeakResult } from "@/components/speak/SpeakButton"
import { VoiceInput } from "@/components/speak/VoiceInput"
import { type ShelfItem } from "@/lib/collections"
import { useI18n } from "@/components/shared/I18nProvider"
import { cn } from "@/lib/utils"
import { useVaultSearch } from "@/lib/use-vault-search"
import { useVaultQuery } from "@/lib/use-vault-query"
import { useGuardedSaves } from "@/lib/use-guarded-saves"
import { useLocalStorage } from "@/lib/use-local-storage"
import { useLangCorpus, useActiveLang } from "@/lib/use-lang-corpus"
import { useCorpusWrites } from "@/lib/use-corpus-writes"
import { useOnlineStatus } from "@/lib/use-online-status"
import { useOfflineSnapshot, useBootSnapshot } from "@/lib/use-offline-snapshot"
import { clearLocalCorpus } from "@/lib/clear-local-data"
import { useSpeak } from "@/lib/use-speech"
import { useSpeechRate } from "@/lib/use-speech-rate"
import { useThaiRegister } from "@/lib/use-thai-register"
import { useReviewGrades } from "@/lib/use-review-queue"
import { useHideOnScroll } from "@/lib/use-hide-on-scroll"
import { useVaultShortcuts } from "@/lib/use-vault-shortcuts"
import { toast } from "@/lib/toast"
import type { Sentence, Vocab, LangData } from "@/lib/types"
import { LANG_BY_CODE } from "@/lib/languages"
import type { ReviewLogEntry } from "@/lib/streak"
import TodayPanel from "@/components/vault/TodayPanel"
import { LEECH_FILTER, situationKey, todayQueueCount } from "@/lib/today"
import { useNewPerDay } from "@/lib/use-review-settings"
import type { CollectionId } from "@/lib/collections"
import { normalizeLangData } from "@/lib/data"
import { logout } from "@/app/login/actions"

// ชนิดข้อมูล (Sentence, Vocab, LangData) อยู่ใน lib/types.ts — import มาใช้ร่วมกับ component

// รายการภาษา ย้ายไปรวมที่ lib/languages.ts
// เพื่อให้ RiPhSaApp, การ์ด และโหมดทบทวนใช้ร่วมกัน

// คลังทั้งหมด (seed + ของที่ผู้ใช้เพิ่ม) อยู่ใน DB — Server Component (app/page.tsx) อ่านแล้วส่งเข้ามาเป็น prop `seed`
// การเขียน (เพิ่ม/แก้/ลบ/โปรด/import) ผ่าน Server Actions (lib/db/actions.ts) → DB → revalidatePath ทำให้ seed refresh
// ระหว่างรอ server ใช้ useOptimistic แสดงผลลัพธ์ทันที (ชั้น optimistic อยู่ที่ lib/use-corpus-writes.ts)

// key สำหรับเก็บโน้ตด่วน (scratchpad) แยกจากคลังข้อมูล (เก็บใน browser เฉพาะที่)
const SCRATCHPAD_KEY = 'riphsa:scratchpad'
// cap ความยาวโน้ตด่วน — key เดียวใน localStorage ที่ไม่มีขอบเขต กันวางข้อความยักษ์จนบวม
const SCRATCHPAD_MAX = 10_000

// reviewLog: ปูมทบทวนรายวันจาก server — ใช้คิด streak บนแผง "วันนี้" (ล้มได้ = ส่ง [] มา แผงแค่ไม่โชว์ streak)
export default function RiPhSaApp({ seed, defaultLang, seedFailed, reviewLog = [] }: { seed: LangData; defaultLang: string; seedFailed?: boolean; reviewLog?: ReviewLogEntry[] }) {
  const { t } = useI18n()
  const router = useRouter()
  // state ค้นหา + ภาษาปัจจุบัน (persist ภาษาล่าสุด — กลับจาก /review, /article แล้วได้ภาษาเดิม)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeCode, setActiveCode] = useActiveLang(defaultLang)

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
  } = useCorpusWrites(base, activeCode, refreshAfterWrite, t)

  // Dialog ฟอร์ม (เพิ่ม/แก้) — เปิดด้วย "intent" ที่บอกว่าจะเพิ่ม/แก้อะไร
  // openNonce เปลี่ยนทุกครั้งที่เปิด → ส่งเป็น key ให้ EntryFormDialog remount แล้ว lazy-init ฟอร์มใหม่จาก intent
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [dialogIntent, setDialogIntent] = useState<EntryFormIntent | null>(null)
  const [openNonce, setOpenNonce] = useState(0)

  // state ตัวกรอง/เรียง/มุมมอง/หน้า ย้ายไปอยู่ที่ lib/use-vault-query.ts (รวม derived lists + การ reset หน้า)
  // คงเหลือที่นี่เฉพาะ state ของ dialog/โหมดต่างๆ ที่ผูกกับหน้านี้โดยตรง

  // Scratchpad (Quick Note) เปิดเป็น sheet จากปุ่มในแถวแท็บ — ไม่กินพื้นที่ใน page flow แล้ว
  const [scratchpadOpen, setScratchpadOpen] = useState(false)
  const [lookupOpen, setLookupOpen] = useState(false) // dialog "หาคำแปล" (การกระทำหลัก)
  const [rephraseTarget, setRephraseTarget] = useState<Sentence | null>(null) // dialog "พูดอีกแบบ"
  const [manageDataOpen, setManageDataOpen] = useState(false) // dialog "จัดการข้อมูล" (import/export)
  const [confirmLogout, setConfirmLogout] = useState(false) // ยืนยันก่อนออกจากระบบ (เพราะล้างข้อมูลในเครื่องด้วย)
  // แผงรายละเอียดของรายการ — เก็บแค่ชนิด+id แล้วอ่านรายการสดจากคลัง (โปรด/คั่นหน้าที่แก้ในแผงสะท้อนทันที)
  const [detailRef, setDetailRef] = useState<{ kind: 'sentence' | 'vocab'; id: string } | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false) // แผงการตั้งค่า (sheet) — เปิดจากปุ่มตั้งค่า ใน header

  // ผลฝึกพูดล่าสุด — SpeakButton ส่งขึ้นผ่าน SpeakResultContext → แผงลอยล่างซ้ายจอ
  const [speakResult, setSpeakResult] = useState<SpeakResult | null>(null)

  // โน้ตด่วน (scratchpad) — เก็บถาวรใน localStorage แยกจากคลังข้อมูลหลัก
  const [scratchpad, setScratchpad] = useLocalStorage<string>(SCRATCHPAD_KEY, '')

  // ข้อมูลของภาษาที่กำลังดู — normalize เติม field ใหม่ (favorite/tags/createdAt) ให้ครบ
  // มาจาก optimistic layer (single lang) แล้ว normalize ทีเดียว
  const current: LangData = useMemo(() => normalizeLangData(optimisticData), [optimisticData])
  const activeLang = LANG_BY_CODE[activeCode]

  // ---- offline: สถานะเน็ต + snapshot คลังลง localStorage ต่อเนื่อง (ไว้ใช้รอบหน้าที่เน็ตตาย) ----
  const online = useOnlineStatus()
  useOfflineSnapshot(current, activeCode)

  // ---- ค้นหา + ตัวกรอง/เรียง/หน้า (แยกเป็น hooks — ดู lib/use-vault-search.ts / lib/use-vault-query.ts) ----
  // ต้องเรียกก่อน early return ของ seedFailed เหมือน hook อื่น (ลำดับ hook ห้ามเปลี่ยนตามเงื่อนไข)
  const { debouncedQuery, settledQuery, q, index, shelvesData } = useVaultSearch(searchQuery, current)
  const {
    activeList, setActiveList,
    sortMode, setSortMode,
    onlyFavorite, setOnlyFavorite,
    onlyToReview, setOnlyToReview,
    activeTag, setActiveTag,
    levelFilter, changeLevel,
    situation, pickSituation, hasLevels,
    viewMode, setViewMode,
    status, setStatus,
    pageSize,
    setPage,
    filteredSentences, filteredVocab,
    typoSuggestions,
    pagedSentences, pagedVocab, activePaged,
    drillIntoCollection, resetFilters,
  } = useVaultQuery({ searchQuery, activeCode, corpus: current, q, index })

  // ---- กันบันทึกซ้ำ — ทุกทางเข้าบันทึก (ฟอร์ม/หาคำแปล/พูดอีกแบบ) ผ่าน guard นี้ (แยกเป็น hook — ดู lib/use-guarded-saves.ts) ----
  const { saveSentenceGuarded, saveVocabGuarded } = useGuardedSaves(current, saveSentence, saveVocab, t)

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
    setScratchpadOpen(false) // ปิด sheet ก่อนเปิดฟอร์ม — กันสอง modal ซ้อนกัน
    openForm({ kind: "add-sentence", prefill: text, fromScratchpad: true })
  }
  const clearScratchpad = () => setScratchpad('')

  // คีย์ลัด "/" ค้นหา, "n" เพิ่มรายการ — ปิดเมื่อมี dialog ใดเปิดอยู่ (lib/use-vault-shortcuts.ts)
  useVaultShortcuts({
    blocked: isFormOpen || !!confirmDel || confirmLogout || lookupOpen || !!rephraseTarget || manageDataOpen,
    searchInputId: 'search-input',
    onAdd: activeList === 'vocab' ? openAddVocab : openAddSentence,
  })

  // มือถือ: ซ่อน header ตอนเลื่อนลง โผล่กลับเมื่อเลื่อนขึ้น (lib/use-hide-on-scroll.ts)
  const headerHidden = useHideOnScroll()

  // เจาะเข้า list view ตามคอลเลกชัน (drillIntoCollection) ย้ายไปอยู่ใน lib/use-vault-query.ts

  // ระบบอ่านออกเสียง (TTS) — hook กลาง (lib/use-speech.ts) ใช้ร่วมกับหน้าบทความ (/article)
  // ความเร็ว base ที่ผู้ใช้ตั้งในแผงตั้งค่า (localStorage — อยู่ก่อน early return ด้านล่าง กันลำดับ hook เปลี่ยน)
  // (ตัวตั้งค่าอยู่ใน SettingsSheet ที่เรียก hook ตัวเดียวกัน — sync กันผ่าน storage event ของ useLocalStorage)
  const [speechRate] = useSpeechRate()
  const handleSpeak = useSpeak(activeCode, speechRate)

  // cap "การ์ดใหม่ต่อวัน"/เป้าทบทวนต่อวัน — อ่านเองในหน้า /review แล้ว (ReviewSession หาผ่าน hook ตัวเดียวกัน)
  // รูปผู้พูดของคำแปลไทย (ผม/ครับ ↔ ฉัน/ค่ะ/คะ) — แปลงตอนแสดงผลเท่านั้น ข้อมูลคลังยังเป็น canonical
  const [thaiRegister, setThaiRegister] = useThaiRegister()
  // คงเรียก useReviewGrades ไว้เพื่อ flush คิวคะแนนที่ค้างจากตอนออฟไลน์ (ส่งเองตอนกล้ามเน็ตกลับมา)
  // — การส่งคะแนนของรอบใหม่เกิดบนหน้า /review แล้ว (ReviewSession เรียก hook ตัวเดียวกัน)
  useReviewGrades(refreshAfterWrite, t)
  // จำนวนการ์ดที่รอวันนี้ — ป้ายบนเมนู "ทบทวน" ของ AppRail/MobileTabBar (ตัวเลขเดียวกับแผง "วันนี้")
  const [newPerDay] = useNewPerDay()
  const dueCount = todayQueueCount(current, newPerDay)

  // ---- chip ตัวกรองที่กำลังใช้ (แสดงเหนือกริดการ์ด) ----
  // เดิม feedback ของตัวกรองอยู่แค่ปุ่ม/ดรอปดาวน์ใน sidebar ซึ่งจางเกิน จนกด "ดูทั้งหมด" จากชั้นหนังสือ
  // แล้วเหมือนมาหน้าแรกเฉยๆ — แถวนี้ทำให้เห็นชัดว่ากำลังกรองอะไรอยู่ และปิดทีละตัวได้ในคลิกเดียว
  const filterChips: { key: string; label: string; icon?: typeof StarIcon; clear: () => void }[] = []
  // chip คำค้น — เดิมค้นอย่างเดียวไม่มี chip/จำนวนผล (แถว chip โผล่เฉพาะตัวกรองอื่น) → เห็นว่ากำลังกรองด้วยอะไร + ปิดได้ที่ content เอง
  // (ตัดยาวด้วย CSS truncate ที่ span ด้านล่าง — ไม่ slice ใน JS เพราะตัดกลาง Thai combining mark พัง และ aria-label ได้คำค้นเต็ม)
  const trimmedQuery = debouncedQuery.trim()
  if (trimmedQuery) filterChips.push({ key: 'q', label: t('filters.searchChip', { q: trimmedQuery }), icon: SearchIcon, clear: () => setSearchQuery('') })
  if (activeTag) filterChips.push({ key: 'tag', label: `#${activeTag}`, icon: TagsIcon, clear: () => setActiveTag(null) })
  if (onlyFavorite) filterChips.push({ key: 'fav', label: t('filters.favChip'), icon: StarIcon, clear: () => setOnlyFavorite(false) })
  if (onlyToReview) filterChips.push({ key: 'review', label: t('filters.reviewChip'), icon: BookmarkIcon, clear: () => setOnlyToReview(false) })
  if (levelFilter) filterChips.push({ key: 'level', label: t('filters.levelN', { n: levelFilter }), icon: SignalIcon, clear: () => changeLevel(null) })
  if (situation === LEECH_FILTER) {
    filterChips.push({ key: 'situation', label: t('today.leech'), clear: () => pickSituation(null) })
  } else if (situation && activeList === 'sentences') {
    const key = situationKey(situation)
    filterChips.push({ key: 'situation', label: key ? t(key) : situation, clear: () => pickSituation(null) })
  }

  // ล้างทั้งหมด = เคลียร์คำค้นที่ header (state ของหน้านี้) + ตัวกรองของ list view (จาก useVaultQuery)
  const clearAllFilters = () => {
    setSearchQuery('')
    resetFilters()
  }

  // เข้าโหมดทบทวน = ไปหน้า /review ของภาษาที่กำลังดู (route เดียวกับ /article — ปุ่ม back กลับคลังได้ตามธรรมชาติ)
  // ออฟไลน์ใช้ hard navigation เพื่อให้ SW เสิร์ฟหน้า /review?lang= ที่เคยเก็บไว้
  // (client-side router ออฟไลน์ไปไม่ได้ — fetch RSC ใหม่ไม่ได้ตอนเน็ตตาย)
  const openReview = useCallback(() => {
    const url = `/review?lang=${activeCode}`
    if (online) router.push(url)
    else window.location.assign(url)
  }, [activeCode, online, router])

  // "พูดอีกแบบ" ใช้ Gemini → ออฟไลน์กันเปิดด้วย toast แทนการ์ด error ใน dialog
  const openRephrase = (item: Sentence) => {
    if (!online) {
      toast(t("toasts.offlineRephrase"), { tone: "error" })
      return
    }
    setRephraseTarget(item)
  }

  // seed หน้าแรกโหลดไม่สำเร็จ (DB ล่มตอน render) — โชว์การ์ดเต็มหน้าแทน empty state หลอน ๆ
  // ยกเว้นมี offline snapshot → ใช้ snapshot ต่อ + แถบ "ฉบับบันทึกไว้" (usingSnapshot)
  // (วางหลัง hooks ทั้งหมด — ลำดับ hook ไม่เปลี่ยน / seedFailed มาจาก server คงที่ตลอดชีวิต component)
  if (seedFailed && !usingSnapshot) {
    return (
      <div className="min-h-screen bg-background-canvas text-text-primary flex items-center justify-center p-4">
        <div className="text-center max-w-sm rounded-container-lg border border-dashed border-feedback-danger-border/40 px-6 py-10">
          <p className="text-body-sm font-semibold">{t("vault.seedFailedTitle")}</p>
          <p className="mt-1.5 text-caption text-text-secondary">{t("vault.seedFailedDesc")}</p>
          <Button type="button" variant="link" className="mt-4 h-auto p-0" onClick={() => window.location.reload()}>
            {t("common.retry")}
          </Button>
        </div>
      </div>
    )
  }

  // เปลี่ยนภาษา = ล้างคำค้นเดิมด้วย (คำค้นเป็นของคลังภาษาเก่า)
  const changeLang = (code: string) => {
    setActiveCode(code)
    setSearchQuery('')
  }

  // เลือกชั้นจากแถบข้าง — "ประโยคประจำวัน" ใช้ตัวกรองหมวด daily (drillIntoCollection ไม่กรองหมวดแล้ว) ที่เหลือใช้ของเดิม
  const pickCollection = (id: CollectionId) => {
    if (id === 'daily') {
      resetFilters()
      pickSituation('daily')
    } else {
      drillIntoCollection(id)
    }
  }

  const navProps = {
    activeCode, online, dueCount, hasNote: !!scratchpad.trim(),
    onReview: openReview,
    onScratchpad: () => setScratchpadOpen(true),
    onSettings: () => setSettingsOpen(true),
  }

  return (
    // lock-window-scroll = เครื่องหมายให้ globals.css lock html scroll เฉพาะหน้านี้ตั้งแต่ lg
    // (หน้า /article /review ไม่ใส่ → scroll หน้าต่างได้ปกติ — ดู @media lg ใน globals.css)
    <div className="lock-window-scroll relative min-h-screen bg-background-canvas text-text-primary overflow-x-hidden">

      {/* ================= การนำทางหลัก (ตาม mockup): desktop = แถบไอคอนซ้าย / มือถือ = แถบเมนูล่าง ================= */}
      <AppRail {...navProps} />
      <MobileTabBar {...navProps} />

      <div className="lg:pl-[72px]">

      {/* ================= แถบบน (sticky) — ภาษา · ค้นหา · หาคำแปล · ธีม/ภาษา UI · เพิ่มรายการ =================
          มือถือ: 2 บรรทัด (brand+ปุ่ม / search เต็ม) — เลื่อนลง = ซ่อน (คืนพื้นที่ให้รายการ) / เลื่อนขึ้น = โผล่กลับ
          desktop (lg+): 1 บรรทัดสูง 64px ตาม mockup */}
      <header
        className={cn(
          "sticky top-0 z-30 border-b border-border-subtle bg-surface-card/95 backdrop-blur transition-transform duration-200 motion-reduce:transition-none",
          headerHidden && "max-lg:-translate-y-full",
        )}
      >
        <div className="flex flex-wrap items-center gap-2 px-4 py-2 md:px-6 lg:h-16 lg:flex-nowrap lg:gap-3 lg:py-0">
          {/* brand — มือถือเท่านั้น (desktop โลโก้อยู่บน AppRail) */}
          <div className="flex shrink-0 items-center gap-2 lg:hidden">
            {/* เหมือน Flag: asset เล็ก same-origin ที่ SW cache-first อยู่แล้ว (.png) — next/image ไม่คุ้ม */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" width={34} height={28} className="h-7 w-auto" />
            <h1 className="font-display text-heading-sm font-semibold tracking-tight text-text-primary">riphsa</h1>
          </div>
          <LanguageSelect value={activeCode} onChange={changeLang} className="hidden w-48 shrink-0 lg:flex" />
          {/* search: มือถือ → ขึ้นบรรทัดใหม่เต็มความกว้าง (order-last + basis-full); desktop → inline (lg:flex-1 lg:max-w-md) */}
          <div className="relative order-last basis-full lg:order-0 lg:basis-auto lg:flex-1 lg:max-w-md" title={t('header.searchShortcutTitle')}>
            {/* บอกทางลัด "/" แบบเห็นด้วยตา (desktop) — แสดงเฉพาะตอนยังไม่พิมพ์ กันชนปุ่ม X ล้างค่า (X โผล่เฉพาะมีค่า) */}
            {!searchQuery && (
              <span
                aria-hidden
                className="pointer-events-none absolute right-10 top-1/2 -translate-y-1/2 hidden sm:inline-flex h-5 min-w-5 items-center justify-center rounded-control-sm border border-border-subtle bg-background-canvas px-1 font-mono text-caption leading-none text-text-secondary"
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
              leadingIcon={<SearchIcon size="sm"  />}
              placeholder={t('header.searchPlaceholder')}
              variant="onDark"
              className="w-full"
            />
          </div>
          <span className="flex-1 lg:hidden" />
          {/* หาคำแปล (AI) — การกระทำหลักของ reference tool: เปิดได้ตลอด (ออฟไลน์ใช้ไม่ได้ — Gemini ต้องมีเน็ต → disable กัน dead-end เงียบๆ) */}
          <Button
            type="button"
            variant="secondary"
            onClick={() => setLookupOpen(true)}
            disabled={!online}
            title={online ? t('header.lookupTitleOnline') : t('header.lookupTitleOffline')}
            aria-label={t('header.lookup')}
            className="h-9 px-2.5 lg:px-3"
          >
            <LanguagesIcon size="sm"  />
            <span className="hidden xl:inline text-caption font-medium">{t('header.lookup')}</span>
          </Button>
          <span className="hidden flex-1 lg:block" />
          {/* โน้ตด่วน — มือถือเท่านั้น (desktop อยู่บน AppRail) */}
          <IconButton label={t('scratchpad.title')} size="md" variant="ghost" icon={<StickyNoteIcon size="sm" />} type="button" onClick={() => setScratchpadOpen(true)} className="text-text-secondary lg:hidden" />
          <ThemeToggle />
          <LanguageToggle />
          <Button
            type="button"
            onClick={() => (activeList === 'vocab' ? openAddVocab() : openAddSentence())}
            aria-label={activeList === 'vocab' ? t('header.addVocabAria') : t('header.addSentenceAria')}
            title={t('header.fabTitle', { label: activeList === 'vocab' ? t('header.addVocabAria') : t('header.addSentenceAria') })}
            className="hidden h-9 gap-1.5 px-3 text-caption font-semibold lg:inline-flex"
          >
            <PlusIcon size="sm" /> {t('header.add')}
            <kbd className="rounded-control-sm border border-current/40 px-1 font-mono text-caption leading-none opacity-80">N</kbd>
          </Button>
        </div>
      </header>

      {/* ================= เนื้อหาหลัก — desktop 3 คอลัมน์: คอลเลกชัน | รายการ | วันนี้ (ตาม mockup) =================
          มือถือ: ไหลตามธรรมชาติ scroll ทั้งหน้า (pb-28 = เว้นแถบเมนูล่าง + FAB)
          desktop (lg): lock ความสูงใต้แถบบน (h-[calc(100dvh-4rem)]) แล้ว scroll เฉพาะพื้นที่รายการ/แผงข้าง */}
      <main className="relative z-10 flex w-full flex-col gap-4 px-4 py-4 pb-28 md:px-6 lg:grid lg:h-[calc(100dvh-4rem)] lg:grid-cols-[232px_minmax(0,1fr)_320px] lg:gap-0 lg:overflow-hidden lg:p-0">

        <LibrarySidebar
          corpus={current}
          activeList={activeList}
          activeTag={activeTag}
          situation={situation}
          onlyFavorite={onlyFavorite}
          onlyToReview={onlyToReview}
          onPickCollection={pickCollection}
          onToggleFavorite={() => setOnlyFavorite(!onlyFavorite)}
          onPickLeech={(on) => pickSituation(on ? LEECH_FILTER : null)}
          className="hidden lg:flex lg:overflow-y-auto"
        />

        {/* คอลัมน์กลาง: หัวภาษา + แท็บ + ตัวกรอง + รายการ */}
        <div className="flex min-w-0 flex-col gap-4 lg:min-h-0 lg:px-7 lg:py-5">

        {/* ตัวเลือกภาษาบนมือถือ — dropdown เต็มความกว้าง (desktop อยู่ในแถบบน) */}
        <LanguageSelect value={activeCode} onChange={changeLang} className="lg:hidden" />

        {/* แถบสถานะ — ออฟไลน์ / กำลังดูฉบับ snapshot (DB ล่มขณะ online) */}
        {!online && <OfflineBanner kind="offline" />}
        {usingSnapshot && <OfflineBanner kind="stale" savedAt={bootSnapshot?.savedAt} />}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h2 className="text-heading-md font-semibold tracking-tight">{activeLang?.label ?? ''}</h2>
          <span className="text-body-sm text-text-secondary tabular-nums">{t('vault.countsLine', { s: current.sentences.length, v: current.vocab.length })}</span>
          <span className="flex-1" />
          <ViewToggle viewMode={viewMode} onChange={setViewMode} />
        </div>

        <VaultTabs
          activeList={activeList}
          sentences={current.sentences.length}
          vocab={current.vocab.length}
          onPickList={(id) => { setViewMode('list'); setActiveList(id) }}
        />

        {/* toolbar ตัวกรอง (สถานะ/ระดับ/เรียงลำดับ) — วางเหนือรายการทุกจอ (core loop ต้องเห็นเสมอ) */}
        {viewMode === 'list' && (
          <VaultToolbar
            status={status}
            onStatusChange={setStatus}
            sortMode={sortMode}
            onSortChange={setSortMode}
            onlyFavorite={onlyFavorite}
            onToggleFavorite={() => setOnlyFavorite(!onlyFavorite)}
            onlyToReview={onlyToReview}
            onToggleToReview={() => setOnlyToReview(!onlyToReview)}
            hasLevels={hasLevels}
            levelFilter={levelFilter}
            onLevelChange={changeLevel}
          />
        )}

        {/* การ์ดเต็มความกว้างทุกจอ — เดิม desktop แบ่งขวาเป็น aside 24rem (Quick Note+toolbar+ผลฝึกพูด)
            ยุบทิ้งแล้ววางเป็นแถวเดียวทุกจอ: toolbar เหนือการ์ด / ผลฝึกพูดแผงลอยล่างจอ
            (Quick Note ย้ายออกจาก page flow เป็น sheet หลังปุ่มในแถวแท็บ — ดู ScratchpadSheet)
            lg:flex-1+min-h-0 ส่งต่อจาก <main> ที่ lock ความสูง — ให้กริดการ์ดเป็นคน scroll ภายใน ไม่ใช่ทั้งหน้า */}
        <SpeakResultContext.Provider value={setSpeakResult}>
        {viewMode === 'list' ? (
          <section className="flex flex-col gap-4 min-w-0 lg:flex-1 lg:min-h-0">
            {/* chip ตัวกรองที่กำลังใช้ — กด chip = ปิดตัวกรองนั้นทันที (พร้อมจำนวนผลลัพธ์) */}
            {filterChips.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {filterChips.map((c) => {
                  const Icon = c.icon
                  return (
                    <Button
                      key={c.key}
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={c.clear}
                      title={t('filters.clearChipAria', { label: c.label })}
                      aria-label={t('filters.clearChipAria', { label: c.label })}
                      className="max-w-60 bg-background-subtle/50 text-text-primary/80 hover:border-border-default"
>
                      {Icon && <Icon aria-hidden size="sm" className="opacity-70 shrink-0" />}
                      <span className="truncate min-w-0">{c.label}</span>
                      <XIcon size="sm" aria-hidden className="opacity-70 shrink-0" />
                    </Button>
                  )
                })}
                <span className="text-caption text-text-secondary tabular-nums">
                  {t('filters.foundCount', { n: activeList === 'sentences' ? filteredSentences.length : filteredVocab.length })}
                </span>
                {filterChips.length >= 2 && (
                  <Button type="button" variant="ghost" size="sm" onClick={clearAllFilters} className="h-auto px-1 text-caption">
                    {t('filters.clearAll')}
                  </Button>
                )}
              </div>
            )}

            {/* คลังประโยค */}
            {activeList === 'sentences' && (
            <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0 lg:overflow-y-auto scroll-faded lg:pr-1">
              {langLoadFailed ? (
                <VaultListState kind="sentences" state="load-failed" langLabel={activeLang?.label ?? ''} onRetry={retryLangLoad} />
              ) : isLoadingThisLang ? (
                <VaultListState kind="sentences" state="loading" langLabel={activeLang?.label ?? ''} />
              ) : !q && current.sentences.length === 0 ? (
                <VaultListState kind="sentences" state="empty-corpus" langLabel={activeLang?.label ?? ''} langCc={activeLang?.cc} onAddFirst={openAddSentence} showCta={online} onFindTranslation={() => setLookupOpen(true)} />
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
                <div className="@container shrink-0 overflow-hidden rounded-container-lg border border-border-subtle bg-surface-card">
                  {pagedSentences.slice.map((item) => (
                    <SentenceCard
                      key={item.id}
                      item={item}
                      tts={activeLang?.tts ?? 'en-US'}
                      register={thaiRegister}
                      onSpeak={handleSpeak}
                      onEdit={openEditSentence}
                      onDelete={requestDeleteSentence}
                      onToggleFavorite={toggleSentenceFav}
                      onToggleToReview={toggleSentenceReview}
                      onOpen={(it) => setDetailRef({ kind: 'sentence', id: it.id })}
                      onRephrase={openRephrase}
                    />
                  ))}
                </div>
              )}
            </div>
            )}

            {/* คลังคำศัพท์ */}
            {activeList === 'vocab' && (
            <div className="flex flex-col gap-3 lg:flex-1 lg:min-h-0 lg:overflow-y-auto scroll-faded lg:pr-1">
              {langLoadFailed ? (
                <VaultListState kind="vocab" state="load-failed" langLabel={activeLang?.label ?? ''} onRetry={retryLangLoad} />
              ) : isLoadingThisLang ? (
                <VaultListState kind="vocab" state="loading" langLabel={activeLang?.label ?? ''} />
              ) : !q && current.vocab.length === 0 ? (
                <VaultListState kind="vocab" state="empty-corpus" langLabel={activeLang?.label ?? ''} langCc={activeLang?.cc} onAddFirst={openAddVocab} showCta={online} onFindTranslation={() => setLookupOpen(true)} />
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
                <div className="@container shrink-0 overflow-hidden rounded-container-lg border border-border-subtle bg-surface-card">
                  {pagedVocab.slice.map((item) => (
                    <VocabCard
                      key={item.id}
                      item={item}
                      tts={activeLang?.tts ?? 'en-US'}
                      register={thaiRegister}
                      onSpeak={handleSpeak}
                      onEdit={openEditVocab}
                      onDelete={requestDeleteVocab}
                      onToggleFavorite={toggleVocabFav}
                      onToggleToReview={toggleVocabReview}
                      onOpen={(it) => setDetailRef({ kind: 'vocab', id: it.id })}
                    />
                  ))}
                </div>
              )}
            </div>
            )}

            {/* pagination ล่าง */}
            {(() => {
              const total = activeList === 'sentences' ? filteredSentences.length : filteredVocab.length
              const from = total === 0 ? 0 : (activePaged.current - 1) * pageSize + 1
              const to = from === 0 ? 0 : from + activePaged.slice.length - 1
              return (
                <div className="flex flex-wrap items-center justify-between gap-2 text-caption text-text-secondary">
                  {total > 0 && <span className="tabular-nums">{t('vault.showingRange', { from, to, total })}</span>}
                  <Pagination current={activePaged.current} pageCount={activePaged.pageCount} onPageChange={setPage} />
                </div>
              )
            })()}
          </section>
        ) : langLoadFailed ? (
          // ชั้นหนังสือก็ต้องรู้ว่าโหลดพัง/กำลังโหลด เหมือน list view — เดิม render ชั้นเปล่าทั้ง 6 ชั้น
          // ให้เข้าใจผิดว่า "คลังว่าง" ทั้งที่จริงคือ DB พัง/กำลังดึงข้อมูล
          <VaultListState kind="sentences" scope="all" state="load-failed" langLabel={activeLang?.label ?? ''} onRetry={retryLangLoad} />
        ) : isLoadingThisLang ? (
          <VaultListState kind="sentences" scope="all" state="loading" langLabel={activeLang?.label ?? ''} />
        ) : !q && current.sentences.length === 0 && current.vocab.length === 0 ? (
          // คลังว่างจริงๆ → การ์ดชวนเพิ่มรายการแรก แทนกล่อง dashed 6 ชั้นที่กดอะไรไม่ได้
          <VaultListState kind="sentences" scope="all" state="empty-corpus" langLabel={activeLang?.label ?? ''} langCc={activeLang?.cc} onAddFirst={openAddSentence} showCta={online} onFindTranslation={() => setLookupOpen(true)} />
        ) : settledQuery.trim() && shelvesData.sentences.length === 0 && shelvesData.vocab.length === 0 ? (
          // ค้นไม่ตรงเลยทุกชั้น (รอคำค้นนิ่งก่อนสลับ view — กันปุ่มโผล่ใต้นิ้วที่กำลังแตะ) → เหลือแค่การ์ดแนะนำหาคำแปล
          <div className="py-8 px-4 rounded-container-lg border border-dashed border-border-subtle bg-surface-card/60 text-center space-y-4">
            <p className="text-body-sm text-text-secondary">
              {t('vault.shelvesNoMatch', { query: debouncedQuery, lang: activeLang?.label ?? '' })}
            </p>
            <Button
              type="button"
              variant="secondary"
              className="gap-1.5"
              onClick={() => setLookupOpen(true)}
>
              <LanguagesIcon size="sm" className="text-(--lang-accent)" /> {t('vault.findCta')}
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
        </div>

        {/* แผง "วันนี้" — desktop คอลัมน์ขวา / มือถือการ์ดย่อบนสุด (max-lg:order-first ดันขึ้นก่อนคอลัมน์กลาง) */}
        <TodayPanel
          corpus={current}
          reviewLog={reviewLog}
          situation={situation}
          onPickSituation={pickSituation}
          onStart={openReview}
          onSpeak={handleSpeak}
          scratchpad={scratchpad}
          onOpenScratchpad={() => setScratchpadOpen(true)}
          className="max-lg:order-first"
        />

      </main>
      </div>

      {/* ผลฝึกพูดล่าสุด — แผงลอยล่างซ้ายทุกจอ (เดิม desktop อยู่ใน aside ขวา — ยุบแล้ว)
          right-20 เว้นช่องให้ FAB มือถือ / lg ไม่มี FAB เลยชิดขอบ + cap ความกว้างไม่ให้ยืดเต็มจอใหญ่ */}
      {speakResult && (
        <div className="fixed bottom-20 left-4 right-20 z-40 lg:bottom-4 lg:left-24 lg:right-4 lg:max-w-md">
          <SpeakResultPanel result={speakResult} onDismiss={() => setSpeakResult(null)} className="rounded-container-md bg-surface-card shadow-overlay" />
        </div>
      )}

      {/* Floating Action Button (+) — มือถือ/แท็บเล็ตเท่านั้น (desktop ใช้ปุ่ม "เพิ่ม" ในแถวแท็บ + คีย์ลัด N แทน
          → ไม่มีปุ่มลอยทับ pagination บน desktop อีกต่อไป) */}
      <IconButton label={activeList === 'vocab' ? t('header.addVocabAria') : t('header.addSentenceAria')} size="lg" variant="ghost" icon={<PlusIcon size="lg"  />} onClick={() => (activeList === 'vocab' ? openAddVocab() : openAddSentence())} className="fixed bottom-24 right-5 shadow-overlay z-50 lg:hidden" />

      {/* แผงรายละเอียด — เปิดจากชื่อรายการ; แก้/ลบ/พูดอีกแบบ ปิดแผงก่อนแล้วเปิด dialog ต่อ (กันสอง modal ซ้อน) */}
      {(() => {
        const entry: DetailEntry | null = !detailRef ? null
          : detailRef.kind === 'sentence'
            ? (() => { const it = current.sentences.find((s) => s.id === detailRef.id); return it ? { kind: 'sentence' as const, item: it } : null })()
            : (() => { const it = current.vocab.find((v) => v.id === detailRef.id); return it ? { kind: 'vocab' as const, item: it } : null })()
        return (
          <EntryDetailSheet
            entry={entry}
            open={!!entry}
            onOpenChange={(o) => { if (!o) setDetailRef(null) }}
            tts={activeLang?.tts ?? 'en-US'}
            register={thaiRegister}
            onRegisterChange={setThaiRegister}
            onSpeak={handleSpeak}
            onToggleFavorite={(e) => (e.kind === 'sentence' ? toggleSentenceFav(e.item.id) : toggleVocabFav(e.item.id))}
            onToggleToReview={(e) => (e.kind === 'sentence' ? toggleSentenceReview(e.item.id) : toggleVocabReview(e.item.id))}
            onEdit={(e) => { setDetailRef(null); if (e.kind === 'sentence') openEditSentence(e.item); else openEditVocab(e.item) }}
            onDelete={(e) => { setDetailRef(null); if (e.kind === 'sentence') requestDeleteSentence(e.item.id); else requestDeleteVocab(e.item.id) }}
            onRephrase={(it) => { setDetailRef(null); openRephrase(it) }}
          />
        )
      })()}

      {/* Dialog ฟอร์มบันทึกข้อมูล (แยก component — คุมด้วย intent + open)
          key = openNonce เปลี่ยนทุกครั้งที่เปิด → remount → lazy-init ฟอร์มใหม่จาก intent (ไม่ต้องใช้ effect) */}
      <EntryFormDialog
        key={openNonce}
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        activeCode={activeCode}
        activeLang={activeLang}
        intent={dialogIntent}
        pending={pending}
        onSaveSentence={saveSentenceGuarded}
        onSaveVocab={saveVocabGuarded}
        onSpeak={handleSpeak}
        onConsumedScratchpad={() => setScratchpad('')}
      />

      {/* Quick Note sheet — เปิดจากปุ่ม StickyNote ในแถวแท็บ (มือถือ sheet ล่าง/desktop drawer ขวา)
          ส่งโน้ต = ปิด sheet ก่อนค่อยเปิดฟอร์มเพิ่มประโยค — กันสอง modal ซ้อน (ดู addFromScratchpad) */}
      <ScratchpadSheet
        open={scratchpadOpen}
        onOpenChange={setScratchpadOpen}
        value={scratchpad}
        onChange={(v) => setScratchpad(v.slice(0, SCRATCHPAD_MAX))}
        onSend={addFromScratchpad}
        onClear={clearScratchpad}
        max={SCRATCHPAD_MAX}
      />

      {/* แผงการตั้งค่า — เปิดจากปุ่มตั้งค่า ใน header (segmented control + คำอธิบายทุกชุด — ดู SettingsSheet)
          เปิด dialog ต่อจากนี้ = ปิด sheet ก่อนเสมอ กันสอง modal ซ้อน (pattern เดียวกับ ScratchpadSheet) */}
      <SettingsSheet
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onManageData={() => { setSettingsOpen(false); setManageDataOpen(true) }}
        onLogout={() => { setSettingsOpen(false); setConfirmLogout(true) }}
      />

      {/* โหมดทบทวน (flashcard) — ย้ายไปเป็นหน้า /review ของตัวเองแล้ว (เข้าผ่านปุ่มทบทวนบน toolbar) */}

      {/* หาคำแปล (AI) — เปิดได้ตลอดจากปุ่มใน header; prefill ด้วยคำค้นปัจจุบัน */}
      <LookupDialog
        open={lookupOpen}
        onOpenChange={setLookupOpen}
        langCode={activeCode}
        langLabel={activeLang?.label ?? ''}
        initialQuery={searchQuery}
        register={thaiRegister}
        onSpeak={handleSpeak}
        onSaveVocab={saveVocabGuarded}
        onSaveSentence={saveSentenceGuarded}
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
        title={t('confirmDeleteTitle')}
        description={t('confirmDeleteDesc')}
        confirmLabel={t('confirmDeleteLabel')}
        destructive
        onConfirm={confirmDelete}
      />

      {/* Dialog ยืนยันการออกจากระบบ — เพราะ logout ล้างข้อมูลในเครื่อง (snapshot + cache) ด้วย
          กันพลาดนิ้วจากเมนู header แล้วเสียฉบับออฟไลน์ทั้งหมดไปเงียบๆ */}
      <ConfirmDialog
        open={confirmLogout}
        onOpenChange={setConfirmLogout}
        title={t('header.logoutConfirmTitle')}
        description={t('header.logoutConfirmDesc')}
        confirmLabel={t('header.logoutConfirmLabel')}
        destructive
        onConfirm={() => {
          setConfirmLogout(false)
          void clearLocalCorpus()
          logout().catch(() => toast(t("toasts.logoutFailed"), { tone: "error" }))
        }}
      />

    </div>
  )
}
