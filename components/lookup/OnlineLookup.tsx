"use client"

// แผงผล "หาคำแปล" — mount เดี่ยว ๆ ใน LookupDialog (key=langCode จาก parent)
// autoTranslate: ตอน query/mode เปลี่ยน แปลใหม่โดย result เก่ายังแสดง (dimmed ระหว่างโหลด) — ไม่กระพริบ/ไม่ยุบ dialog
// โชว์คำแปลหลัก (hero ตัวใหญ่) + ความหมายอื่น/ประโยคตัวอย่างแบบย่อขยายได้ + reading
// แต่ละรายการมีปุ่ม TTS (ฟังเสียง) และปุ่มบันทึกลงคลัง (reuse saveVocab/saveSentence ของ parent)
// Cache: แปลคำเดิมซ้ำ → ดึงจาก localStorage ทันที (ไม่เรียก Gemini) + ประหยัด quota
// reqId ref ทิ้ง response เก่าที่มาช้ากว่า (พิมพ์ต่อแล้วคำเดิมตอบมาทีหลัง)

import { useEffect, useEffectEvent, useRef, useState } from "react"
import { AlertCircleIcon, CheckIcon, ChevronDownIcon, ClockIcon, LanguagesIcon, PlusIcon, Volume2Icon } from "@pongpakbn/icons"
import { Spinner, Button } from "@pongpakbn/ui"
import { cn } from "@/lib/utils"
import { Card, CardContent } from "@/components/ui/card"
import { lookupOnline, type LookupResult } from "@/lib/gemini"
import { uid, nowISO } from "@/lib/data"
import { canAutoRead, generateReading } from "@/lib/reading"
import { useLocalStorage } from "@/lib/use-local-storage"
import { checkAiBudget, recordAiCall } from "@/lib/ai-budget"
import { useI18n } from "@/components/shared/I18nProvider"
import type { Sentence, Vocab } from "@/lib/types"
import { applyThaiRegister, type ThaiRegister } from "@/lib/thai-register"

type Status = "loading" | "done" | "error"

type RecentItem = { q: string; langCode: string; mode: "word" | "sentence"; ts: number }

const CACHE_KEY = "riphsa:lookup-cache"
const RECENT_KEY = "riphsa:lookup-recent"
const CACHE_CAP = 50
const RECENT_CAP = 12

// cache ใช้ได้ = มี senses เป็น array ที่ไม่ว่าง (กัน valid-JSON-but-wrong-shape จาก localStorage ถูกแก้)
function isUsableCache(v: LookupResult | undefined): v is LookupResult {
  return !!v && Array.isArray(v.senses) && v.senses.length > 0
}

// แท็กอัตโนมัติจากผลแปล: ชนิดคำ "adj." → "adj" (pos ว่าง เช่น โหมดประโยค → ไม่มีแท็ก)
const posTag = (pos: string) => pos.trim().replace(/\.+$/, "").toLowerCase()

type OnlineLookupProps = {
  query: string
  langCode: string
  langLabel: string
  mode: "word" | "sentence"
  autoFetch?: boolean // true = แปลทันทีที่ query/mode เปลี่ยน (LookupDialog ใช้อยู่เสมอ)
  register: ThaiRegister // รูปผู้พูดของคำแปลไทย — แปลงตอนแสดงผล; ของที่บันทึกลงคลังยังเป็นรูป canonical
  onSpeak: (text: string, opts?: { rate?: number }) => void
  onSaveVocab: (item: Vocab) => Promise<boolean> // resolve false = ซ้ำ หรือ server บันทึกล้ม → ปุ่มคงเป็น "บันทึก..." ไม่ติ๊ก "บันทึกแล้ว" (ยัง retry ได้)
  onSaveSentence: (item: Sentence) => Promise<boolean>
}

export default function OnlineLookup({ query, langCode, mode, autoFetch, register, onSpeak, onSaveVocab, onSaveSentence }: OnlineLookupProps) {
  const { t } = useI18n()
  const [status, setStatus] = useState<Status>(autoFetch ? "loading" : "done")
  const [result, setResult] = useState<LookupResult | null>(null)
  const [fromCache, setFromCache] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set())
  const [examplesOpen, setExamplesOpen] = useState(false) // ประโยคตัวอย่างของคำแปลหลัก (ย่อไว้ก่อน)
  const [othersOpen, setOthersOpen] = useState(false) // ความหมายอื่นถ้าคำมีหลาย sense (ย่อไว้ก่อน)
  const [cache, setCache] = useLocalStorage<Record<string, LookupResult>>(CACHE_KEY, {})
  const [, setRecent] = useLocalStorage<RecentItem[]>(RECENT_KEY, [])

  const cacheKey = `${langCode}:${mode}:${query}`

  // mounted ref กัน setState หลัง unmount; set true ใน effect body ด้วยเพราะ React StrictMode (dev) mount→unmount→mount
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  // reqId: แปลคำใหม่ก่อนคำเก่าตอบ → ตอบเก่ามาทีหลังก็ทิ้ง (ไม่ทับผลใหม่)
  const reqId = useRef(0)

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
      const list = Array.isArray(prev) ? prev : [] // localStorage เสียรูป → ตั้งต้นใหม่แทนที่จะ throw
      const filtered = list.filter((r) => !(r.q === q && r.langCode === lc && r.mode === m))
      return [{ q, langCode: lc, mode: m, ts: Date.now() }, ...filtered].slice(0, RECENT_CAP)
    })
  }

  const handleLookup = async () => {
    const id = ++reqId.current
    setErrorMsg("")
    // cache hit (และรูปร่างใช้ได้) → แสดงทันที ไม่เรียก Gemini
    const hit = cache[cacheKey]
    if (isUsableCache(hit)) {
      setResult(hit)
      setFromCache(true)
      setStatus("done")
      pushRecent(query, langCode, mode)
      return
    }
    if (hit) {
      // cache เสียรูป → ทิ้ง entry นี้แล้วไปแปลใหม่ กันจอดำถาวร
      setCache((prev) => { const next = { ...prev }; delete next[cacheKey]; return next })
    }
    // budget guard — กันเผาโควต้า (นับเฉพาะครั้งที่แปลสำเร็จ ตอนท้าย)
    const budget = checkAiBudget(t)
    if (!budget.ok) {
      setErrorMsg(budget.message)
      setStatus("error")
      return
    }
    setStatus("loading")
    const out = await lookupOnline(query, langCode, mode)
    if (!mounted.current) return
    // ได้ response แล้ว: นับ usage + เก็บ cache ทันทีถ้าไม่ error — แม้ตกรุ่น (พิมพ์แก้กลางทาง)
    // เพราะ request จริงเผา quota จริง และผลของคำเก่าเก็บไว้ก็ได้ใช้ฟรีครั้งหน้า
    if (!("error" in out)) {
      recordAiCall()
      writeCache(cacheKey, out)
    }
    if (id !== reqId.current) return // มีคำใหม่กว่า — ทิ้งการอัปเดต UI ของผลเก่า (usage/cache บันทึกแล้ว)
    if ("error" in out) {
      setErrorMsg(out.error)
      setStatus("error")
      return
    }
    setResult(out)
    setFromCache(false)
    setStatus("done")
    pushRecent(query, langCode, mode)
  }

  // autoFetch → แปลทันทีที่ query/mode เปลี่ยน โดย result เก่ายังแสดงระหว่างโหลด (ไม่ reset)
  // useEffectEvent: handleLookup อ่าน langCode/cache ล่าสุดเสมอ แต่ไม่ใช่ตัวกระตุ้นให้แปลใหม่ (เฉพาะ query/mode)
  const runLookup = useEffectEvent(() => {
    void handleLookup()
  })
  useEffect(() => {
    if (!autoFetch || !query) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSavedIds(new Set()) // คำใหม่ = ปุ่มบันทึกกลับมาเป็น "ยังไม่บันทึก"
    setExamplesOpen(false) // ยุบส่วนขยายของคำเก่า กัน state หลุดมาคำใหม่ (เดิม reset ด้วย remount)
    setOthersOpen(false)
    runLookup()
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
    // แท็กอัตโนมัติตามชนิดคำจากผลแปล (แทน tag "online" เดิมที่ไม่สื่อความหมาย)
    const pos = posTag(sense.pos)
    const item: Vocab = {
      id: uid(),
      word: sense.translation,
      reading,
      pos: sense.pos || "",
      thai: sense.thai,
      example: sense.examples[0]?.text ?? "",
      exampleThai: sense.examples[0]?.thai ?? "",
      // Vocab ไม่มี field note → contextNote ไม่เก็บที่นี่ (เก็บเฉพาะใน Sentence.note ของประโยคตัวอย่าง)
      tags: pos ? [pos] : [],
      createdAt: nowISO(),
    }
    const ok = await onSaveVocab(item)
    if (ok) setSavedIds((s) => new Set(s).add(`sense-${sIdx}`))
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
      // โหมดคำ: แท็กด้วยคำศัพท์ที่ประโยคนี้มาจาก (จับกลุ่มประโยคตามคำ) — โหมดประโยค: translation เป็นประโยคเต็ม → ไม่ใช้แท็ก
      tags: mode === "word" && sense.translation.trim() ? [sense.translation.trim()] : [],
      createdAt: nowISO(),
    }
    const ok = await onSaveSentence(item)
    if (ok) setSavedIds((s) => new Set(s).add(`sense-${sIdx}-ex-${eIdx}`))
  }

  const saved = (id: string) => savedIds.has(id)

  const saveBtn = (id: string, onClick: () => void, label: string) => (
    <Button
      type="button"
      variant={saved(id) ? "secondary" : "secondary"}
      size="sm"
      className="gap-1"
      onClick={onClick}
      disabled={saved(id)}
>
      {saved(id) ? <><CheckIcon size="sm"  /> {t("common.saved")}</> : <><PlusIcon size="sm"  /> {label}</>}
    </Button>
  )

  const ttsBtn = (text: string) => (
    <Button type="button" variant="ghost" size="sm" className="h-7 w-7 p-0 shrink-0" onClick={() => onSpeak(text)} aria-label={t("common.listen")}>
      <Volume2Icon size="sm"  />
    </Button>
  )

  // การ์ดประโยคตัวอย่าง (ใช้ร่วมทั้งของคำแปลหลักและความหมายอื่น)
  const exampleCard = (sIdx: number, eIdx: number, ex: { text: string; reading: string; thai: string }) => (
    <div className="rounded-container-sm border border-border-subtle p-2.5 bg-background-canvas/50">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-body-sm font-medium text-text-primary wrap-break-word">{ex.text}</p>
          {ex.reading && <p className="text-caption italic text-text-secondary mt-0.5 wrap-break-word">{ex.reading}</p>}
          <p className="text-caption text-text-secondary mt-1 wrap-break-word">{applyThaiRegister(ex.thai, register)}</p>
        </div>
        {ttsBtn(ex.text)}
      </div>
      <div className="mt-1.5 flex justify-end">
        {saveBtn(`sense-${sIdx}-ex-${eIdx}`, () => saveExample(sIdx, eIdx), t("lookup.saveSentence"))}
      </div>
    </div>
  )

  // cache เสียรูป (senses ไม่ใช่ array / ว่างเปล่า) → ไม่มีอะไรจะแสดง (มี validation ตอนอ่าน cache อยู่แล้ว — นี่เป็น defense ซ้ำชั้น)
  const senses = result ? (Array.isArray(result.senses) ? result.senses : []) : []
  const hero = senses[0]
  const otherSenses = senses.slice(1)

  return (
    // live region เฉพาะบรรทัดสถานะ (กำลังแปล/error) — ไม่ครอบทั้งแผงผลลัพธ์
    // (ครอบหมดจะประกาศทุก sense/ปุ่มใหม่ทั้งหมดทุกครั้งที่ผลเปลี่ยน + live region ไม่ควรมี interactive elements)
    <div className="flex flex-col gap-3">
      {/* กำลังแปลคำใหม่ — ผลเก่ายังแสดง (จางลง) ข้างล่าง */}
      {status === "loading" && (
        <p aria-live="polite" className="text-caption text-text-secondary flex items-center gap-1.5 self-end">
          <Spinner  /> {t("lookup.translating")}
        </p>
      )}

      {/* error — แสดงข้อความ (role=alert เฉพาะข้อความ ปุ่มอยู่นอก alert) + ปุ่มลองใหม่ (ผลเก่าถ้ามียังแสดงอยู่ด้านล่าง) */}
      {status === "error" && (
        <div className="flex flex-col items-center gap-2">
          <p role="alert" className="text-caption text-feedback-danger-foreground flex items-center gap-1.5 text-center">
            <AlertCircleIcon size="sm" className="shrink-0" /> {errorMsg}
          </p>
          <Button type="button" variant="secondary" className="gap-1.5" onClick={handleLookup}>
            <LanguagesIcon size="sm" className="text-(--lang-accent)" /> {t("lookup.retry")}
          </Button>
        </div>
      )}

      {/* ผลลัพธ์ */}
      {hero ? (
        <div
          // wds-allow: dims the previous result as a whole while the next one loads; no colour token can dim a subtree
            className={status === "loading" ? "opacity-60 pointer-events-none transition-opacity" : "transition-opacity"}
          aria-busy={status === "loading"}
        >
          {fromCache && status === "done" && (
            <p className="text-caption text-text-secondary flex items-center gap-1 self-end mb-2">
              <ClockIcon size="sm"  /> {t("lookup.fromCache")}
            </p>
          )}

          {/* คำแปลหลัก — เห็นทันทีว่า "พูดยังไง" แบบ translate (Card spacing(4) = py-4 + px-4 เท่า p-4 เดิม) */}
          <Card className="transition-colors hover:border-border-default [--card-spacing:--spacing(4)]">
            <CardContent>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  {hero.contextNote && (
                    <p className="text-caption text-text-secondary italic mb-1.5 wrap-break-word">{hero.contextNote}</p>
                  )}
                  <p className="font-display text-heading-lg font-bold text-text-primary wrap-break-word leading-snug">{hero.translation}</p>
                  {hero.reading && <p className="text-body-sm italic text-text-secondary mt-1 wrap-break-word">{hero.reading}</p>}
                  <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                    {hero.pos && (
                      <span className="text-caption font-mono text-text-secondary bg-background-subtle px-1.5 py-0.5 rounded-control-md">{hero.pos}</span>
                    )}
                    <p className="text-body-sm text-text-secondary wrap-break-word">{applyThaiRegister(hero.thai, register)}</p>
                  </div>
                </div>
                {ttsBtn(hero.translation)}
              </div>
              <div className="mt-3 flex justify-end">
                {saveBtn("sense-0", () => saveSense(0), t("common.saveAsVocab"))}
              </div>
            </CardContent>
          </Card>

          {/* ประโยคตัวอย่างของคำแปลหลัก — ย่อไว้ กดขยาย */}
          {hero.examples.length > 0 && (
            <div className="mt-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setExamplesOpen((o) => !o)}
                aria-expanded={examplesOpen}
                iconStart={<ChevronDownIcon size="sm" className={cn("transition-transform", examplesOpen && "rotate-180")} />}
              >
                {t("lookup.examples", { n: hero.examples.length })}
              </Button>
              {examplesOpen && (
                <div className="mt-2 flex flex-col gap-2">
                  {hero.examples.map((ex, eIdx) => (
                    <div key={eIdx}>{exampleCard(0, eIdx, ex)}</div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ความหมายอื่น (sense ที่เหลือ) — ย่อไว้ กดขยาย */}
          {otherSenses.length > 0 && (
            <div className="mt-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setOthersOpen((o) => !o)}
                aria-expanded={othersOpen}
                iconStart={<ChevronDownIcon size="sm" className={cn("transition-transform", othersOpen && "rotate-180")} />}
              >
                {t("lookup.otherSenses", { n: otherSenses.length })}
              </Button>
              {othersOpen && (
                <div className="mt-2 flex flex-col gap-2">
                  {otherSenses.map((sense, i) => {
                    const sIdx = i + 1
                    return (
                      // การ์ด sense — สูตร compact เดียวกับ VocabCard ของคลัง (bg-surface-card + hover ไล่ขอบ + กันการ์ดอ้วนล่าง)
                      <Card key={sIdx} className="transition-colors hover:border-border-default [--card-spacing:--spacing(3)]">
                        <CardContent className="p-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              {sense.contextNote && (
                                <p className="text-caption text-text-secondary italic mb-1 wrap-break-word">{sense.contextNote}</p>
                              )}
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="font-display text-heading-sm font-semibold text-text-primary wrap-break-word">{sense.translation}</p>
                                {sense.pos && (
                                  <span className="text-caption font-mono text-text-secondary bg-background-subtle px-1.5 py-0.5 rounded-control-md">{sense.pos}</span>
                                )}
                              </div>
                              {sense.reading && <p className="text-body-sm italic text-text-secondary mt-0.5 wrap-break-word">{sense.reading}</p>}
                              <p className="text-body-sm text-text-secondary mt-1 wrap-break-word">{applyThaiRegister(sense.thai, register)}</p>
                            </div>
                            {ttsBtn(sense.translation)}
                          </div>
                          <div className="mt-2 flex justify-end">
                            {saveBtn(`sense-${sIdx}`, () => saveSense(sIdx), t("common.saveAsVocab"))}
                          </div>
                          {sense.examples.length > 0 && (
                            <div className="mt-2 flex flex-col gap-2">
                              {sense.examples.map((ex, eIdx) => (
                                <div key={eIdx}>{exampleCard(sIdx, eIdx, ex)}</div>
                              ))}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      ) : status === "loading" ? (
        <p className="text-body-sm text-text-secondary flex items-center justify-center gap-2 py-6">
          <Spinner  /> {t("lookup.translating")} <span className="text-caption">{t("lookup.translatingTimeHint")}</span>
        </p>
      ) : status === "done" ? (
        // done แต่ senses ว่าง (coerceResult กรองทิ้งหมด) — เดิม render null เปล่าๆ เงียบๆ
        <div className="flex flex-col items-center gap-2 py-4">
          <p className="text-body-sm text-text-secondary text-center">
            {t("lookup.noResults")}
          </p>
          <Button type="button" variant="secondary" className="gap-1.5" onClick={handleLookup}>
            <LanguagesIcon size="sm" className="text-(--lang-accent)" /> {t("lookup.retry")}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
