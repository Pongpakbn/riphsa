"use client"

import { useCallback, useState, useTransition, useOptimistic } from 'react'
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Plus, Search, Sparkles, Star, X, LogOut } from 'lucide-react'
import SentenceCard from "@/components/SentenceCard"
import VocabCard from "@/components/VocabCard"
import ThemeToggle from "@/components/ThemeToggle"
import DataMenu from "@/components/DataMenu"
import Flag from "@/components/Flag"
import EntryFormDialog, { type EntryFormIntent } from "@/components/EntryFormDialog"
import ConfirmDialog from "@/components/ConfirmDialog"
import { VoiceInput } from "@/components/VoiceInput"
import { cn, searchNorm } from "@/lib/utils"
import { useLocalStorage } from "@/lib/use-local-storage"
import type { Sentence, Vocab, LangData } from "@/lib/types"
import { normalizeLangData } from "@/lib/data"
import {
  upsertSentence, deleteSentence as deleteSentenceAction,
  upsertVocab, deleteVocab as deleteVocabAction,
  toggleSentenceFavorite, toggleVocabFavorite,
  replaceCorpus,
} from "@/lib/db/actions"
import { logout } from "@/app/login/actions"

// ชนิดข้อมูล (Sentence, Vocab, LangData) อยู่ใน lib/types.ts — import มาใช้ร่วมกับ component

// รายการภาษาเป้าหมาย (preset) — cc = รหัสประเทศ ISO alpha-2 สำหรับรูปธง, tts = รหัส BCP-47
type Language = { code: string; label: string; cc: string; tts: string }
const LANGUAGES: Language[] = [
  { code: 'en', label: 'English',    cc: 'us', tts: 'en-US' }, // cc ใช้ 'us' ให้ตรงกับ TTS en-US (เดิม 'gb' ขัดกับเสียง)
  { code: 'ja', label: 'Japanese',   cc: 'jp', tts: 'ja-JP' },
  { code: 'ko', label: 'Korean',     cc: 'kr', tts: 'ko-KR' },
  { code: 'zh', label: 'Chinese',    cc: 'cn', tts: 'zh-CN' },
  { code: 'id', label: 'Indonesian', cc: 'id', tts: 'id-ID' },
  { code: 'de', label: 'German',     cc: 'de', tts: 'de-DE' },
  { code: 'fr', label: 'French',     cc: 'fr', tts: 'fr-FR' },
  { code: 'es', label: 'Spanish',    cc: 'es', tts: 'es-ES' },
  { code: 'it', label: 'Italian',    cc: 'it', tts: 'it-IT' },
  { code: 'pt', label: 'Portuguese', cc: 'pt', tts: 'pt-PT' },
  { code: 'ru', label: 'Russian',    cc: 'ru', tts: 'ru-RU' },
]

// lookup code → ภาษา (สำหรับ flag/label/tts ของภาษาที่กำลังดู)
const LANG_BY_CODE: Record<string, Language> = Object.fromEntries(
  LANGUAGES.map((l) => [l.code, l])
)

// รายการสถานการณ์ (scenarios) — กลุ่มประโยคตามบริบทการสื่อสารจริง
type Scenario = { id: string; label: string }
const SCENARIOS: Scenario[] = [
  { id: 'intro', label: 'แนะนำตัว' },
  { id: 'restaurant', label: 'ร้านอาหาร' },
  { id: 'work', label: 'ประชุม/งาน' },
  { id: 'travel', label: 'ท่องเที่ยว' },
  { id: 'shopping', label: 'ช้อปปิ้ง' },
  { id: 'daily', label: 'ทั่วไป' },
]
const SCENARIO_BY_ID: Record<string, Scenario> = Object.fromEntries(
  SCENARIOS.map((s) => [s.id, s])
)

// items สำหรับ Select.Root เพื่อให้ trigger แสดง flag + label ของภาษาที่เลือกอัตโนมัติ
const SELECT_ITEMS = LANGUAGES.map((l) => ({
  value: l.code,
  label: (<><Flag cc={l.cc} /> {l.label}</>),
}))

// เรียง array ตาม key สตริง + ทิศทาง (locale-aware, numeric) — คืน array ใหม่ ไม่แก้ของเดิม
function sortStr<T>(items: T[], key: (t: T) => string, dir: 'asc' | 'desc'): T[] {
  const arr = [...items]
  arr.sort((a, b) => {
    const c = key(a).localeCompare(key(b), undefined, { sensitivity: 'base', numeric: true })
    return dir === 'asc' ? c : -c
  })
  return arr
}

// คลังทั้งหมด (seed + ของที่ผู้ใช้เพิ่ม) อยู่ใน DB — Server Component (app/page.tsx) อ่านแล้วส่งเข้ามาเป็น prop `seed`
// การเขียน (เพิ่ม/แก้/ลบ/โปรด/import) ผ่าน Server Actions (lib/db/actions.ts) → DB → revalidatePath ทำให้ seed refresh
// ระหว่างรอ server ใช้ useOptimistic แสดงผลลัพธ์ทันที → UI ไม่กระตุก

// key สำหรับเก็บโน้ตด่วน (scratchpad) แยกจากคลังข้อมูล (เก็บใน browser เฉพาะที่)
const SCRATCHPAD_KEY = 'riphsa:scratchpad'

// operation ที่ apply ลง optimistic state ทันที (ก่อน server ตอบ) — แต่ละชนิด map กับ Server Action ตัวหนึ่ง
type OptimisticOp =
  | { kind: "upsert-sentence"; lang: string; item: Sentence }
  | { kind: "upsert-vocab"; lang: string; item: Vocab }
  | { kind: "delete-sentence"; lang: string; id: string }
  | { kind: "delete-vocab"; lang: string; id: string }
  | { kind: "fav-sentence"; lang: string; id: string }
  | { kind: "fav-vocab"; lang: string; id: string }
  | { kind: "replace"; data: Record<string, LangData> }

// reducer สำหรับ useOptimistic — ปรับเฉพาะภาษาที่เปลี่ยน (เหลือภาษาอื่น reference เดิม), ไม่แก้ state เดิม
function applyOptimistic(state: Record<string, LangData>, op: OptimisticOp): Record<string, LangData> {
  const next = { ...state }
  const ensure = (l: string): LangData => (next[l] ??= { sentences: [], vocab: [] })
  switch (op.kind) {
    case "upsert-sentence": {
      const d = ensure(op.lang)
      const exists = d.sentences.some((s) => s.id === op.item.id)
      next[op.lang] = { ...d, sentences: exists ? d.sentences.map((s) => (s.id === op.item.id ? op.item : s)) : [op.item, ...d.sentences] }
      return next
    }
    case "upsert-vocab": {
      const d = ensure(op.lang)
      const exists = d.vocab.some((v) => v.id === op.item.id)
      next[op.lang] = { ...d, vocab: exists ? d.vocab.map((v) => (v.id === op.item.id ? op.item : v)) : [op.item, ...d.vocab] }
      return next
    }
    case "delete-sentence": {
      const d = next[op.lang]; if (!d) return next
      next[op.lang] = { ...d, sentences: d.sentences.filter((s) => s.id !== op.id) }
      return next
    }
    case "delete-vocab": {
      const d = next[op.lang]; if (!d) return next
      next[op.lang] = { ...d, vocab: d.vocab.filter((v) => v.id !== op.id) }
      return next
    }
    case "fav-sentence": {
      const d = next[op.lang]; if (!d) return next
      next[op.lang] = { ...d, sentences: d.sentences.map((s) => (s.id === op.id ? { ...s, favorite: !(s.favorite ?? false) } : s)) }
      return next
    }
    case "fav-vocab": {
      const d = next[op.lang]; if (!d) return next
      next[op.lang] = { ...d, vocab: d.vocab.map((v) => (v.id === op.id ? { ...v, favorite: !(v.favorite ?? false) } : v)) }
      return next
    }
    case "replace":
      return op.data
  }
}

export default function RiPhSaApp({ seed }: { seed: Record<string, LangData> }) {
  // state ค้นหา + ภาษาปัจจุบัน
  const [searchQuery, setSearchQuery] = useState('')
  const [activeCode, setActiveCode] = useState('en')

  // useTransition สำหรับ Server Actions (เขียน DB) — pending = กำลังรอ server ตอบ
  const [pending, startTransition] = useTransition()

  // optimistic layer: แสดงผลจากตัวนี้แทน seed ตรงๆ → เขียนแล้ว UI อัปเดตทันทีก่อน server ตอบ
  // เมื่อ server revalidate ส่ง seed ใหม่มา useOptimistic จะ reconcile กลับอัตโนมัติ (ไม่กระพริบ)
  const [optimisticData, addOptimistic] = useOptimistic<Record<string, LangData>, OptimisticOp>(seed, applyOptimistic)
  const dataByLang = optimisticData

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
  const [sortMode, setSortMode] = useState<'newest' | 'oldest' | 'az'>('newest')
  const [onlyFavorite, setOnlyFavorite] = useState(false)
  const [activeTag, setActiveTag] = useState<string | null>(null)

  // โน้ตด่วน (scratchpad) — เก็บถาวรใน localStorage แยกจากคลังข้อมูลหลัก
  const [scratchpad, setScratchpad] = useLocalStorage<string>(SCRATCHPAD_KEY, '')

  // ข้อมูลของภาษาที่กำลังดู — normalize เติม field ใหม่ (favorite/tags/createdAt) ให้ครบ
  const current: LangData = normalizeLangData(dataByLang[activeCode])
  const activeLang = LANG_BY_CODE[activeCode]

  // ---- เปิด Dialog ฟอร์ม: ตั้ง intent + เพิ่ม nonce (remount) + เปิด ----
  const openForm = (intent: EntryFormIntent) => {
    setDialogIntent(intent)
    setOpenNonce((n) => n + 1)
    setIsFormOpen(true)
  }
  const openAddSentence = () => openForm({ kind: "add-sentence" })
  const openEditSentence = (item: Sentence) => openForm({ kind: "edit-sentence", item })
  const openAddVocab = () => openForm({ kind: "add-vocab" })
  const openEditVocab = (item: Vocab) => openForm({ kind: "edit-vocab", item })

  // เอาข้อความใน scratchpad ไปเปิดฟอร์มเพิ่มประโยค (preload) — โหมดนี้ Dialog จะแจ้งกลับให้ล้าง scratchpad หลังบันทึกจริง
  const addFromScratchpad = () => {
    const text = scratchpad.trim()
    if (!text) return
    openForm({ kind: "add-sentence", prefill: text, fromScratchpad: true })
  }
  const clearScratchpad = () => setScratchpad('')

  // ---- บันทึก (Dialog ประกอบ item สมบูรณ์ส่งมา) → optimistic + Server Action ----
  const saveSentence = (item: Sentence) => {
    startTransition(async () => {
      addOptimistic({ kind: "upsert-sentence", lang: activeCode, item })
      await upsertSentence(activeCode, item)
    })
  }
  const saveVocab = (item: Vocab) => {
    startTransition(async () => {
      addOptimistic({ kind: "upsert-vocab", lang: activeCode, item })
      await upsertVocab(activeCode, item)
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
      addOptimistic(kind === "delete-sentence" ? { kind: "delete-sentence", lang: activeCode, id } : { kind: "delete-vocab", lang: activeCode, id })
      if (kind === "delete-sentence") await deleteSentenceAction(activeCode, id)
      else await deleteVocabAction(activeCode, id)
    })
  }

  // ---- สลับรายการโปรด ----
  const toggleSentenceFav = (id: string) => {
    startTransition(async () => { addOptimistic({ kind: "fav-sentence", lang: activeCode, id }); await toggleSentenceFavorite(activeCode, id) })
  }
  const toggleVocabFav = (id: string) => {
    startTransition(async () => { addOptimistic({ kind: "fav-vocab", lang: activeCode, id }); await toggleVocabFavorite(activeCode, id) })
  }

  // ---- import แทนที่คลังทั้งหมด (ยืนยันอยู่ใน DataMenu) → optimistic + Server Action ----
  const handleImport = (d: Record<string, LangData>) => {
    startTransition(async () => { addOptimistic({ kind: "replace", data: d }); await replaceCorpus(d) })
  }

  // ฟังก์ชันระบบอ่านออกเสียง (TTS) — cancel เสียงเดิมก่อนเริ่มใหม่ + เลือก voice ตามภาษาที่เลือก
  const handleSpeak = useCallback((text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return
    const synth = window.speechSynthesis
    synth.cancel() // ตัดเสียงที่กำลังเล่น/ต่อคิวเดิม กันซ้อนกันเวลากดรัวๆ
    const utterance = new SpeechSynthesisUtterance(text)
    const tts = activeLang?.tts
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
  }, [activeLang?.tts])

  // กรอง + เรียงลำดับ — ใช้ร่วมกับ search/category/โปรด/แท็ก และ sortMode
  // q = คำค้นที่ normalize แล้ว (ลบวรรคตอน/สระมีอักขระ) เพื่อให้ค้นด้วยเสียงตรงแม้ speech ไม่ส่งเครื่องหมาย
  const q = searchNorm(searchQuery)
  const passesFilters = (opts: {
    text: string
    thai: string
    fav: boolean
    tags: string[]
    category?: string
  }) => {
    if (q && !searchNorm(opts.text).includes(q) && !searchNorm(opts.thai).includes(q)) return false
    if (onlyFavorite && !opts.fav) return false
    if (activeTag && !opts.tags.includes(activeTag)) return false
    if (opts.category !== undefined && activeCategory !== 'all' && opts.category !== activeCategory) return false
    return true
  }

  const filteredSentences = (() => {
    const filtered = current.sentences.filter((s) =>
      passesFilters({
        text: s.sentence,
        thai: s.thai,
        fav: s.favorite ?? false,
        tags: s.tags ?? [],
        category: s.category,
      }),
    )
    if (sortMode === 'newest') return sortStr(filtered, (s) => s.createdAt ?? '', 'desc')
    if (sortMode === 'oldest') return sortStr(filtered, (s) => s.createdAt ?? '', 'asc')
    return sortStr(filtered, (s) => s.sentence, 'asc')
  })()

  const filteredVocab = (() => {
    const filtered = current.vocab.filter((v) =>
      passesFilters({
        text: v.word,
        thai: v.thai,
        fav: v.favorite ?? false,
        tags: v.tags ?? [],
      }),
    )
    if (sortMode === 'newest') return sortStr(filtered, (v) => v.createdAt ?? '', 'desc')
    if (sortMode === 'oldest') return sortStr(filtered, (v) => v.createdAt ?? '', 'asc')
    return sortStr(filtered, (v) => v.word, 'asc')
  })()

  return (
    <div className="relative overflow-hidden min-h-screen bg-background text-foreground flex justify-center p-4 md:p-12 lg:p-16">

      {/* glow พื้นหลังจางๆ — เพิ่มมิติ ให้ความรู้สึกลึก โดยไม่บดบังเนื้อหา
          (z-0 อยู่ใต้ content ที่เป็น relative z-10; blur + opacity ต่ำเลย subtle) */}
      <div aria-hidden className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute top-1/4 -right-40 h-96 w-96 rounded-full bg-primary/6 blur-3xl" />
      </div>

      {/* Wrapper หลัก: คอลัมน์เดียวจัดกึ่งกลาง */}
      <div className="relative z-10 w-full max-w-3xl flex flex-col gap-5">

        {/* ================= HEADER (เต็มจอด้านบน — ชื่อแอป + นับ/ธีม/ข้อมูล/ออก) ================= */}
        <header className="flex justify-between items-center pt-2 gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles className="w-5 h-5 text-primary shrink-0" />
            <h1 className="text-2xl font-bold tracking-tight bg-linear-to-r from-primary to-primary/60 bg-clip-text text-transparent truncate">riphsa</h1>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <div className="hidden sm:flex gap-3 text-xs text-muted-foreground bg-muted/80 px-3 py-1.5 rounded-full font-medium border border-border/40">
              <span>Sentences: {current.sentences.length}</span>
              <span>Vocab: {current.vocab.length}</span>
            </div>
            <ThemeToggle />
            <DataMenu data={dataByLang} onImport={handleImport} />
            <button
              type="button"
              onClick={() => logout()}
              aria-label="ออกจากระบบ"
              className="h-9 w-9 inline-flex items-center justify-center rounded-full text-muted-foreground hover:bg-muted transition-colors"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* ================= แถวควบคุม: เลือกภาษา + ค้นหา ================= */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="sm:w-56">
            <Select
              value={activeCode}
              onValueChange={(v) => {
                if (typeof v !== 'string') return
                setActiveCode(v)
                setSearchQuery('') // เปลี่ยนภาษา → ล้างคำค้นเดิม
              }}
              items={SELECT_ITEMS}
            >
              <SelectTrigger className="w-full h-11 rounded-xl">
                <SelectValue placeholder="เลือกภาษา" />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                {LANGUAGES.map((l) => (
                  <SelectItem key={l.code} value={l.code}>
                    <Flag cc={l.cc} /> {l.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex-1">
            <VoiceInput
              value={searchQuery}
              onChange={setSearchQuery}
              onClear={() => setSearchQuery('')}
              lang={activeLang?.tts ?? 'en-US'}
              leadingIcon={<Search className="h-4 w-4" />}
              placeholder="ค้นหาประโยคหรือคำศัพท์..."
              className="w-full h-11 rounded-xl border-border/60"
            />
          </div>
        </div>

        {/* ================= เนื้อหา: toggle ประโยค/คำศัพท์ + กรอง/เรียง + รายการ ================= */}
        <div className="w-full">
          <div className="w-full">
            {/* toggle group: สลับคลังประโยค/คำศัพท์ — Card เป็น track เลย (ชั้นเดียว สะอาดตา) */}
            <Card className="rounded-lg p-1">
            <div className="grid w-full grid-cols-2 gap-1">
              {([
                { id: 'sentences', label: 'ประโยค (Sentences)' },
                { id: 'vocab', label: 'คำศัพท์ (Vocabulary)' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setActiveList(opt.id)}
                  aria-pressed={activeList === opt.id}
                  className={cn(
                    "h-11 rounded-lg font-semibold text-sm transition-all flex items-center justify-center",
                    activeList === opt.id
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            </Card>

            {/* toolbar: เรียงลำดับ + ตัวกรอง (โปรด/แท็ก) — ใช้ร่วมทั้งสองคลัง */}
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <Select value={sortMode} onValueChange={(v) => { if (typeof v === 'string') setSortMode(v as 'newest' | 'oldest' | 'az') }}>
                <SelectTrigger className="h-9 w-35 rounded-lg text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">ใหม่ล่าสุด</SelectItem>
                  <SelectItem value="oldest">เก่าสุด</SelectItem>
                  <SelectItem value="az">A-Z</SelectItem>
                </SelectContent>
              </Select>
              <button
                type="button"
                onClick={() => setOnlyFavorite((v) => !v)}
                aria-pressed={onlyFavorite}
                className={cn(
                  "h-9 inline-flex items-center gap-1.5 px-3 rounded-lg border text-xs font-medium transition-colors",
                  onlyFavorite ? "bg-primary/10 border-primary/40 text-primary" : "bg-background border-border/60 text-muted-foreground hover:text-foreground",
                )}
              >
                <Star className={cn("h-3.5 w-3.5", onlyFavorite && "fill-amber-400 text-amber-400")} /> โปรด
              </button>
              {activeTag && (
                <button
                  type="button"
                  onClick={() => setActiveTag(null)}
                  className="h-9 inline-flex items-center gap-1 px-3 rounded-lg bg-muted text-xs font-medium text-foreground"
                >
                  #{activeTag}
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {/* คลังประโยค */}
            {activeList === 'sentences' && (
            <div className="flex flex-col gap-4 mt-4">
              {/* chip กรองตามสถานการณ์ — แสดงเฉพาะเมื่อมีประโยคอยู่ */}
              {current.sentences.length > 0 && (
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
              {current.sentences.length === 0 ? (
                <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-foreground/15">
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
                <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-foreground/15">
                  <p className="text-sm text-muted-foreground">
                    ไม่พบประโยคที่ตรงกับ “{searchQuery}”
                  </p>
                </div>
              ) : (
                filteredSentences.map((item) => (
                  <SentenceCard
                    key={item.id}
                    item={item}
                    scenarioLabel={SCENARIO_BY_ID[item.category]?.label}
                    tts={activeLang?.tts ?? 'en-US'}
                    onSpeak={handleSpeak}
                    onEdit={openEditSentence}
                    onDelete={requestDeleteSentence}
                    onPickCategory={setActiveCategory}
                    onToggleFavorite={toggleSentenceFav}
                    onTagClick={(t) => setActiveTag(t)}
                  />
                ))
              )}
            </div>
            )}

            {/* คลังคำศัพท์ */}
            {activeList === 'vocab' && (
            <div className="flex flex-col gap-4 mt-4">
              {current.vocab.length === 0 ? (
                <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-foreground/15">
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
                <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-foreground/15">
                  <p className="text-sm text-muted-foreground">
                    ไม่พบคำศัพท์ที่ตรงกับ “{searchQuery}”
                  </p>
                </div>
              ) : (
                filteredVocab.map((item) => (
                  <VocabCard
                    key={item.id}
                    item={item}
                    tts={activeLang?.tts ?? 'en-US'}
                    onSpeak={handleSpeak}
                    onEdit={openEditVocab}
                    onDelete={requestDeleteVocab}
                    onToggleFavorite={toggleVocabFav}
                    onTagClick={(t) => setActiveTag(t)}
                  />
                ))
              )}
            </div>
            )}
          </div>
        </div>

        {/* ================= Quick Note / Scratchpad (กล่องจดด่วน — ไว้ล่างสุด) ================= */}
        <div className="bg-muted/40 p-4 rounded-2xl border border-border/60 backdrop-blur-sm">
          <div className="flex items-center justify-between mb-2 px-0.5">
            <p className="text-xs font-bold text-muted-foreground/90 uppercase tracking-wider">Quick Note / Scratchpad</p>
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
          <Textarea
            placeholder="ก๊อปปี้ข้อความ หรือโน้ตแปะไว้ตรงนี้ด่วนๆ ก่อนได้เลย..."
            className="resize-none min-h-20 bg-background border-border/40 focus-visible:ring-1 text-sm rounded-xl p-3"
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
            <Plus className="w-4 h-4" /> ส่งไปเพิ่มเป็นประโยค
          </Button>
        </div>

      </div>

      {/* Floating Action Button (+) — แสดงทุกขนาดจอ */}
      <Button
        aria-label="เพิ่มข้อมูลใหม่"
        size="icon"
        onClick={openAddSentence}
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
