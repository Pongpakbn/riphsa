"use client"

// หน้าอ่านบทความรายวัน — ย้ายมาจาก ArticleDialog (เดิมเปิดเป็น dialog บนหน้าหลัก)
// แยกเป็นหน้าเพื่อ: พื้นที่อ่านเต็มจอ + ความหมายคำเปิดเป็น dialog กลางจอได้โดยไม่มี dialog ซ้อน
// แตะคำ → ดูความหมาย (keyVocab ของเรื่อง = ฟรีจาก DB, คำอื่น = defineWord + cache) → บันทึกเป็นคำศัพท์ (tag "reading")
// offline: โหลดสำเร็จเก็บลง localStorage (lib/article-cache.ts) — พัง/ออฟไลน์ก็ hydrate ฉบับเดิมได้
// ตัวหน้าเพจเอง SW เก็บ shell ไว้ให้ (public/sw.js) — SW = โครงหน้า, localStorage = เนื้อบทความ

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { AlertCircleIcon, CheckIcon, DownloadIcon, NewspaperIcon, PlusIcon, SparklesIcon, Volume2Icon } from "@pongpakbn/icons"
import { Spinner, Button, buttonVariants } from "@pongpakbn/ui"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Card, CardContent } from "@/components/ui/card"
import { useNavConfig } from "@/components/layout/AppShell"
import { useI18n } from "@/components/shared/I18nProvider"
import { formatDate } from "@/lib/i18n/format"
import { defineWord } from "@/lib/article-actions"
import { upsertVocab, vocabWordExists } from "@/lib/db/actions"
import { ARTICLE_TYPE_LABEL_KEY, todayBangkok, type WordDefinition } from "@/lib/article"
import { uid, nowISO } from "@/lib/data"
import { cn, searchNorm } from "@/lib/utils"
import { useSpeak } from "@/lib/use-speech"
import { useSpeechRate } from "@/lib/use-speech-rate"
import { useLocalStorage } from "@/lib/use-local-storage"
import { checkAiBudget, recordAiCall } from "@/lib/ai-budget"
import { useTodayArticle } from "@/lib/use-today-article"
import { useArticleArchive } from "@/lib/use-article-archive"
import ArticleArchive from "@/components/article/ArticleArchive"
import { articleReadKey } from "@/lib/article-read"
import { toast } from "@/lib/toast"
import type { ArticleKeyVocab } from "@/lib/types"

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
  // บทความของวัน + fallback ออฟไลน์ (lib/use-today-article.ts)
  const { status: todayStatus, article: todayArticle, fromCache: todayFromCache, errorMsg, retry: retryFetch } = useTodayArticle(lang)
  // เลือกเรื่องย้อนหลัง → แสดงแทนของวันนี้ (ของวันนี้ยังอยู่ กดกลับได้ทันที)
  const archive = useArticleArchive(lang, todayStatus !== "loading")
  const article = archive.past ?? todayArticle
  const status = archive.past ? "done" : todayStatus
  const fromCache = !archive.past && todayFromCache
  const [active, setActive] = useState<ActiveWord | null>(null)
  // ติ๊ก "อ่านบทความวันนี้แล้ว" ให้แผง "วันนี้" — เฉพาะตอนได้บทความสดขึ้นจอ (สำเนาออฟไลน์เก่าไม่นับ)
  const [, setReadOn] = useLocalStorage<string>(articleReadKey(lang), "")
  const articleShown = todayStatus === "done" && !!todayArticle && !todayFromCache
  useEffect(() => {
    if (articleShown) setReadOn(todayBangkok())
  }, [articleShown, setReadOn])
  // เมนูซ้ายอยู่ที่ layout ร่วม (app/(main)/layout.tsx) — หน้านี้บอกแค่ภาษา (ลิงก์ทบทวน/คุย AI ไปภาษาเดียวกัน)
  useNavConfig({ activeCode: lang })
  const [savedWords, setSavedWords] = useLocalStorage<string[]>(SAVED_WORDS_KEY, [])

  // TTS — ใช้ hook กลาง (เสียงตามภาษาบทความ), คำ/ย่อหน้าบันทึก chips "ล่าสุด" ให้หน้าหลัก
  // ความเร็วตามที่ผู้ใช้ตั้งในเมนูตั้งค่า ของหน้าหลัก (localStorage ใช้ร่วมกันทั้งแอป)
  const [speechRate] = useSpeechRate()
  const speak = useSpeak(lang, speechRate)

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

  // สีชื่อผู้พูดตามลำดับที่เจอครั้งแรก — คนแรกใช้ text-brand คนถัดไปโทนเทา
  const speakers = useMemo(() => Array.from(new Set(article?.turns?.map((tr) => tr.speaker) ?? [])), [article])
  const speakerClass = (name: string) => {
    const idx = speakers.indexOf(name)
    return idx === 0 ? "text-text-brand" : idx === 1 ? "text-text-secondary" : "text-text-primary/70"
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
      <Volume2Icon size="sm"  />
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
            cn(
              "cursor-pointer rounded-control-sm px-px transition-colors hover:bg-interactive-hover",
              vocabMap.has(searchNorm(tk.word)) &&
                (savedSet.has(searchNorm(tk.word))
                  ? "underline decoration-2 decoration-label-success-solid underline-offset-4"
                  : "underline decoration-dotted decoration-border-default underline-offset-4"),
            )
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
        variant={done ? "secondary" : "secondary"}
        size="sm"
        className="gap-1"
        onClick={() => saveWord(e)}
        disabled={done}
>
        {done ? <><CheckIcon size="sm"  /> {t("common.saved")}</> : <><PlusIcon size="sm"  /> {t("common.saveAsVocab")}</>}
      </Button>
    )
  }

  // ป้ายประเภทจาก dictionary — id แปลก (ไม่อยู่ใน map) fallback เป็น id ดิบตามเดิม
  const typeKey = article ? ARTICLE_TYPE_LABEL_KEY[article.type] : undefined
  const typeLabel = typeKey ? t(typeKey) : (article?.type ?? "")

  return (
    <div className="relative min-h-screen lg:min-h-inset-body bg-background-canvas text-text-primary">
      <div>
      {/* แถบบน sticky — กลับ + ชื่อหน้า + วันที่ + สถานะออฟไลน์ + ธีม */}

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px]">
      <main className="relative z-base mx-auto w-full max-w-prose px-4 md:px-6 py-6 lg:py-9 flex flex-col gap-4">
        {/* วันที่ของบทความ + สถานะเก็บไว้อ่านออฟไลน์ (เดิมอยู่บน header ของหน้า — ตอนนี้แถบบนใช้ร่วมทุกหน้า) */}
        {article && (
          <div className="flex flex-wrap items-center gap-2 text-caption text-text-secondary">
            <span>{formatDate(locale, `${article.date}T00:00:00+07:00`)}</span>
            {status === "done" && !fromCache && !archive.past && (
              <span className="inline-flex items-center gap-1.5 rounded-control-sm bg-label-success-background px-2 py-1 text-label-success-foreground">
                <DownloadIcon size="sm" aria-hidden /> {t("article.savedOffline")}
              </span>
            )}
          </div>
        )}
        <ArticleArchive
          list={archive.list}
          today={todayBangkok()}
          selectedDate={article && status === "done" ? article.date : todayBangkok()}
          loadingId={archive.loadingId}
          failed={archive.failed}
          onSelect={archive.select}
        />
        {status === "loading" && (
          // skeleton ลอยแบบ done-state (animate-pulse แบบเดียวกับ app/loading.tsx) —
          // เจนครั้งแรกของวันใช้ 10-20 วิ spinner เปล่าๆ ทำให้เหมือนหน้าค้าง
          <div className="flex flex-col gap-4 py-2" aria-busy="true">
            <div className="flex flex-col gap-1.5">
              <div className="h-8 w-2/3 rounded-control-sm bg-background-subtle animate-pulse" />
              <div className="flex items-center gap-2">
                <div className="h-5 w-16 rounded-control-md bg-background-subtle animate-pulse" />
                <div className="h-4 w-20 rounded-control-sm bg-background-subtle animate-pulse" />
              </div>
            </div>
            <div className="flex flex-col gap-5 pt-2">
              {["w-full", "w-11/12", "w-full", "w-10/12", "w-full", "w-4/5"].map((w, i) => (
                <div key={i} className={`h-4 rounded-control-sm bg-background-subtle animate-pulse ${w}`} />
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="h-24 rounded-container-md border border-border-subtle bg-background-subtle animate-pulse" />
              <div className="h-24 rounded-container-md border border-border-subtle bg-background-subtle animate-pulse" />
            </div>
            <p className="mt-4 text-body-sm text-text-secondary flex items-center gap-2">
              <Spinner  /> {t("article.generating")}
            </p>
            <p className="text-caption text-text-secondary">{t("article.generatingHint")}</p>
          </div>
        )}

        {status === "error" && (
          // empty state แทนบรรทัดแดงเดี่ยวๆ — บอกว่าเกิดอะไร + ทางไปต่อ 2 ทาง (ลองใหม่ / กลับไปทบทวนคลังที่มีอยู่)
          <div className="mx-auto flex max-w-sm flex-col items-center gap-4 py-20 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-pill bg-background-subtle">
              <NewspaperIcon size="md" aria-hidden className="text-text-secondary" />
            </span>
            <div className="flex flex-col gap-1">
              <p className="font-display text-heading-md">{t("article.errorTitle")}</p>
              <p role="alert" className="text-body-sm text-text-secondary">{errorMsg}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button type="button"  onClick={retryFetch}>
                {t("common.retry")}
              </Button>
              <Link href="/?view=library" className={cn(buttonVariants({ variant: "secondary" }),)}>
                {t("article.backToVault")}
              </Link>
            </div>
          </div>
        )}

        {status === "done" && article && (
          <>
            {/* หัวเรื่อง + ข้อมูลเรื่อง + อ่านทั้งเรื่อง */}
            <div className="flex flex-col gap-1.5">
              <h2 className="font-display text-heading-lg md:text-heading-xl font-bold text-text-primary leading-snug">{article.title}</h2>
              <div className="flex flex-wrap items-center gap-2 text-caption text-text-secondary">
                {typeLabel && (
                  <span className="inline-block font-semibold px-2 py-0.5 rounded-control-md bg-background-subtle text-text-secondary">{typeLabel}</span>
                )}
                <span className="tabular-nums">{t("article.wordCount", { n: article.wordCount })}</span>
                {fromCache && (
                  <span className="rounded-pill bg-background-subtle px-2 py-0.5">{t("article.offlineCopy")}</span>
                )}
                <span className="inline-flex items-center gap-1"><SparklesIcon size="sm" aria-hidden className="text-label-success-foreground" />{t("article.byAi")}</span>
                <span className="flex-1" />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="gap-1.5"
                  onClick={() =>
                    speak([article.title, ...(isDialogue && article.turns ? article.turns.map((tr) => tr.text) : article.paragraphs)].join(" "))
                  }
>
                  <Volume2Icon size="sm"  /> {t("article.readAll")}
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
                      <span className={`block text-caption font-semibold uppercase tracking-wide ${speakerClass(turn.speaker)}`}>
                        {turn.speaker}
                      </span>
                      <p className="text-body-md md:text-heading-sm leading-relaxed text-text-primary">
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
                      <p className="flex-1 min-w-0 font-display font-normal text-heading-sm md:text-heading-md leading-loose text-text-primary">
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
              <section className="flex flex-col gap-2 pt-2 border-t border-border-subtle lg:hidden">
                <h3 className="text-caption font-semibold text-text-secondary pt-2">{t("article.keyVocabTitle", { n: article.keyVocab.length })}</h3>
                {article.keyVocab.map((v, i) => (
                  // ใช้ Card ชุดเดียวกับ VocabCard ของคลัง (bg-surface-card + hover ไล่ขอบ + [--card-spacing:3] กันการ์ดอ้วนล่าง)
                  // ให้การ์ดคำศัพท์ทุกหน้าเป็นชุดเดียวกัน — ต่างกันแค่ action: TTS + บันทึกเข้าคลัง
                  <Card key={i} className="transition-colors hover:border-border-default [--card-spacing:--spacing(3)]">
                    <CardContent className="p-3 flex flex-col gap-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
                            <h4 className="font-display text-heading-md md:text-heading-lg font-semibold tracking-tight text-text-primary wrap-anywhere min-w-0 leading-snug">{v.word}</h4>
                            {v.pos && <span className="text-caption italic text-text-secondary bg-background-subtle px-2 py-0.5 rounded-control-md font-mono shrink-0">{v.pos}</span>}
                          </div>
                          {v.reading && <span className="font-display text-caption text-text-secondary italic wrap-anywhere">{v.reading}</span>}
                        </div>
                        {ttsBtn(v.word)}
                      </div>
                      {/* คำแปล + ตัวอย่าง — ข้อความลอยแบบเดียวกับ VocabCard (text-text-secondary แยก semantic จาก primary) */}
                      <div className="mt-auto">
                        <p className="text-body-sm md:text-body-md text-text-secondary wrap-anywhere">{v.thai}</p>
                        {v.example && (
                          <p className="mt-1 text-caption md:text-body-sm text-text-secondary italic wrap-anywhere">
                            {v.example}
                            {v.exampleThai && <span className="block not-italic text-text-secondary">{v.exampleThai}</span>}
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

      {/* แผงข้าง (desktop): คำในบทความนี้ — ฟัง/บันทึกได้ทันที (บันทึกแล้ว = ขีดเส้นใต้เขียวในเนื้อหา) */}
      {status === "done" && article && article.keyVocab.length > 0 && (
        <aside className="hidden flex-col gap-3 border-l border-border-subtle bg-background-subtle/60 px-5 py-6 lg:flex lg:sticky lg:top-(--wds-sidebar-inset-header-height) lg:h-inset-body lg:overflow-y-auto">
          <h3 className="flex items-center text-body-sm font-semibold">
            {t("article.sideTitle")}
            <span className="ml-auto text-caption font-normal tabular-nums text-text-secondary">{article.keyVocab.length}</span>
          </h3>
          {article.keyVocab.map((v, i) => (
            // ปุ่มบันทึกอยู่บรรทัดล่าง — วางแถวเดียวกับคำแล้วคำถูกบีบจนแตกกลางคำ
            <div key={i} className="flex shrink-0 flex-col gap-2 rounded-container-md border border-border-subtle bg-surface-card px-3 py-2.5">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-display text-heading-sm leading-snug wrap-break-word">{v.word}</div>
                  <div className="text-caption text-text-secondary wrap-anywhere">{v.reading ? `${v.reading} · ` : ""}{v.thai}</div>
                </div>
                {ttsBtn(v.word)}
              </div>
              <div className="flex justify-end">{saveBtn(v)}</div>
            </div>
          ))}
        </aside>
      )}
      </div>

      {/* ความหมายของคำที่แตะ — dialog เล็กกลางจอ (คลิกนอก/Esc/X ปิดได้) */}
      <Dialog open={!!active} onOpenChange={(o) => { if (!o) setActive(null) }}>
        <DialogContent className="sm:max-w-sm">
          <div className="flex flex-col gap-3">
            {active && (
              <>
                <div className="flex items-center gap-1.5 flex-wrap pr-8">
                  <DialogTitle className="font-display text-heading-sm font-bold text-text-primary wrap-anywhere min-w-0 leading-snug">{active.word}</DialogTitle>
                  {activeInfo?.pos && (
                    <span className="text-caption font-mono text-text-secondary bg-background-subtle px-1.5 py-0.5 rounded-control-md">{activeInfo.pos}</span>
                  )}
                </div>
                {activeInfo?.reading && (
                  <p className="text-caption text-text-secondary -mt-1.5 wrap-anywhere">{activeInfo.reading}</p>
                )}

                {active.loading ? (
                  <p className="text-body-sm text-text-secondary flex items-center gap-2 py-4">
                    <Spinner  /> {t("article.defining")}
                  </p>
                ) : active.error ? (
                  <div className="flex flex-col items-center gap-2">
                    <p role="alert" className="text-body-sm text-feedback-danger-foreground flex items-center gap-1.5 text-center">
                      <AlertCircleIcon size="sm" className="shrink-0" /> {active.error}
                    </p>
                    <Button type="button" variant="secondary" size="sm"  onClick={() => setActive(null)}>
                      {t("common.close")}
                    </Button>
                  </div>
                ) : activeInfo ? (
                  <>
                    <p className="text-body-md text-text-secondary wrap-anywhere">{activeInfo.thai}</p>
                    {activeInfo.example && (
                      <Card className="p-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-body-sm text-text-primary wrap-anywhere">{activeInfo.example}</p>
                            {activeInfo.exampleThai && <p className="text-caption text-text-secondary mt-0.5 wrap-anywhere">{activeInfo.exampleThai}</p>}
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
    </div>
  )
}
