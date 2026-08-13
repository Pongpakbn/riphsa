"use client"

// แผง "ค้นออนไลน์" — โผล่ใน empty state ตอนค้นคลังไม่เจอ
// กดปุ่ม → เรียก lookupOnline (Gemini) → โชว์ คำแปล (หลาย sense ถ้าคำมีหลายความหมาย) + ประโยคตัวอย่าง + reading
// แต่ละรายการมีปุ่ม TTS (ฟังเสียง) และปุ่มบันทึกลงคลัง (reuse saveVocab/saveSentence ของ parent)
// Cache: ค้นคำเดิมซ้ำ → ดึงจาก localStorage ทันที (ไม่เรียก Gemini) + ประหยัด quota

import { useEffect, useRef, useState } from "react"
import { Volume2, Sparkles, Plus, AlertCircle, Loader2, Check, Clock, History } from "lucide-react"
import { Button } from "@/components/ui/button"
import { lookupOnline, type LookupResult } from "@/lib/gemini"
import { uid, nowISO } from "@/lib/data"
import { canAutoRead, generateReading } from "@/lib/reading"
import { useLocalStorage } from "@/lib/use-local-storage"
import { checkAiBudget, recordAiCall } from "@/lib/ai-budget"
import { LANG_BY_CODE } from "@/lib/languages"
import Flag from "@/components/Flag"
import type { Sentence, Vocab } from "@/lib/types"

type Status = "idle" | "loading" | "done" | "error"

type RecentItem = { q: string; langCode: string; mode: "word" | "sentence"; ts: number }

const CACHE_KEY = "riphsa:lookup-cache"
const RECENT_KEY = "riphsa:lookup-recent"
const CACHE_CAP = 50
const RECENT_CAP = 12

type OnlineLookupProps = {
  query: string
  langCode: string
  langLabel: string
  mode: "word" | "sentence"
  autoFetch?: boolean // true = ค้นทันทีที่ query/mode เปลี่ยน (ใช้ใน LookupDialog) ไม่ต้องกดปุ่ม
  onSpeak: (text: string, opts?: { rate?: number }) => void
  onSaveVocab: (item: Vocab) => void
  onSaveSentence: (item: Sentence) => void
  onPickRecent?: (q: string, langCode: string) => void
}

export default function OnlineLookup({ query, langCode, langLabel, mode, autoFetch, onSpeak, onSaveVocab, onSaveSentence, onPickRecent }: OnlineLookupProps) {
  const [status, setStatus] = useState<Status>("idle")
  const [result, setResult] = useState<LookupResult | null>(null)
  const [fromCache, setFromCache] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set())
  const [cache, setCache] = useLocalStorage<Record<string, LookupResult>>(CACHE_KEY, {})
  const [recent, setRecent] = useLocalStorage<RecentItem[]>(RECENT_KEY, [])

  const cacheKey = `${langCode}:${mode}:${query}`
  const hasCache = !!cache[cacheKey]

  // parent ส่ง key remount เมื่อ query/ภาษา/mode เปลี่ยน → state reset intrinsic
  // mounted ref กัน setState หลัง unmount; set true ใน effect body ด้วยเพราะ React StrictMode (dev) mount→unmount→mount
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const writeCache = (key: string, value: LookupResult) => {
    setCache((prev) => {
      const next = { ...prev, [key]: value }
      const keys = Object.keys(next)
      if (keys.length > CACHE_CAP) delete next[keys[0]] // LRU: ทิ้ง entry เก่าสุด (insertion order)
      return next
    })
  }
  const pushRecent = (q: string, lc: string, m: "word" | "sentence") => {
    setRecent((prev) => {
      const filtered = prev.filter((r) => !(r.q === q && r.langCode === lc && r.mode === m))
      return [{ q, langCode: lc, mode: m, ts: Date.now() }, ...filtered].slice(0, RECENT_CAP)
    })
  }

  const handleLookup = async () => {
    setErrorMsg("")
    // cache hit → แสดงทันที ไม่เรียก Gemini
    const hit = cache[cacheKey]
    if (hit) {
      setResult(hit)
      setFromCache(true)
      setStatus("done")
      pushRecent(query, langCode, mode)
      return
    }
    // budget guard — กันเผาโควต้า Gemini (cache hit ไม่นับ)
    const budget = checkAiBudget()
    if (!budget.ok) {
      setErrorMsg(budget.message)
      setStatus("error")
      return
    }
    setStatus("loading")
    recordAiCall()
    const out = await lookupOnline(query, langCode, mode)
    if (!mounted.current) return
    if ("error" in out) {
      setErrorMsg(out.error)
      setStatus("error")
      return
    }
    setResult(out)
    setFromCache(false)
    setStatus("done")
    writeCache(cacheKey, out)
    pushRecent(query, langCode, mode)
  }

  // autoFetch (เช่นใน LookupDialog) → ค้นทันทีที่ query/mode เปลี่ยน โดยไม่ต้องกดปุ่ม
  useEffect(() => {
    if (!autoFetch || !query) return
    // data-fetch ตอน prop เปลี่ยน — setState ที่เกิดขึ้นเป็นผลพวงของการ fetch (cache-hit / หลัง await) คือเหตุผลที่มี effect นี้
    // eslint-disable-next-line react-hooks/set-state-in-effect
    handleLookup()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFetch, query, mode])

  // เติม reading ถ้า Gemini ไม่ให้ (zh/ja/ko) — best-effort
  const resolveReading = async (text: string, reading: string): Promise<string> => {
    if (reading) return reading
    if (canAutoRead(langCode)) {
      try {
        return (await generateReading(text, langCode)) ?? ""
      } catch {
        return ""
      }
    }
    return ""
  }

  const saveSense = async (sIdx: number) => {
    if (!result) return
    const sense = result.senses[sIdx]
    if (!sense) return
    const reading = await resolveReading(sense.translation, sense.reading)
    const item: Vocab = {
      id: uid(),
      word: sense.translation,
      reading,
      pos: sense.pos || "",
      thai: sense.thai,
      example: sense.examples[0]?.text ?? "",
      // Vocab ไม่มี field note → contextNote ไม่เก็บที่นี่ (เก็บเฉพาะใน Sentence.note ของประโยคตัวอย่าง)
      tags: ["online"],
      createdAt: nowISO(),
    }
    onSaveVocab(item)
    setSavedIds((s) => new Set(s).add(`sense-${sIdx}`))
  }

  const saveExample = async (sIdx: number, eIdx: number) => {
    if (!result) return
    const sense = result.senses[sIdx]
    const ex = sense?.examples[eIdx]
    if (!sense || !ex) return
    const reading = await resolveReading(ex.text, ex.reading)
    const item: Sentence = {
      id: uid(),
      sentence: ex.text,
      reading,
      thai: ex.thai,
      note: sense.contextNote || "",
      category: "daily",
      tags: ["online"],
      createdAt: nowISO(),
    }
    onSaveSentence(item)
    setSavedIds((s) => new Set(s).add(`sense-${sIdx}-ex-${eIdx}`))
  }

  const accentStyle = { borderLeftColor: "var(--lang-accent)" } as React.CSSProperties

  // ---- idle / loading / error: ปุ่มค้น + recent ----
  if (status !== "done") {
    return (
      <div className="flex flex-col items-center gap-2">
        {status === "error" && (
          <p className="text-xs text-red-600 dark:text-red-400 flex items-center gap-1.5 text-center">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {errorMsg}
          </p>
        )}
        <Button
          type="button"
          variant="outline"
          className="rounded-xl gap-1.5"
          onClick={handleLookup}
          disabled={status === "loading"}
        >
          {status === "loading" ? (
            <><Loader2 className="h-4 w-4 animate-spin" /> กำลังแปล...</>
          ) : (
            <><Sparkles className="h-4 w-4 text-(--lang-accent)" /> {hasCache ? "เปิดผลเดิม" : "ค้นออนไลน์"}</>
          )}
        </Button>
        {status === "idle" ? (
          hasCache ? (
            <p className="text-[11px] text-muted-foreground/80 text-center flex items-center gap-1">
              <Clock className="h-3 w-3" /> เคยค้น “{query}” แล้ว — กดเพื่อดูทันที (ไม่เสีย quota)
            </p>
          ) : (
            <p className="text-[11px] text-muted-foreground/80 text-center">
              ใช้ Gemini แปล “{query}” เป็นภาษา{langLabel} + ประโยคตัวอย่าง
            </p>
          )
        ) : status === "loading" ? (
          <p className="text-[11px] text-muted-foreground/70 text-center">ใช้เวลาประมาณ 1–3 วินาที...</p>
        ) : null}

        {/* chip คำที่เคยค้น — กดแล้ว parent ตั้ง query+ภาษา */}
        {status === "idle" && onPickRecent && recent.length > 0 && (
          <div className="w-full mt-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/60 flex items-center gap-1 mb-1.5 justify-center">
              <History className="h-3 w-3" /> ค้นล่าสุด
            </p>
            <div className="flex flex-wrap gap-1 justify-center">
              {recent.slice(0, 6).map((r, i) => {
                const l = LANG_BY_CODE[r.langCode]
                return (
                  <button
                    key={`${r.q}-${r.langCode}-${i}`}
                    type="button"
                    onClick={() => onPickRecent(r.q, r.langCode)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-full border border-border/60 bg-background hover:bg-muted text-foreground transition-colors"
                  >
                    {l && <Flag cc={l.cc} className="h-2.5 w-2.5" />}
                    <span className="truncate max-w-24">{r.q}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>
    )
  }

  // ---- done: แสดงผล ----
  if (!result) return null
  const saved = (id: string) => savedIds.has(id)

  const saveBtn = (id: string, onClick: () => void, label: string) => (
    <Button
      type="button"
      variant={saved(id) ? "secondary" : "outline"}
      size="sm"
      className="rounded-md gap-1 h-7 text-xs"
      onClick={onClick}
      disabled={saved(id)}
    >
      {saved(id) ? <><Check className="h-3 w-3" /> บันทึกแล้ว</> : <><Plus className="h-3 w-3" /> {label}</>}
    </Button>
  )

  const ttsBtn = (text: string) => (
    <Button type="button" variant="ghost" size="sm" className="h-7 w-7 p-0 shrink-0" onClick={() => onSpeak(text)} aria-label="ฟังเสียง">
      <Volume2 className="h-3.5 w-3.5" />
    </Button>
  )

  return (
    <div className="flex flex-col gap-2.5">
      {fromCache && (
        <p className="text-[10px] text-muted-foreground/70 flex items-center gap-1 self-end">
          <Clock className="h-3 w-3" /> จากที่เคยค้น
        </p>
      )}

      {result.senses.map((sense, sIdx) => (
        <div key={sIdx} className="rounded-xl border border-border/60 border-l-4 bg-muted/30 p-3" style={accentStyle}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              {sense.contextNote && (
                <p className="text-[11px] text-muted-foreground italic mb-1 wrap-break-word">{sense.contextNote}</p>
              )}
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="font-display text-lg font-semibold text-foreground wrap-break-word">{sense.translation}</p>
                {sense.pos && (
                  <span className="text-[10px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded-md">{sense.pos}</span>
                )}
              </div>
              {sense.reading && <p className="text-sm italic text-muted-foreground mt-0.5 wrap-break-word">{sense.reading}</p>}
              <p className="text-sm text-primary mt-1 wrap-break-word">{sense.thai}</p>
            </div>
            {ttsBtn(sense.translation)}
          </div>
          <div className="mt-2 flex justify-end">
            {saveBtn(`sense-${sIdx}`, () => saveSense(sIdx), "บันทึกเป็นคำศัพท์")}
          </div>

          {/* ประโยคตัวอย่างของ sense นี้ */}
          {sense.examples.length > 0 && (
            <div className="mt-2 flex flex-col gap-2">
              {sense.examples.map((ex, eIdx) => (
                <div key={eIdx} className="rounded-lg border border-border/40 p-2.5 bg-background/50">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground wrap-break-word">{ex.text}</p>
                      {ex.reading && <p className="text-xs italic text-muted-foreground mt-0.5 wrap-break-word">{ex.reading}</p>}
                      <p className="text-xs text-muted-foreground mt-1 wrap-break-word">{ex.thai}</p>
                    </div>
                    {ttsBtn(ex.text)}
                  </div>
                  <div className="mt-1.5 flex justify-end">
                    {saveBtn(`sense-${sIdx}-ex-${eIdx}`, () => saveExample(sIdx, eIdx), "บันทึกประโยค")}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}

      {/* ค้นใหม่ */}
      <div className="flex justify-center pt-1">
        <Button type="button" variant="ghost" size="sm" className="text-xs text-muted-foreground" onClick={handleLookup}>
          <Sparkles className="h-3 w-3" /> ค้นใหม่
        </Button>
      </div>
    </div>
  )
}
