"use client"

// "บทความวันนี้" — เปิดจากปุ่มใน header → ดึงบทความของวัน (มีใน DB = ทันที / ยังไม่มี = Gemini เขียน ~10-20 วิ)
// อ่านย่อหน้าเป็นคำ ๆ ละอัน: แตะคำ → ดูความหมาย (keyVocab ของเรื่อง = ฟรีจาก DB, คำอื่น = defineWord + cache)
// บันทึกคำเป็นคำศัพท์ผ่าน path เดิม (tag "reading") + TTS ต่อย่อหน้า/ทั้งเรื่อง
// TODO(offline): เก็บบทความวันนี้ลง localStorage ตอนโหลดสำเร็จ จะได้อ่านต่อได้ตอนออฟไลน์ (แบบ use-offline-snapshot)

import { useEffect, useMemo, useRef, useState } from "react"
import { Volume2, Plus, Check, Loader2, AlertCircle, Newspaper, X } from "lucide-react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ensureTodayArticle, defineWord } from "@/lib/article-actions"
import { ARTICLE_TYPE_BY_ID, type WordDefinition } from "@/lib/article"
import { uid, nowISO } from "@/lib/data"
import { searchNorm } from "@/lib/utils"
import { checkAiBudget, recordAiCall } from "@/lib/ai-budget"
import type { Article, ArticleKeyVocab, Vocab } from "@/lib/types"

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

// แยกย่อหน้าเป็น word/ช่องว่าง — จับทั้ง don't และ well-known (อักขระคำ + ' และ - ภายในคำ)
const WORD_RE = /[\p{L}'][\p{L}'-]*/gu
type Token = { word: string } | { text: string }
function tokenize(paragraph: string): Token[] {
  const tokens: Token[] = []
  let last = 0
  for (const m of paragraph.matchAll(WORD_RE)) {
    const i = m.index ?? 0
    if (i > last) tokens.push({ text: paragraph.slice(last, i) })
    tokens.push({ word: m[0] })
    last = i + m[0].length
  }
  if (last < paragraph.length) tokens.push({ text: paragraph.slice(last) })
  return tokens
}

// ประโยคที่คำนี้อยู่ (ส่งเป็นบริบทให้ defineWord — สั้นกว่าทั้งย่อหน้า แม่นกว่า)
function sentenceAround(paragraph: string, word: string): string {
  const parts = paragraph.split(/(?<=[.!?])\s+/)
  const w = searchNorm(word)
  return parts.find((s) => searchNorm(s).includes(w)) ?? parts[0] ?? paragraph
}

// วันที่แบบไทยจาก "2026-09-02" (ตีความเป็นเที่ยงคืน BKK กันเพี้ยนข้ามวัน)
const thaiDate = (date: string) =>
  new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", year: "numeric" }).format(
    new Date(`${date}T00:00:00+07:00`),
  )

// แผงความหมายของคำที่แตะ — entry มาจาก keyVocab (ทันที) หรือ def มาจาก defineWord/cache
type ActiveWord = {
  word: string
  entry?: ArticleKeyVocab
  def?: WordDefinition
  loading?: boolean
  error?: string
}

type ArticleDialogProps = {
  open: boolean
  onOpenChange: (o: boolean) => void
  onSpeak: (text: string, opts?: { rate?: number; lang?: string; skipRecent?: boolean }) => void
  onSaveVocab: (item: Vocab) => Promise<boolean> // resolve false = ซ้ำ หรือ server บันทึกล้ม → ไม่ติ๊ก "บันทึกแล้ว"
}

export default function ArticleDialog({ open, onOpenChange, onSpeak, onSaveVocab }: ArticleDialogProps) {
  const [status, setStatus] = useState<Status>("loading")
  const [article, setArticle] = useState<Article | null>(null)
  const [errorMsg, setErrorMsg] = useState("")
  const [active, setActive] = useState<ActiveWord | null>(null)
  const [saved, setSaved] = useState<Set<string>>(new Set()) // key = searchNorm(word)
  const [lastKey, setLastKey] = useState("")
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // reset ตอนเปิด — ปรับ state ตอน render (ไม่ใช่ใน effect) ตาม pattern ของ RephraseDialog
  const key = open ? "today" : ""
  if (key !== lastKey) {
    setLastKey(key)
    if (key) {
      setStatus("loading")
      setArticle(null)
      setErrorMsg("")
      setActive(null)
      setSaved(new Set())
    }
  }

  // runId: ปิดเปิดไวก่อน response ถึง → ตอบเก่ามาทีหลังก็ทิ้ง
  const runId = useRef(0)

  // ดึงบทความของวัน — ส่วนใหญ่เป็น DB read ฟรี จึงไม่ pre-check budget ฝั่ง client
  // (เช็คก่อนแล้วจะกันผู้ใช้อ่านบทความเก่าโดยไม่จำเป็น — server เช็คเองตอนเจนจริงแล้ว)
  const fetchArticle = () => {
    const id = ++runId.current
    ensureTodayArticle().then((out) => {
      if (!mounted.current || id !== runId.current) return
      if ("error" in out) {
        setErrorMsg(out.error)
        setStatus("error")
        return
      }
      setArticle(out.article)
      setStatus("done")
      // นับ usage เฉพาะครั้งที่เพิ่งเจนจริง — อ่านของเดิมจาก DB ฟรี
      if (out.generated) recordAiCall()
    })
  }

  useEffect(() => {
    if (!open) return
    fetchArticle()
  }, [open])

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

  const tokenized = useMemo(() => (article ? article.paragraphs.map(tokenize) : []), [article])

  // หา entry ที่ตรงคำเดี่ยว หรือวลีที่เริ่มจากคำนี้ ("take" → "take off" ถ้าวลีอยู่ในย่อหน้าจริง)
  const lookupEntry = (word: string, paragraph: string): ArticleKeyVocab | undefined => {
    const direct = vocabMap.get(searchNorm(word))
    if (direct) return direct
    const p = searchNorm(paragraph)
    for (const v of article?.keyVocab ?? []) {
      if (!v.word.includes(" ")) continue
      const nv = searchNorm(v.word)
      if (nv.startsWith(`${searchNorm(word)} `) && p.includes(nv)) return v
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
    // 2. cache คำที่เคยแตะ (รวมของบทความก่อน ๆ)
    const ckey = searchNorm(word)
    const cached = readDefineCache()[ckey]
    if (isUsableDef(cached)) {
      setActive({ word: cached.word, def: cached })
      return
    }
    // 3. budget ก่อนแตะ Gemini (นับ usage ตอนสำเร็จ เหมือน OnlineLookup)
    const budget = checkAiBudget()
    if (!budget.ok) {
      setActive({ word, error: budget.message })
      return
    }
    setActive({ word, loading: true })
    defineWord(word, sentenceAround(paragraph, word)).then((out) => {
      if ("error" in out) {
        setActive((a) => (a && a.word === word && !a.entry ? { ...a, loading: false, error: out.error } : a))
        return
      }
      writeDefineCache(ckey, out)
      recordAiCall()
      setActive((a) => (a && a.word === word && !a.entry ? { ...a, loading: false, def: out } : a))
    })
  }

  const saveWord = async (e: { word: string; pos: string; thai: string; example: string }) => {
    const k = searchNorm(e.word)
    const ok = await onSaveVocab({
      id: uid(),
      word: e.word,
      pos: e.pos,
      thai: e.thai,
      example: e.example,
      tags: ["reading"],
      createdAt: nowISO(),
    })
    if (ok) setSaved((s) => new Set(s).add(k))
  }

  // ข้อมูลที่แผงความหมายใช้แสดง (รวมรูป keyVocab กับ defineWord ให้เป็นรูปเดียว)
  const activeInfo = active
    ? active.entry
      ? { word: active.entry.word, pos: active.entry.pos, thai: active.entry.thai, example: active.entry.example, exampleThai: active.entry.exampleThai }
      : active.def
        ? { word: active.def.word, pos: active.def.pos, thai: active.def.thai, example: active.def.example, exampleThai: active.def.exampleThai }
        : null
    : null

  const ttsBtn = (text: string, label = "ฟังเสียง") => (
    <Button type="button" variant="ghost" size="sm" className="h-7 w-7 p-0 shrink-0" onClick={() => onSpeak(text, { lang: "en" })} aria-label={label}>
      <Volume2 className="h-3.5 w-3.5" />
    </Button>
  )

  const saveBtn = (word: string, pos: string, thai: string, example: string) => {
    const k = searchNorm(word)
    const done = saved.has(k)
    return (
      <Button
        type="button"
        variant={done ? "secondary" : "outline"}
        size="sm"
        className="rounded-md gap-1 h-7 text-xs"
        onClick={() => saveWord({ word, pos, thai, example })}
        disabled={done}
      >
        {done ? <><Check className="h-3 w-3" /> บันทึกแล้ว</> : <><Plus className="h-3 w-3" /> บันทึกเป็นคำศัพท์</>}
      </Button>
    )
  }

  const typeLabel = article ? ARTICLE_TYPE_BY_ID[article.type]?.label ?? article.type : ""

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* scrollbar-none = เลื่อนได้แต่ซ่อนแถบ scrollbar (utility เดียวกับแถวชั้นหนังสือ) — บทความยาวเลื่อนอ่านเนียนกว่า */}
      <DialogContent className="sm:max-w-xl rounded-2xl max-w-[92vw] scrollbar-none">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2 pr-12">
            <Newspaper className="h-5 w-5 text-(--lang-accent)" />
            <DialogTitle className="text-lg font-bold">บทความวันนี้</DialogTitle>
            {article && <span className="text-xs text-muted-foreground">{thaiDate(article.date)}</span>}
          </div>

          {status === "loading" && (
            <div className="flex flex-col items-center gap-2 py-8">
              <p className="text-sm text-muted-foreground flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> กำลังเขียนบทความให้...
              </p>
              <p className="text-[11px] text-muted-foreground">บทความแรกของวันใช้เวลาประมาณ 10–20 วินาที วันนี้อ่านซ้ำกี่รอบก็เรื่องเดิม</p>
            </div>
          )}

          {status === "error" && (
            <div className="flex flex-col items-center gap-2">
              <p role="alert" className="text-sm text-red-600 dark:text-red-400 flex items-center gap-1.5 justify-center py-1 text-center">
                <AlertCircle className="h-4 w-4 shrink-0" /> {errorMsg}
              </p>
              <Button type="button" variant="outline" className="rounded-xl gap-1.5" onClick={retryFetch}>
                <Newspaper className="h-4 w-4 text-(--lang-accent)" /> ลองอีกครั้ง
              </Button>
            </div>
          )}

          {status === "done" && article && (
            <>
              {/* หัวเรื่อง + ข้อมูลเรื่อง + อ่านทั้งเรื่อง */}
              <div className="flex flex-col gap-1.5 -mt-1">
                <h2 className="font-display text-xl font-bold text-foreground leading-snug">{article.title}</h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {typeLabel && (
                    <span className="inline-block font-semibold px-2 py-0.5 rounded-md bg-muted text-muted-foreground">{typeLabel}</span>
                  )}
                  <span className="tabular-nums">{article.wordCount} คำ</span>
                  <span className="flex-1" />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-md gap-1.5 h-7 text-xs"
                    onClick={() => onSpeak([article.title, ...article.paragraphs].join(" "), { lang: "en", skipRecent: true })}
                  >
                    <Volume2 className="h-3.5 w-3.5" /> อ่านทั้งบทความ
                  </Button>
                </div>
              </div>

              {/* เนื้อเรื่อง — แตะคำโดดๆ ได้ (คำ keyVocab มีจุดใต้คำเป็นเบาะแส) */}
              <div className="flex flex-col gap-4">
                {tokenized.map((tokens, pi) => {
                  const paragraph = article.paragraphs[pi] ?? ""
                  return (
                    <div key={pi} className="flex items-start gap-1.5">
                      <p className="flex-1 min-w-0 text-base leading-relaxed text-foreground">
                        {tokens.map((t, ti) =>
                          "word" in t ? (
                            <button
                              key={ti}
                              type="button"
                              onClick={() => tapWord(t.word, paragraph)}
                              className={
                                vocabMap.has(searchNorm(t.word))
                                  ? "underline decoration-dotted decoration-border underline-offset-4 hover:bg-muted/70 hover:decoration-(--lang-accent) transition-colors"
                                  : "hover:bg-muted/70 hover:underline decoration-(--lang-accent) underline-offset-2 transition-colors"
                              }
                            >
                              {t.word}
                            </button>
                          ) : (
                            <span key={ti}>{t.text}</span>
                          ),
                        )}
                      </p>
                      {/* TTS ต่อย่อหน้า — ย่อหน้าพอดี ๆ เล่าเทียบขนาดประโยค กดฟังซ้ำทีละท่อนสะดวก */}
                      {ttsBtn(paragraph, `ฟังย่อหน้าที่ ${pi + 1}`)}
                    </div>
                  )
                })}
              </div>

              {/* แผงความหมายของคำที่แตะ — ติดล่าง dialog ไม่หลุดจอตอนเลื่อนอ่าน */}
              {active && (
                <Card className="sticky bottom-0 z-10 rounded-xl bg-popover/95 backdrop-blur-sm p-3 shadow-lg">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      {active.loading ? (
                        <p className="text-sm text-muted-foreground flex items-center gap-2">
                          <Loader2 className="h-4 w-4 animate-spin" /> กำลังหาความหมาย...
                        </p>
                      ) : active.error ? (
                        <p role="alert" className="text-sm text-red-600 dark:text-red-400 flex items-center gap-1.5">
                          <AlertCircle className="h-4 w-4 shrink-0" /> {active.error}
                        </p>
                      ) : activeInfo ? (
                        <>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-display text-base font-semibold text-foreground">{activeInfo.word}</p>
                            {activeInfo.pos && (
                              <span className="text-[11px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded-md">{activeInfo.pos}</span>
                            )}
                          </div>
                          <p className="text-sm text-primary mt-0.5">{activeInfo.thai}</p>
                          {activeInfo.example && (
                            <div className="mt-1.5 rounded-lg border border-border/40 p-2 bg-background/50">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <p className="text-sm text-foreground">{activeInfo.example}</p>
                                  {activeInfo.exampleThai && <p className="text-xs text-muted-foreground mt-0.5">{activeInfo.exampleThai}</p>}
                                </div>
                                {ttsBtn(activeInfo.example, "ฟังประโยคตัวอย่าง")}
                              </div>
                            </div>
                          )}
                          <div className="mt-2 flex justify-end">
                            {saveBtn(activeInfo.word, activeInfo.pos, activeInfo.thai, activeInfo.example)}
                          </div>
                        </>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => setActive(null)}
                      aria-label="ปิดความหมาย"
                      className="h-7 w-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors shrink-0"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </Card>
              )}

              {/* คำศัพท์น่ารู้ของเรื่อง — มาพร้อมบทความ ดู/ฟัง/บันทึกได้เลยโดยไม่ใช้ quota */}
              {article.keyVocab.length > 0 && (
                <section className="flex flex-col gap-2 pt-1">
                  <h3 className="text-xs font-semibold text-muted-foreground">คำศัพท์น่ารู้ในบทความ ({article.keyVocab.length})</h3>
                  {article.keyVocab.map((v, i) => (
                    <div key={i} className="rounded-xl border border-border/60 bg-muted/20 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-display text-base font-semibold text-foreground">{v.word}</p>
                            {v.pos && <span className="text-[11px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded-md">{v.pos}</span>}
                          </div>
                          <p className="text-sm text-primary mt-0.5">{v.thai}</p>
                          {v.example && (
                            <p className="text-xs text-muted-foreground mt-1">
                              {v.example}
                              {v.exampleThai && <span className="block">{v.exampleThai}</span>}
                            </p>
                          )}
                        </div>
                        {ttsBtn(v.word)}
                      </div>
                      <div className="mt-2 flex justify-end">
                        {saveBtn(v.word, v.pos, v.thai, v.example)}
                      </div>
                    </div>
                  ))}
                </section>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
