"use client"

import { useCallback, useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Plus, Search, Star, LogOut, GraduationCap, Tags, Bookmark, Languages, Database, Newspaper, X } from 'lucide-react'
import SentenceCard from "@/components/SentenceCard"
import VocabCard from "@/components/VocabCard"
import ThemeToggle from "@/components/ThemeToggle"
import LanguageToggle from "@/components/LanguageToggle"
import Flag from "@/components/Flag"
import EntryFormDialog, { type EntryFormIntent } from "@/components/EntryFormDialog"
import ConfirmDialog from "@/components/ConfirmDialog"
import ReviewDialog from "@/components/ReviewDialog"
import LookupDialog from "@/components/LookupDialog"
import RephraseDialog from "@/components/RephraseDialog"
import ManageDataDialog from "@/components/ManageDataDialog"
import CollectionShelves from "@/components/CollectionShelves"
import LibraryToggle from "@/components/LibraryToggle"
import Pagination from "@/components/Pagination"
import ScratchpadCard from "@/components/ScratchpadCard"
import SpeakResultPanel from "@/components/SpeakResultPanel"
import VaultListState from "@/components/VaultListState"
import OfflineBanner from "@/components/OfflineBanner"
import { SpeakResultContext, type SpeakResult } from "@/components/SpeakButton"
import { VoiceInput } from "@/components/VoiceInput"
import { type ShelfItem } from "@/lib/collections"
import { useI18n } from "@/components/I18nProvider"
import type { TKey } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { SORT_MODES, type SortMode } from "@/lib/vault-query"
import { useVaultSearch } from "@/lib/use-vault-search"
import { useVaultQuery } from "@/lib/use-vault-query"
import { useGuardedSaves } from "@/lib/use-guarded-saves"
import { useLocalStorage } from "@/lib/use-local-storage"
import { useLangCorpus } from "@/lib/use-lang-corpus"
import { useCorpusWrites } from "@/lib/use-corpus-writes"
import { getDict } from "@/lib/i18n"
import { useOnlineStatus } from "@/lib/use-online-status"
import { useOfflineSnapshot, useBootSnapshot } from "@/lib/use-offline-snapshot"
import { clearLocalCorpus } from "@/lib/clear-local-data"
import { useSpeak } from "@/lib/use-speech"
import { toast } from "@/lib/toast"
import type { Sentence, Vocab, LangData } from "@/lib/types"
import { LANGUAGES, LANG_BY_CODE } from "@/lib/languages"
import { normalizeLangData } from "@/lib/data"
import { logout } from "@/app/login/actions"

// ชนิดข้อมูล (Sentence, Vocab, LangData) อยู่ใน lib/types.ts — import มาใช้ร่วมกับ component

// รายการภาษา ย้ายไปรวมที่ lib/languages.ts
// เพื่อให้ RiPhSaApp, การ์ด และโหมดทบทวนใช้ร่วมกัน

// items สำหรับ Select.Root เพื่อให้ trigger แสดง flag + label ของภาษาที่เลือกอัตโนมัติ
const SELECT_ITEMS = LANGUAGES.map((l) => ({
  value: l.code,
  label: (<><Flag cc={l.cc} /> {l.label}</>),
}))

// จัดกลุ่มภาษาตามภูมิภาคสำหรับ dropdown (แบบ SelectScrollable ของ shadcn — กลุ่ม + scroll)
// ชื่อกลุ่มเก็บเป็น dictionary key — แปลตามภาษา UI ตอน render
const LANG_GROUPS: { labelKey: TKey; codes: string[] }[] = [
  { labelKey: 'header.langGroupAsia', codes: ['ja', 'ko', 'zh', 'id'] },
  { labelKey: 'header.langGroupEurope', codes: ['en', 'de', 'fr', 'es', 'it', 'pt', 'ru'] },
]

// กลุ่มภาษาที่ "เปิดใช้" เท่านั้นที่จะโผล่ใน dropdown (enabled ที่ lib/languages.ts)
// ซ่อน stub ที่ยังไม่มีเนื้อหาจริงออกจาก dropdown กันรก — ข้ามกลุ่มที่ว่างไปด้วย
const VISIBLE_LANG_GROUPS = LANG_GROUPS
  .map((g) => ({ ...g, codes: g.codes.filter((c) => LANG_BY_CODE[c]?.enabled) }))
  .filter((g) => g.codes.length > 0)

// คลังทั้งหมด (seed + ของที่ผู้ใช้เพิ่ม) อยู่ใน DB — Server Component (app/page.tsx) อ่านแล้วส่งเข้ามาเป็น prop `seed`
// การเขียน (เพิ่ม/แก้/ลบ/โปรด/import) ผ่าน Server Actions (lib/db/actions.ts) → DB → revalidatePath ทำให้ seed refresh
// ระหว่างรอ server ใช้ useOptimistic แสดงผลลัพธ์ทันที (ชั้น optimistic อยู่ที่ lib/use-corpus-writes.ts)

// key สำหรับเก็บโน้ตด่วน (scratchpad) แยกจากคลังข้อมูล (เก็บใน browser เฉพาะที่)
const SCRATCHPAD_KEY = 'riphsa:scratchpad'
// cap ความยาวโน้ตด่วน — key เดียวใน localStorage ที่ไม่มีขอบเขต กันวางข้อความยักษ์จนบวม
const SCRATCHPAD_MAX = 10_000

export default function RiPhSaApp({ seed, defaultLang, seedFailed }: { seed: LangData; defaultLang: string; seedFailed?: boolean }) {
  const { t, locale } = useI18n()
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
  } = useCorpusWrites(base, activeCode, refreshAfterWrite, t)

  // Dialog ฟอร์ม (เพิ่ม/แก้) — เปิดด้วย "intent" ที่บอกว่าจะเพิ่ม/แก้อะไร
  // openNonce เปลี่ยนทุกครั้งที่เปิด → ส่งเป็น key ให้ EntryFormDialog remount แล้ว lazy-init ฟอร์มใหม่จาก intent
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [dialogIntent, setDialogIntent] = useState<EntryFormIntent | null>(null)
  const [openNonce, setOpenNonce] = useState(0)

  // state ตัวกรอง/เรียง/มุมมอง/หน้า ย้ายไปอยู่ที่ lib/use-vault-query.ts (รวม derived lists + การ reset หน้า)
  // คงเหลือที่นี่เฉพาะ state ของ dialog/โหมดต่างๆ ที่ผูกกับหน้านี้โดยตรง

  // Scratchpad ย่อได้ (ปิดเริ่มต้น — ไม่ให้กินพื้นที่เหนือเนื้อหาหลัก) + เปิด/ปิดโหมดทบทวน
  const [scratchpadOpen, setScratchpadOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [lookupOpen, setLookupOpen] = useState(false) // dialog "หาคำแปล" (การกระทำหลัก)
  const [rephraseTarget, setRephraseTarget] = useState<Sentence | null>(null) // dialog "พูดอีกแบบ"
  const [manageDataOpen, setManageDataOpen] = useState(false) // dialog "จัดการข้อมูล" (import/export)

  // ผลฝึกพูดล่าสุด — SpeakButton ส่งขึ้นผ่าน SpeakResultContext → แสดงใน column ขวา (aside)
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
    viewMode, setViewMode,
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
    openForm({ kind: "add-sentence", prefill: text, fromScratchpad: true })
  }
  const clearScratchpad = () => setScratchpad('')

  // คีย์ลัด: "/" = โฟกัสช่องค้นหา, "n" = เพิ่มรายการใหม่ (ตามคลังที่กำลังดู) — ข้ามตอนกำลังพิมพ์/เปิด Dialog
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      // มี dialog ใดเปิดอยู่ → ปุ่มลัดไม่ทะลุ (กัน n// ไปสั่งอะไรที่อยู่หลัง modal)
      if (isFormOpen || reviewOpen || confirmDel || lookupOpen || !!rephraseTarget || manageDataOpen) return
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
  }, [activeList, isFormOpen, reviewOpen, confirmDel, lookupOpen, rephraseTarget, manageDataOpen, openAddSentence, openAddVocab])

  // gimmick "Atelier": ฉีดสี accent ตามภาษาที่เลือกลง CSS var --lang-accent (ดาวโปรด/แถบ progress/selection)
  useEffect(() => {
    const accent = LANG_BY_CODE[activeCode]?.accent
    if (accent) document.documentElement.style.setProperty('--lang-accent', accent)
  }, [activeCode])

  // เจาะเข้า list view ตามคอลเลกชัน (drillIntoCollection) ย้ายไปอยู่ใน lib/use-vault-query.ts

  // ระบบอ่านออกเสียง (TTS) — hook กลาง (lib/use-speech.ts) ใช้ร่วมกับหน้าบทความ (/article)
  const handleSpeak = useSpeak(activeCode)

  // ---- chip ตัวกรองที่กำลังใช้ (แสดงเหนือกริดการ์ด) ----
  // เดิม feedback ของตัวกรองอยู่แค่ปุ่ม/ดรอปดาวน์ใน sidebar ซึ่งจางเกิน จนกด "ดูทั้งหมด" จากชั้นหนังสือ
  // แล้วเหมือนมาหน้าแรกเฉยๆ — แถวนี้ทำให้เห็นชัดว่ากำลังกรองอะไรอยู่ และปิดทีละตัวได้ในคลิกเดียว
  const filterChips: { key: string; label: string; icon?: typeof Star; clear: () => void }[] = []
  // chip คำค้น — เดิมค้นอย่างเดียวไม่มี chip/จำนวนผล (แถว chip โผล่เฉพาะตัวกรองอื่น) → เห็นว่ากำลังกรองด้วยอะไร + ปิดได้ที่ content เอง
  // (ตัดยาวด้วย CSS truncate ที่ span ด้านล่าง — ไม่ slice ใน JS เพราะตัดกลาง Thai combining mark พัง และ aria-label ได้คำค้นเต็ม)
  const trimmedQuery = debouncedQuery.trim()
  if (trimmedQuery) filterChips.push({ key: 'q', label: t('filters.searchChip', { q: trimmedQuery }), icon: Search, clear: () => setSearchQuery('') })
  if (activeTag) filterChips.push({ key: 'tag', label: `#${activeTag}`, icon: Tags, clear: () => setActiveTag(null) })
  if (onlyFavorite) filterChips.push({ key: 'fav', label: t('filters.favChip'), icon: Star, clear: () => setOnlyFavorite(false) })
  if (onlyToReview) filterChips.push({ key: 'review', label: t('filters.reviewChip'), icon: Bookmark, clear: () => setOnlyToReview(false) })

  // ล้างทั้งหมด = เคลียร์คำค้นที่ header (state ของหน้านี้) + ตัวกรองของ list view (จาก useVaultQuery)
  const clearAllFilters = () => {
    setSearchQuery('')
    resetFilters()
  }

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
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
        <div className="text-center max-w-sm rounded-2xl border border-dashed border-destructive/40 px-6 py-10">
          <p className="text-sm font-semibold">{t("vault.seedFailedTitle")}</p>
          <p className="mt-1.5 text-xs text-muted-foreground">{t("vault.seedFailedDesc")}</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-4 text-sm font-medium text-primary hover:underline">
            {t("common.retry")}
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
          <div className="relative order-last basis-full sm:order-0 sm:basis-auto sm:flex-1 sm:max-w-md" title={t('header.searchShortcutTitle')}>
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
              placeholder={t('header.searchPlaceholder')}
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
            title={online ? t('header.lookupTitleOnline') : t('header.lookupTitleOffline')}
            aria-label={t('header.lookup')}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-white/10 border border-white/15 px-2.5 sm:px-3 text-zinc-200 hover:bg-white/15 hover:text-white transition-colors shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Languages className="h-4 w-4" />
            <span className="hidden sm:inline text-xs font-medium">{t('header.lookup')}</span>
          </button>
          {/* บทความวันนี้ (AI) — หน้าแยก /article: อ่านเต็มจอ แตะคำดูความหมายแบบ dialog
              เจนครั้งแรกของวันแล้วเก็บใน DB (ใช้ quota วันละ 1 ครั้ง)
              (ออฟไลน์ใช้ไม่ได้ — ต้องมีเน็ตถึงดึง/เจนได้ → กัน navigation กัน dead-end; Link ไม่มี prop disabled) */}
          <Link
            href="/article"
            onClick={(e) => { if (!online) e.preventDefault() }}
            aria-disabled={!online}
            tabIndex={online ? 0 : -1}
            title={online ? t('header.articleTitleOnline') : t('header.articleTitleOffline')}
            aria-label={t('header.article')}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-md bg-white/10 border border-white/15 px-2.5 sm:px-3 text-zinc-200 hover:bg-white/15 hover:text-white transition-colors shrink-0",
              !online && "opacity-40 cursor-not-allowed hover:bg-white/10 hover:text-zinc-200",
            )}
          >
            <Newspaper className="h-4 w-4" />
            <span className="hidden sm:inline text-xs font-medium">{t('header.article')}</span>
          </Link>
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
                <SelectValue placeholder={t('header.langSelectPlaceholder')} />
              </SelectTrigger>
              <SelectContent align="end">
                {VISIBLE_LANG_GROUPS.map((g) => (
                  <SelectGroup key={g.labelKey}>
                    <SelectLabel>{t(g.labelKey)}</SelectLabel>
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
          <LanguageToggle />
          <button
            type="button"
            onClick={() => setManageDataOpen(true)}
            aria-label={t('header.manageDataAria')}
            title={t('header.manageDataAria')}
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
              logout().catch(() => toast(t("toasts.logoutFailed"), { tone: "error" }))
            }}
            aria-label={t('header.logoutAria')}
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
              { id: 'list', key: 'viewMode.list' },
              { id: 'shelves', key: 'viewMode.shelves' },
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
                {t(opt.key)}
                {/* ป้ายรอง = อีกภาษาหนึ่ง (คงดีไซน์สองภาษาเดิม — สลับตามภาษา UI ที่เลือก) */}
                <span className={cn("hidden sm:inline font-normal", viewMode === opt.id ? "text-primary-foreground/70" : "text-muted-foreground")}>{getDict(locale === 'th' ? 'en' : 'th')[opt.key]}</span>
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

          {/* toolbar: 2 แถว — เรียงลำดับ (บน), โปรด|คั่นหน้า|ทบทวน (ล่าง)
              กรองแท็กไม่มี dropdown/ชิปบนการ์ดแล้ว — activeTag ตั้งจากการเจาะชั้น "บทพูดจากหนัง" แล้วเคลียร์ผ่าน chip ด้านบน */}
          <div className="flex flex-col gap-2">
            {/* เรียงลำดับ */}
            <div className="flex gap-2">
              <div className="flex-1 min-w-0">
                <Select value={sortMode} onValueChange={(v) => { if (typeof v === 'string' && (SORT_MODES as readonly string[]).includes(v)) setSortMode(v as SortMode) }}>
                  <SelectTrigger className="w-full" aria-label={t('filters.sortAria')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="newest">{t('filters.sortNewest')}</SelectItem>
                    <SelectItem value="oldest">{t('filters.sortOldest')}</SelectItem>
                    <SelectItem value="az">{t('filters.sortAz')}</SelectItem>
                    <SelectItem value="thai">{t('filters.sortThaiAz')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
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
                <Star className={cn("h-3.5 w-3.5", onlyFavorite && "fill-(--lang-accent-ink) text-(--lang-accent-ink)")} /> {t('filters.favorite')}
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
                <Bookmark className={cn("h-3.5 w-3.5", onlyToReview && "fill-(--lang-accent-ink) text-(--lang-accent-ink)")} /> {t('filters.bookmark')}
              </button>
              <Button
                type="button"
                variant="outline"
                className="h-9 flex-1 rounded-md text-xs font-medium gap-1.5"
                onClick={() => setReviewOpen(true)}
                disabled={current.sentences.length + current.vocab.length === 0}
                title={t('filters.reviewTitle')}
              >
                <GraduationCap className="h-3.5 w-3.5" /> {t('filters.review')}
              </Button>
            </div>
          </div>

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
                      title={t('filters.clearChipAria', { label: c.label })}
                      aria-label={t('filters.clearChipAria', { label: c.label })}
                      className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full border border-border/60 bg-muted/50 text-foreground/80 hover:border-foreground/30 hover:text-foreground transition-colors max-w-60"
                    >
                      {Icon && <Icon aria-hidden className="h-3 w-3 opacity-70 shrink-0" />}
                      <span className="truncate min-w-0">{c.label}</span>
                      <X aria-hidden className="h-3 w-3 opacity-70 shrink-0" />
                    </button>
                  )
                })}
                <span className="text-xs text-muted-foreground tabular-nums">
                  {t('filters.foundCount', { n: activeList === 'sentences' ? filteredSentences.length : filteredVocab.length })}
                </span>
                {filterChips.length >= 2 && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="text-[11px] font-medium text-muted-foreground hover:text-destructive transition-colors px-1"
                  >
                    {t('filters.clearAll')}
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
                      tts={activeLang?.tts ?? 'en-US'}
                      onSpeak={handleSpeak}
                      onEdit={openEditSentence}
                      onDelete={requestDeleteSentence}
                      onToggleFavorite={toggleSentenceFav}
                      onToggleToReview={toggleSentenceReview}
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
              {t('vault.shelvesNoMatch', { query: debouncedQuery, lang: activeLang?.label ?? '' })}
            </p>
            <Button
              type="button"
              variant="outline"
              className="rounded-xl gap-1.5"
              onClick={() => setLookupOpen(true)}
            >
              <Languages className="h-4 w-4 text-(--lang-accent)" /> {t('vault.findCta')}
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
        aria-label={activeList === 'vocab' ? t('header.addVocabAria') : t('header.addSentenceAria')}
        title={t('header.fabTitle', { label: activeList === 'vocab' ? t('header.addVocabAria') : t('header.addSentenceAria') })}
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

    </div>
  )
}
