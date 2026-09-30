"use client"

// "พูดอีกแบบ" — เปิดจากเมนูการ์ดประโยค → เรียก Gemini rephrase → เสนอหลายแบบของประโยคเดิม
// (natural/polite/casual/...) แต่ละแบบ: ฟังเสียง + บันทึกเป็นประโยคใหม่ (tag "rephrase")
// ตอบ "สื่อได้ถูกต้อง/เป็นธรรมชาติ" ของ reference tool — เห็นทางเลือกของวิธีพูดเดียวกัน

import { useEffect, useRef, useState } from "react"
import { Shuffle, Volume2, Plus, Check, Loader2, AlertCircle } from "lucide-react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { rephrase, type RephraseAlt, type RephraseResult } from "@/lib/gemini"
import { uid, nowISO } from "@/lib/data"
import { checkAiBudget, recordAiCall } from "@/lib/ai-budget"
import { useI18n } from "@/components/shared/I18nProvider"
import type { Sentence } from "@/lib/types"

// cache เล็กๆ สำหรับ rephrase (เหมือน lookup) — ประโยคเดิมซ้ำ ใช้ของเดิม ไม่เรียก Gemini อีก
const REPHRASE_CACHE_KEY = 'riphsa:rephrase-cache'
const REPHRASE_CACHE_CAP = 30
function readRephraseCache(): Record<string, RephraseAlt[]> {
  try {
    return JSON.parse(localStorage.getItem(REPHRASE_CACHE_KEY) ?? '{}')
  } catch {
    return {}
  }
}
function writeRephraseCache(key: string, alts: RephraseAlt[]) {
  try {
    const c = readRephraseCache()
    c[key] = alts
    const keys = Object.keys(c)
    if (keys.length > REPHRASE_CACHE_CAP) delete c[keys[0]] // LRU แบบเรียบง่าย
    localStorage.setItem(REPHRASE_CACHE_KEY, JSON.stringify(c))
  } catch {
    /* ล้มเงียบ — cache ไม่ใช่ critical */
  }
}

type Status = "loading" | "done" | "error"

type RephraseDialogProps = {
  open: boolean
  onOpenChange: (o: boolean) => void
  text: string
  thai: string
  langCode: string
  langLabel: string
  onSpeak: (text: string, opts?: { rate?: number }) => void
  onSaveSentence: (item: Sentence) => Promise<boolean> // resolve false = ซ้ำ หรือ server บันทึกล้ม → ไม่ติ๊ก "บันทึกแล้ว"
}

export default function RephraseDialog({ open, onOpenChange, text, thai, langCode, langLabel, onSpeak, onSaveSentence }: RephraseDialogProps) {
  const { t } = useI18n()
  const [status, setStatus] = useState<Status>("loading")
  const [alts, setAlts] = useState<RephraseAlt[]>([])
  const [errorMsg, setErrorMsg] = useState("")
  const [saved, setSaved] = useState<Set<number>>(new Set())
  const [lastKey, setLastKey] = useState("")
  const mounted = useRef(true)

  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])

  // reset เป็น loading ตอนเปิด/เปลี่ยนประโยคเป้าหมาย — ปรับ state ตอน render (ไม่ใช่ใน effect)
  const key = open ? `${langCode}:${text}` : ""
  if (key !== lastKey) {
    setLastKey(key)
    if (key) {
      setStatus("loading")
      setAlts([])
      setSaved(new Set())
      setErrorMsg("")
    }
  }

  // runId: fetch ใหม่ก่อนเก่าตอบ → ตอบเก่ามาทีหลังก็ทิ้ง (pattern เดียวกับ reqId ใน OnlineLookup)
  const runId = useRef(0)

  // data-fetch ตอนเปิด/เปลี่ยนเป้าหมาย (และปุ่ม "ลองใหม่") — cache hit ข้าม Gemini; budget guard กันเผาโควต้า
  // setState ทั้งหมดอยู่ใน .then (หลัง await) → ไม่ติด set-state-in-effect
  const fetchAlts = () => {
    const id = ++runId.current
    const ckey = `${langCode}:${text}`
    const cached = readRephraseCache()[ckey]
    const budget = checkAiBudget(t)
    let run: Promise<RephraseResult | { error: string }>
    if (cached) {
      // cache เสียรูป (valid JSON แต่ไม่ใช่ array) → ตัดทิ้งแทนที่จะปล่อยให้ render พัง
      run = Promise.resolve({ query: text, alts: Array.isArray(cached) ? cached : [] })
    } else if (budget.ok) {
      recordAiCall()
      run = rephrase(text, thai, langCode)
    } else {
      run = Promise.resolve({ error: budget.message })
    }
    run.then((out) => {
      if (!mounted.current || id !== runId.current) return
      if ("error" in out) {
        setErrorMsg(out.error)
        setStatus("error")
        return
      }
      setAlts(out.alts)
      setStatus("done")
      if (!cached) writeRephraseCache(ckey, out.alts)
    })
  }

  useEffect(() => {
    if (!open || !text) return
    fetchAlts()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, text, thai, langCode])

  const retryFetch = () => {
    setStatus("loading")
    setErrorMsg("")
    fetchAlts()
  }

  const saveAlt = async (i: number) => {
    const alt = alts[i]
    if (!alt) return
    const ok = await onSaveSentence({
      id: uid(),
      sentence: alt.text,
      reading: alt.reading,
      thai: alt.thai,
      note: alt.note,
      category: "daily",
      tags: ["rephrase"],
      createdAt: nowISO(),
    })
    if (ok) setSaved((s) => new Set(s).add(i))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg rounded-2xl max-w-[92vw]">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2 pr-12">
            <Shuffle className="h-5 w-5 text-(--lang-accent)" />
            <DialogTitle className="text-lg font-bold">{t("rephrase.title")}</DialogTitle>
            <span className="text-xs text-muted-foreground">→ {langLabel}</span>
          </div>
          <p className="text-sm text-muted-foreground -mt-1">
            {t("rephrase.desc")}
          </p>

          {/* ประโยคต้นฉบับ — Card สูตร compact เดียวกับการ์ดคลัง */}
          <Card className="rounded-xl bg-card [--card-spacing:--spacing(3)]">
            <CardContent className="p-3">
              <p className="font-display text-base font-semibold text-foreground wrap-break-word">{text}</p>
              {thai && <p className="text-xs text-muted-foreground mt-1">{thai}</p>}
            </CardContent>
          </Card>

          {status === "loading" && (
            <p className="text-sm text-muted-foreground flex items-center justify-center gap-2 py-6">
              <Loader2 className="h-4 w-4 animate-spin" /> {t("rephrase.generating")}
            </p>
          )}
          {status === "error" && (
            // role=alert เฉพาะข้อความ — ปุ่มอยู่นอก alert (pattern เดียวกับ OnlineLookup: live region ไม่ควรมี interactive elements)
            <div className="flex flex-col items-center gap-2">
              <p role="alert" className="text-sm text-red-600 dark:text-red-400 flex items-center gap-1.5 justify-center py-1 text-center">
                <AlertCircle className="h-4 w-4 shrink-0" /> {errorMsg}
              </p>
              <Button type="button" variant="outline" className="rounded-xl gap-1.5" onClick={retryFetch}>
                <Shuffle className="h-4 w-4 text-(--lang-accent)" /> {t("common.retry")}
              </Button>
            </div>
          )}
          {status === "done" && alts.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-4">{t("rephrase.noAlts")}</p>
          )}

          {status === "done" && alts.map((alt, i) => (
            // การ์ดทางเลือก — Card สูตร compact เดียวกับ SentenceCard ของคลัง (bg-card + hover ไล่ขอบ)
            <Card key={i} className="rounded-xl bg-card transition-colors hover:border-foreground/40 dark:hover:border-white/25 [--card-spacing:--spacing(3)]">
              <CardContent className="p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    {alt.tone && (
                      <span className="inline-block text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-muted text-muted-foreground mb-1">{alt.tone}</span>
                    )}
                    <p className="font-display text-base font-semibold text-foreground wrap-break-word">{alt.text}</p>
                    {alt.reading && <p className="text-sm italic text-muted-foreground mt-0.5 wrap-break-word">{alt.reading}</p>}
                    <p className="text-sm text-primary mt-1 wrap-break-word">{alt.thai}</p>
                    {alt.note && <p className="text-[11px] text-muted-foreground italic mt-1 wrap-break-word">{alt.note}</p>}
                  </div>
                  <Button type="button" variant="ghost" size="sm" className="h-7 w-7 p-0 shrink-0" onClick={() => onSpeak(alt.text)} aria-label={t("common.listen")}>
                    <Volume2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <div className="mt-2 flex justify-end">
                  <Button
                    type="button"
                    variant={saved.has(i) ? "secondary" : "outline"}
                    size="sm"
                    className="rounded-md gap-1 h-7 text-xs"
                    onClick={() => saveAlt(i)}
                    disabled={saved.has(i)}
                  >
                    {saved.has(i) ? <><Check className="h-3 w-3" /> {t("common.saved")}</> : <><Plus className="h-3 w-3" /> {t("lookup.saveSentence")}</>}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
