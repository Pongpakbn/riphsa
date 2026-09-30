"use client"

// หน้าอ่านบทความรายวัน — ย้ายมาจาก ArticleDialog (เดิมเปิดเป็น dialog บนหน้าหลัก)
// แยกเป็นหน้าเพื่อ: พื้นที่อ่านเต็มจอ + ความหมายคำเปิดเป็น dialog กลางจอได้โดยไม่มี dialog ซ้อน
// แตะคำ → ดูความหมาย (keyVocab ของเรื่อง = ฟรีจาก DB, คำอื่น = defineWord + cache) → บันทึกเป็นคำศัพท์ (tag "reading")
// offline: โหลดสำเร็จเก็บลง localStorage (lib/article-cache.ts) — พัง/ออฟไลน์ก็ hydrate ฉบับเดิมได้
// ตัวหน้าเพจเอง SW เก็บ shell ไว้ให้ (public/sw.js) — SW = โครงหน้า, localStorage = เนื้อบทความ

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { Volume2, Plus, Check, Loader2, AlertCircle, Newspaper, ArrowLeft } from "lucide-react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Card, CardContent } from "@/components/ui/card"
import { Button, buttonVariants } from "@/components/ui/button"
import ThemeToggle from "@/components/shared/ThemeToggle"
import LanguageToggle from "@/components/shared/LanguageToggle"
import { useI18n } from "@/components/shared/I18nProvider"
import { formatDate } from "@/lib/i18n/format"
import { ensureTodayArticle, defineWord } from "@/lib/article-actions"
import { upsertVocab, vocabWordExists } from "@/lib/db/actions"
import { ARTICLE_TYPE_LABEL_KEY, type WordDefinition } from "@/lib/article"
import { uid, nowISO } from "@/lib/data"
import { cn, searchNorm } from "@/lib/utils"
import { useSpeak } from "@/lib/use-speech"
import { useSpeechRate } from "@/lib/use-speech-rate"
import { useLocalStorage } from "@/lib/use-local-storage"
import { checkAiBudget, recordAiCall } from "@/lib/ai-budget"
import { readCachedArticle, writeCachedArticle } from "@/lib/article-cache"
import { toast } from "@/lib/toast"
import type { Article, ArticleKeyVocab } from "@/lib/types"

type Status = "loading" | "done" | "error"

// cache ผล defineWord (เหมือน lookup/rephrase cache) — แตะคำเดิมซ้ำ ไม่เรียก Gemini อีก
const DEFINE_CACHE_KEY = "riphsa:define-cache"
const DEFINE_CACHE_CAP = 100
function readDefineCache(): Record<string, WordDefinition> {
  try {
    return JSON.parse(localStorage.getItem(DEFINE_CACHE_KEY) ?? "{}")
  } catch {
    return {}
  }
}
function isUsableDef(v: unknown): v is WordDefinition {
  return !!v && typeof v === "object" && typeof (v as WordDefinition).thai === "string" && !!(v as WordDefinition).thai
}
function writeDefineCache(key: string, def: WordDefinition) {
  try {
    const c = readDefineCache()
    c[key] = def
    const keys = Object.keys(c)
    if (keys.length > DEFINE_CACHE_CAP) delete c[keys[0]] // LRU แบบเรียบง่าย
    localStorage.setItem(DEFINE_CACHE_KEY, JSON.stringify(c))
  } catch {
    /* ล้มเงียบ — cache ไม่ใช่ critical */
  }
}

// คำที่เคยบันทึกจากบทความ (key = searchNorm) — ให้ปุ่มเป็น "บันทึกแล้ว" ข้าม session
// (หน้านี้ไม่มีคลังในมือจะเช็คซ้ำแบบ saveVocabGuarded ของหน้าหลัก — marker ครอบเฉพาะคำที่เคยบันทึกจากบทความเท่านั้น)
const SAVED_WORDS_KEY = "riphsa:saved-words"

// แยกย่อหน้าเป็นคำ/ช่วงเฉยๆ — อักษรละตินจับทั้ง don't และ well-known (อักขระคำ + ' และ - ภายในคำ)
const WORD_RE = /[\p{L}'][\p{L}'-]*/gu
// อักษรคานะ+ฮั่น (ja/zh) — ภาษาพวกนี้ไม่เว้นวรรค ปล่อยให้ WORD_RE เดี่ยวจะกลืนทั้งย่อหน้าเป็น "คำ" เดียว
const CJK_RE = /[぀-ヿ㐀-䶿一-鿿豈-﫿]/gu
type Token = { word: string } | { text: string }

// Segmenter ตัดคำ ja/zh ตามพรมแดนคำจริง — สร้าง lazy ครั้งเดียวต่อหน้า (เบราว์เซอร์เก่าอาจไม่มี)
let segmenter: Intl.Segmenter | null | undefined
function getSegmenter(): Intl.Segmenter | null {
  if (segmenter === undefined) {
    try {
      segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "word" }) : null
    } catch {
      segmenter = null
    }
  }
  return segmenter
}

function tokenizeLatin(text: string): Token[] {
  const tokens: Token[] = []
  let last = 0
  for (const m of text.matchAll(WORD_RE)) {
    const i = m.index ?? 0
    if (i > last) tokens.push({ text: text.slice(last, i) })
    tokens.push({ word: m[0] })
    last = i + m[0].length
  }
  if (last < text.length) tokens.push({ text: text.slice(last) })
  return tokens
}

// cjk=true: Segmenter ตัดตามพรมแดนคำจริง (จำแนกคำ/ช่องว่าง/เครื่องหมายให้เลย)
// ไม่มี Segmenter → CJK ทีละตัวอักษร ส่วนอักษรอื่นวิ่ง regex ปกติ (แตะทีละตัวยังใช้ได้กว่าทั้งย่อหน้าเป็นปุ่มเดียว)
function tokenize(paragraph: string, cjk: boolean): Token[] {
  if (!cjk) return tokenizeLatin(paragraph)
  const seg = getSegmenter()
  if (seg) {
    const tokens: Token[] = []
    for (const s of seg.segment(paragraph)) tokens.push(s.isWordLike ? { word: s.segment } : { text: s.segment })
    return tokens
  }
  const tokens: Token[] = []
  let last = 0
  for (const m of paragraph.matchAll(CJK_RE)) {
    const i = m.index ?? 0
    if (i > last) tokens.push(...tokenizeLatin(paragraph.slice(last, i)))
    tokens.push({ word: m[0] })
    last = i + m[0].length
  }
  if (last < paragraph.length) tokens.push(...tokenizeLatin(paragraph.slice(last)))
  return tokens
}

// ประโยคที่คำนี้อยู่ (ส่งเป็นบริบทให้ defineWord — สั้นกว่าทั้งย่อหน้า แม่นกว่า)
// ภาษา CJK ไม่เว้นวรรคหลังวรรคตอน → ตัดหลัง 。！？ เลย ส่วน .!? ยังขอช่องว่างตามหลัง (กันตัด "3.5")
function sentenceAround(paragraph: string, word: string): string {
  const parts = paragraph.split(/(?<=[.!?])\s+|(?<=[。！？])/u)
  const w = searchNorm(word)
  return parts.find((s) => searchNorm(s).includes(w)) ?? parts[0] ?? paragraph
}

// วันที่จาก "2026-09-02" ตีความเป็นเที่ยงคืน BKK กันเพี้ยนข้ามวัน — ฟอร์แมตตามภาษา UI (th=พ.ศ. / en=ค.ศ.)

// คำที่แตะ — entry มาจาก keyVocab (ทันที) หรือ def มาจาก defineWord/cache
type ActiveWord = {
  word: string
  entry?: ArticleKeyVocab
  def?: WordDefinition
  loading?: boolean
  error?: string
}

// lang = ภาษาของบทความ (ผ่าน whitelist มาแล้วจาก page.tsx) — คุม TTS/cache/บันทึกคลัง/การตัดคำ
export default function ArticleReader({ lang }: { lang: string }) {
  const { locale, t } = useI18n()
  const [status, setStatus] = useState<Status>("loading")
  const [article, setArticle] = useState<Article | null>(null)
  const [fromCache, setFromCache] = useState(false) // กำลังโชว์ฉบับที่เก็บไว้ (โหลดจริงไม่สำเร็จ) → ติดป้ายบอก
  const [errorMsg, setErrorMsg] = useState("")
  const [active, setActive] = useState<ActiveWord | null>(null)
  const [savedWords, setSavedWords] = useLocalStorage<string[]>(SAVED_WORDS_KEY, [])
  const mounted = useRef(true)

  // TTS — ใช้ hook กลาง (เสียงตามภาษาบทความ), คำ/ย่อหน้าบันทึก chips "ล่าสุด" ให้หน้าหลัก
  // ความเร็วตามที่ผู้ใช้ตั้งในเมนู ⚙ ของหน้าหลัก (localStorage ใช้ร่วมกันทั้งแอป)
  const [speechRate] = useSpeechRate()
  const speak = useSpeak(lang, speechRate)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // runId: ออกจากหน้าเร็วก่อน response ถึง → ตอบมาทีหลังก็ทิ้ง
  const runId = useRef(0)

  // ดึงบทความของวัน — ส่วนใหญ่เป็น DB read ฟรี จึงไม่ pre-check budget ฝั่ง client
  // (server เช็คเองตอนเจนจริง — กันผู้ใช้อ่านของเดิมโดยไม่จำเป็น)
  const fetchArticle = () => {
    const id = ++runId.current
    ensureTodayArticle(lang).then((out) => {
      if (!mounted.current || id !== runId.current) return
      if ("error" in out) {
        // ออฟไลน์/DB ล่ม → มีฉบับที่เคยเก็บไว้ก็โชว์ก่อน (ติดป้ายว่าเป็นสำเนา) — อ่านต่อได้เสมอ
        const cached = readCachedArticle(lang)
        if (cached) {
          setArticle(cached.article)
          setFromCache(true)
          setStatus("done")
          return
        }
        setErrorMsg(out.error)
        setStatus("error")
        return
      }
      setArticle(out.article)
      setFromCache(false)
      setStatus("done")
      // นับ usage เฉพาะครั้งที่เพิ่งเจนจริง — อ่านของเดิมจาก DB ฟรี
      if (out.generated) recordAiCall()
      writeCachedArticle(out.article, lang) // เก็บไว้ใช้ตอนออฟไลน์รอบหน้า
    })
  }

  useEffect(() => {
    fetchArticle()
  }, [])

  const retryFetch = () => {
    setStatus("loading")
    setErrorMsg("")
    fetchArticle()
    // หมายเหตุ: ถ้าครั้งก่อนเจนสำเร็จแต่ response หายกลางทาง รอบนี้จะเจอใน DB = ทันที ไม่เผา quota ซ้ำ
  }

  // ---- แตะคำ ----

  const vocabMap = useMemo(() => {
    const m = new Map<string, ArticleKeyVocab>()
    for (const v of article?.keyVocab ?? []) m.set(searchNorm(v.word), v)
    return m
  }, [article])

  // ja/zh ตัดคำด้วย Segmenter — ภาษาอื่น regex เดิม (ko เว้นวรรคอยู่แล้ว ไม่ต้อง Segmenter)
  const cjk = lang === "ja" || lang === "zh"
  const tokenized = useMemo(() => (article ? article.paragraphs.map((p) => tokenize(p, cjk)) : []), [article, cjk])

  // dialogue รุ่นใหม่มาเป็น turns — ดูจากการมี turns ไม่ใช่ article.type (บทสนทนา row เก่าไม่มี turns → render ย่อหน้าเหมือนเดิม)
  const isDialogue = !!(article?.turns?.length)
  const turnTokenized = useMemo(
    () => (isDialogue && article?.turns ? article.turns.map((tr) => tokenize(tr.text, cjk)) : []),
    [article, isDialogue, cjk],
  )

  // สีชื่อผู้พูดตามลำดับที่เจอครั้งแรก — คนแรกใช้สี accent ของภาษา (dark-safe) คนถัดไปโทนเทา
  const speakers = useMemo(() => Array.from(new Set(article?.turns?.map((tr) => tr.speaker) ?? [])), [article])
  const speakerClass = (name: string) => {
    const idx = speakers.indexOf(name)
    return idx === 0 ? "text-(--lang-accent-ink)" : idx === 1 ? "text-muted-foreground" : "text-foreground/70"
  }

  const savedSet = useMemo(() => new Set(savedWords), [savedWords])
  const markSaved = (k: string) =>
    setSavedWords((prev) => (Array.isArray(prev) ? prev : []).includes(k) ? prev : [...(Array.isArray(prev) ? prev : []), k])

  // หา entry ที่ตรงคำเดี่ยว หรือวลีที่มีคำนี้เป็นคำใดคำหนึ่ง ("take"/"off" → "take off" ถ้าวลีอยู่ในย่อหน้าจริง)
  const lookupEntry = (word: string, paragraph: string): ArticleKeyVocab | undefined => {
    const direct = vocabMap.get(searchNorm(word))
    if (direct) return direct
    const p = searchNorm(paragraph)
    const nw = searchNorm(word)
    for (const v of article?.keyVocab ?? []) {
      if (!v.word.includes(" ")) continue
      const nv = searchNorm(v.word)
      if (nv.split(/\s+/).includes(nw) && p.includes(nv)) return v
    }
    return undefined
  }

  const tapWord = (word: string, paragraph: string) => {
    // 1. keyVocab ของเรื่อง → ทันที 0 API calls (มาพร้อมบทความตั้งแต่ตอนเจน)
    const entry = lookupEntry(word, paragraph)
    if (entry) {
      setActive({ word: entry.word, entry })
      return
    }
    // 2. cache คำที่เคยแตะ (รวมของบทความก่อน ๆ) — คีย์รวม lang กันคำหน้าตากันข้ามภาษา (เช่น "die" ใน en/de)
    const ckey = `${lang}:${searchNorm(word)}`
    const cached = readDefineCache()[ckey]
    if (isUsableDef(cached)) {
      setActive({ word: cached.word, def: cached })
      return
    }
    // 3. budget ก่อนแตะ Gemini (นับ usage ตอนสำเร็จ เหมือน OnlineLookup)
    const budget = checkAiBudget(t)
    if (!budget.ok) {
      setActive({ word, error: budget.message })
      return
    }
    setActive({ word, loading: true })
    defineWord(word, sentenceAround(paragraph, word), lang).then((out) => {
      if ("error" in out) {
        setActive((a) => (a && a.word === word && !a.entry ? { ...a, loading: false, error: out.error } : a))
        return
      }
      writeDefineCache(ckey, out)
      recordAiCall()
      setActive((a) => (a && a.word === word && !a.entry ? { ...a, loading: false, def: out } : a))
    })
  }

  // บันทึกเข้าคลังตรง ๆ ผ่าน action เดิม (validate + auth ฝั่ง server) — ไม่มี optimistic ของหน้าหลัก
  // เพราะหน้านี้ไม่ได้ถือคลัง ผลลัพธ์แจ้งด้วย toast แทน
  // (เดิมหลุดทั้ง reading และ exampleThai — คำจากบทความ ja/zh/ko เลยเข้าคลังโดยไม่มีคำอ่าน)
  const saveWord = async (e: { word: string; reading?: string; pos: string; thai: string; example: string; exampleThai?: string }) => {
    try {
      // guard ซ้ำก่อนบันทึก — คำอาจอยู่ในคลังแล้วจากทางอื่น (ฟอร์ม/หาคำแปล) ที่ marker ในเครื่องนี้ไม่รู้จัก
      // เช็คไม่ได้ (offline) → ไปบันทึกเลย ให้ upsert เป็นตัวตัดสินตามเดิม
      const dup = await vocabWordExists(lang, e.word).catch(() => false)
      if (dup) {
        markSaved(searchNorm(e.word)) // อยู่ในคลังแล้ว → ปุ่มเป็น "บันทึกแล้ว" ถูกต้อง
        toast(t("toasts.dupVocab", { word: e.word }))
        return
      }
      await upsertVocab(lang, {
        id: uid(),
        word: e.word,
        reading: e.reading || undefined,
        pos: e.pos,
        thai: e.thai,
        example: e.example,
        exampleThai: e.exampleThai || undefined,
        tags: ["reading"],
        createdAt: nowISO(),
      })
      markSaved(searchNorm(e.word))
      toast(t("article.savedToast", { word: e.word }))
    } catch {
      toast(t("article.saveFailed"), { tone: "error" })
    }
  }

  // ข้อมูลที่ dialog ความหมายใช้แสดง (รวมรูป keyVocab กับ defineWord ให้เป็นรูปเดียว)
  const activeInfo = active
    ? active.entry
      ? { word: active.entry.word, reading: active.entry.reading, pos: active.entry.pos, thai: active.entry.thai, example: active.entry.example, exampleThai: active.entry.exampleThai }
      : active.def
        ? { word: active.def.word, reading: active.def.reading, pos: active.def.pos, thai: active.def.thai, example: active.def.example, exampleThai: active.def.exampleThai }
        : null
    : null

  const ttsBtn = (text: string, label = t("common.listen")) => (
    <Button type="button" variant="ghost" size="sm" className="h-7 w-7 p-0 shrink-0" onClick={() => speak(text)} aria-label={label}>
      <Volume2 className="h-3.5 w-3.5" />
    </Button>
  )

  // คำในเนื้อหาเป็นปุ่มแตะได้ (ใช้ร่วมทั้งย่อหน้าและบทพูด) — คำ keyVocab มีจุดใต้คำเป็นเบาะแส
  const renderTokens = (tokens: Token[], contextText: string) =>
    tokens.map((tk, ti) =>
      "word" in tk ? (
        <button
          key={ti}
          type="button"
          onClick={() => tapWord(tk.word, contextText)}
          className={
            vocabMap.has(searchNorm(tk.word))
              ? "underline decoration-dotted decoration-border underline-offset-4 hover:bg-muted/70 hover:decoration-(--lang-accent) transition-colors"
              : "hover:bg-muted/70 hover:underline decoration-(--lang-accent) underline-offset-2 transition-colors"
          }
        >
          {tk.word}
        </button>
      ) : (
        <span key={ti}>{tk.text}</span>
      ),
    )

  const saveBtn = (e: { word: string; reading?: string; pos: string; thai: string; example: string; exampleThai?: string }) => {
    const k = searchNorm(e.word)
    const done = savedSet.has(k)
    return (
      <Button
        type="button"
        variant={done ? "secondary" : "outline"}
        size="sm"
        className="rounded-md gap-1 h-7 text-xs"
        onClick={() => saveWord(e)}
        disabled={done}
      >
        {done ? <><Check className="h-3 w-3" /> {t("common.saved")}</> : <><Plus className="h-3 w-3" /> {t("common.saveAsVocab")}</>}
      </Button>
    )
  }

  // ป้ายประเภทจาก dictionary — id แปลก (ไม่อยู่ใน map) fallback เป็น id ดิบตามเดิม
  const typeKey = article ? ARTICLE_TYPE_LABEL_KEY[article.type] : undefined
  const typeLabel = typeKey ? t(typeKey) : (article?.type ?? "")

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      {/* พื้นหลังกริดกราฟจางๆ (grid pattern โทนหมึก) — เดียวกับหน้าหลัก */}
      <div aria-hidden className="grid-paper pointer-events-none fixed inset-0 z-0" />

      {/* header ดำ sticky สไตล์เดียวกับหน้าหลัก — กลับ + ชื่อหน้า + ธีม */}
      <header className="sticky top-0 z-40 bg-zinc-900 text-zinc-100 border-b border-black/40">
        <div className="w-full px-4 md:px-8 lg:px-12 flex items-center gap-2 sm:gap-3 h-14">
          {/* ปุ่มกลับ = ghost บน header มืด (override โทนขาวจางแบบ ThemeToggle ที่ใช้ Button อยู่แล้ว) */}
          <Link
            href="/"
            title={t("article.backHomeAria")}
            aria-label={t("article.backHomeAria")}
            className={cn(
              buttonVariants({ variant: "ghost" }),
              "h-9 rounded-md px-2.5 sm:px-3 text-zinc-300 hover:bg-white/10 hover:text-white",
            )}
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline text-xs font-medium">{t("article.backHomeLabel")}</span>
          </Link>
          <h1 className="font-display text-lg font-bold tracking-tight text-white">{t("header.article")}</h1>
          {article && <span className="text-xs text-zinc-400">{formatDate(locale, `${article.date}T00:00:00+07:00`)}</span>}
          <div className="flex-1" />
          <ThemeToggle />
          <LanguageToggle />
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-2xl px-4 md:px-6 py-6 flex flex-col gap-4">
        {status === "loading" && (
          // skeleton ลอยแบบ done-state (animate-pulse แบบเดียวกับ app/loading.tsx) —
          // เจนครั้งแรกของวันใช้ 10-20 วิ spinner เปล่าๆ ทำให้เหมือนหน้าค้าง
          <div className="flex flex-col gap-4 py-2" aria-busy="true">
            <div className="flex flex-col gap-1.5">
              <div className="h-8 w-2/3 rounded bg-muted animate-pulse" />
              <div className="flex items-center gap-2">
                <div className="h-5 w-16 rounded-md bg-muted animate-pulse" />
                <div className="h-4 w-20 rounded bg-muted animate-pulse" />
              </div>
            </div>
            <div className="flex flex-col gap-5 pt-2">
              {["w-full", "w-11/12", "w-full", "w-10/12", "w-full", "w-4/5"].map((w, i) => (
                <div key={i} className={`h-4 rounded bg-muted animate-pulse ${w}`} />
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="h-24 rounded-xl border border-foreground/25 dark:border-white/15 bg-muted animate-pulse" />
              <div className="h-24 rounded-xl border border-foreground/25 dark:border-white/15 bg-muted animate-pulse" />
            </div>
            <p className="mt-4 text-sm text-muted-foreground flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" /> {t("article.generating")}
            </p>
            <p className="text-[11px] text-muted-foreground">{t("article.generatingHint")}</p>
          </div>
        )}

        {status === "error" && (
          <div className="flex flex-col items-center gap-2 py-20">
            <p role="alert" className="text-sm text-red-600 dark:text-red-400 flex items-center gap-1.5 justify-center py-1 text-center">
              <AlertCircle className="h-4 w-4 shrink-0" /> {errorMsg}
            </p>
            <Button type="button" variant="outline" className="rounded-xl gap-1.5" onClick={retryFetch}>
              <Newspaper className="h-4 w-4 text-(--lang-accent)" /> {t("common.retry")}
            </Button>
          </div>
        )}

        {status === "done" && article && (
          <>
            {/* หัวเรื่อง + ข้อมูลเรื่อง + อ่านทั้งเรื่อง */}
            <div className="flex flex-col gap-1.5">
              <h2 className="font-display text-2xl md:text-3xl font-bold text-foreground leading-snug">{article.title}</h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {typeLabel && (
                  <span className="inline-block font-semibold px-2 py-0.5 rounded-md bg-muted text-muted-foreground">{typeLabel}</span>
                )}
                <span className="tabular-nums">{t("article.wordCount", { n: article.wordCount })}</span>
                {fromCache && (
                  <span className="rounded-full bg-muted px-2 py-0.5">{t("article.offlineCopy")}</span>
                )}
                <span className="flex-1" />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-md gap-1.5 h-7 text-xs"
                  onClick={() =>
                    speak([article.title, ...(isDialogue && article.turns ? article.turns.map((tr) => tr.text) : article.paragraphs)].join(" "))
                  }
                >
                  <Volume2 className="h-3.5 w-3.5" /> {t("article.readAll")}
                </Button>
              </div>
            </div>

            {/* เนื้อเรื่อง — แตะคำโดดๆ ได้ (คำ keyVocab มีจุดใต้คำเป็นเบาะแส) */}
            {isDialogue && article.turns ? (
              // บทสนทนา — เรียงเป็น transcript: ชื่อผู้พูดบรรทัดเล็กเหนือบทพูด คนละสี ไม่ใช่ bubble
              // (เต็มความกว้างตามสไตล์ editorial ของแอป และไม่บีบความยาวบรรทัดจนอ่านยาก)
              <div className="flex flex-col gap-3.5">
                {article.turns.map((turn, ti) => (
                  <div key={ti} className="flex items-start gap-1.5">
                    <div className="flex-1 min-w-0">
                      <span className={`block text-xs font-semibold uppercase tracking-wide ${speakerClass(turn.speaker)}`}>
                        {turn.speaker}
                      </span>
                      <p className="text-base md:text-lg leading-relaxed text-foreground">
                        {renderTokens(turnTokenized[ti] ?? [], turn.text)}
                      </p>
                    </div>
                    {/* TTS ต่อบทพูด — ฟังทีละรอบ อ่านเฉพาะคำพูด ไม่รวมชื่อผู้พูด */}
                    {ttsBtn(turn.text, t("article.listenTurn", { n: ti + 1 }))}
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                {tokenized.map((tokens, pi) => {
                  const paragraph = article.paragraphs[pi] ?? ""
                  return (
                    <div key={pi} className="flex items-start gap-1.5">
                      <p className="flex-1 min-w-0 text-base md:text-lg leading-relaxed text-foreground">
                        {renderTokens(tokens, paragraph)}
                      </p>
                      {/* TTS ต่อย่อหน้า — กดฟังซ้ำทีละท่อนสะดวก */}
                      {ttsBtn(paragraph, t("article.listenParagraph", { n: pi + 1 }))}
                    </div>
                  )
                })}
              </div>
            )}

            {/* คำศัพท์น่ารู้ของเรื่อง — มาพร้อมบทความ ดู/ฟัง/บันทึกได้เลยโดยไม่ใช้ quota */}
            {article.keyVocab.length > 0 && (
              <section className="flex flex-col gap-2 pt-2 border-t border-foreground/25 dark:border-white/15">
                <h3 className="text-xs font-semibold text-muted-foreground pt-2">{t("article.keyVocabTitle", { n: article.keyVocab.length })}</h3>
                {article.keyVocab.map((v, i) => (
                  // ใช้ Card ชุดเดียวกับ VocabCard ของคลัง (bg-card + hover ไล่ขอบ + [--card-spacing:3] กันการ์ดอ้วนล่าง)
                  // ให้การ์ดคำศัพท์ทุกหน้าเป็นชุดเดียวกัน — ต่างกันแค่ action: TTS + บันทึกเข้าคลัง
                  <Card key={i} className="rounded-xl bg-card transition-colors hover:border-foreground/40 dark:hover:border-white/25 [--card-spacing:--spacing(3)]">
                    <CardContent className="p-3 flex flex-col gap-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
                            <h4 className="font-display text-xl md:text-2xl font-semibold tracking-tight text-foreground wrap-anywhere min-w-0 leading-snug">{v.word}</h4>
                            {v.pos && <span className="text-xs italic text-muted-foreground bg-muted px-2 py-0.5 rounded-md font-mono shrink-0">{v.pos}</span>}
                          </div>
                          {v.reading && <span className="font-display text-xs text-muted-foreground italic wrap-anywhere">{v.reading}</span>}
                        </div>
                        {ttsBtn(v.word)}
                      </div>
                      {/* คำแปล + ตัวอย่าง — ข้อความลอยแบบเดียวกับ VocabCard (text-translation แยก semantic จาก primary) */}
                      <div className="mt-auto">
                        <p className="text-sm md:text-base text-translation wrap-anywhere">{v.thai}</p>
                        {v.example && (
                          <p className="mt-1 text-xs md:text-sm text-muted-foreground italic wrap-anywhere">
                            {v.example}
                            {v.exampleThai && <span className="block not-italic text-translation">{v.exampleThai}</span>}
                          </p>
                        )}
                      </div>
                      <div className="flex justify-end">
                        {saveBtn(v)}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </section>
            )}
          </>
        )}
      </main>

      {/* ความหมายของคำที่แตะ — dialog เล็กกลางจอ (คลิกนอก/Esc/X ปิดได้) */}
      <Dialog open={!!active} onOpenChange={(o) => { if (!o) setActive(null) }}>
        <DialogContent className="sm:max-w-sm rounded-2xl max-w-[92vw]">
          <div className="flex flex-col gap-3">
            {active && (
              <>
                <div className="flex items-center gap-1.5 flex-wrap pr-8">
                  <DialogTitle className="font-display text-lg font-bold text-foreground wrap-anywhere min-w-0 leading-snug">{active.word}</DialogTitle>
                  {activeInfo?.pos && (
                    <span className="text-[11px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded-md">{activeInfo.pos}</span>
                  )}
                </div>
                {activeInfo?.reading && (
                  <p className="text-xs text-muted-foreground -mt-1.5 wrap-anywhere">{activeInfo.reading}</p>
                )}

                {active.loading ? (
                  <p className="text-sm text-muted-foreground flex items-center gap-2 py-4">
                    <Loader2 className="h-4 w-4 animate-spin" /> {t("article.defining")}
                  </p>
                ) : active.error ? (
                  <div className="flex flex-col items-center gap-2">
                    <p role="alert" className="text-sm text-red-600 dark:text-red-400 flex items-center gap-1.5 text-center">
                      <AlertCircle className="h-4 w-4 shrink-0" /> {active.error}
                    </p>
                    <Button type="button" variant="outline" size="sm" className="rounded-xl" onClick={() => setActive(null)}>
                      {t("common.close")}
                    </Button>
                  </div>
                ) : activeInfo ? (
                  <>
                    <p className="text-base text-translation wrap-anywhere">{activeInfo.thai}</p>
                    {activeInfo.example && (
                      <Card className="rounded-xl p-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm text-foreground wrap-anywhere">{activeInfo.example}</p>
                            {activeInfo.exampleThai && <p className="text-xs text-muted-foreground mt-0.5 wrap-anywhere">{activeInfo.exampleThai}</p>}
                          </div>
                          {ttsBtn(activeInfo.example, t("article.listenExample"))}
                        </div>
                      </Card>
                    )}
                    <div className="flex justify-end">
                      {saveBtn(activeInfo)}
                    </div>
                  </>
                ) : null}
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
