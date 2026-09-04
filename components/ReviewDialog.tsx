"use client"

// โหมด "ทบทวน" — สร้างรอบ flashcard จากประโยค + คำศัพท์ของภาษาที่เลือก
// ระยะ: setup (เลือกขอบเขต ทั้งหมด/โปรด/คั่นหน้า) → session (พลิกการ์ด + ฝึกออกเสียง) → done (สรุป)
// นำคลังที่มีอยู่กลับมา "ใช้งาน" แทนที่จะอ่านผ่านๆ — เติมวงจร "ทบทวน/ฝึก" ที่เป็นเป้าหมายของแอป
// ขอบเขต "คั่นหน้า" เชื่อมกับ flag toReview ของการ์ด → ทบทวนได้ตามที่คั่นไว้จริง

import { useEffect, useState } from "react"
import { Volume2, ChevronLeft, ChevronRight, Eye, RotateCcw, GraduationCap, Star, Bookmark, Turtle } from "lucide-react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import SpeakButton, { SpeakResultContext, speakScoreMeta, SpeakDiff, type SpeakResult } from "@/components/SpeakButton"
import { useI18n } from "@/components/I18nProvider"
import { SLOW_SPEAK_RATE } from "@/lib/use-long-press"
import { cn } from "@/lib/utils"
import type { Sentence, Vocab } from "@/lib/types"

// การ์ดทบทวน 1 ใบ — รวมประโยค/คำศัพท์เป็นรูปแบบเดียวกัน
type ReviewCard = {
  id: string
  type: "sentence" | "vocab"
  cue: string // คำแปลไทย = คำใบ้
  target: string // ข้อความต้นฉบับที่จะได้ฝึกออกเสียง
  reading?: string
  hint?: string // ป้ายเล็ก (ประเภทคำ) — เฉพาะคำศัพท์
}

type Phase = "setup" | "session" | "done"
type Scope = "all" | "favorites" | "review"

type ReviewDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  langLabel?: string
  tts: string
  sentences: Sentence[]
  vocab: Vocab[]
  onSpeak: (text: string, opts?: { rate?: number }) => void
}

// สร้างสำรับจากคลังตามขอบเขตที่เลือก (all / favorites / review=toReview) แล้วสลับลำดับ (Fisher–Yates)
function buildDeck(sentences: Sentence[], vocab: Vocab[], scope: Scope): ReviewCard[] {
  const keep = (fav: boolean, rev: boolean) =>
    scope === "favorites" ? fav : scope === "review" ? rev : true
  const cards: ReviewCard[] = []
  for (const s of sentences) {
    if (!keep(s.favorite ?? false, s.toReview ?? false)) continue
    cards.push({ id: `s-${s.id}`, type: "sentence", cue: s.thai, target: s.sentence, reading: s.reading })
  }
  for (const v of vocab) {
    if (!keep(v.favorite ?? false, v.toReview ?? false)) continue
    cards.push({ id: `v-${v.id}`, type: "vocab", cue: v.thai, target: v.word, reading: v.reading, hint: v.pos || undefined })
  }
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return cards
}

export default function ReviewDialog({ open, onOpenChange, langLabel, tts, sentences, vocab, onSpeak }: ReviewDialogProps) {
  const { t } = useI18n()
  const [phase, setPhase] = useState<Phase>("setup")
  const [scope, setScope] = useState<Scope>("all")
  const [deck, setDeck] = useState<ReviewCard[]>([])
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  // ผลฝึกพูดของการ์ดปัจจุบัน — รับจาก SpeakButton ผ่าน context แล้ววาด inline ใน dialog
  // (แทน overlay ลอยข้างปุ่มที่เคยล้นขอบ dialog บนจอแคบ)
  const [speakResult, setSpeakResult] = useState<SpeakResult | null>(null)

  const totalAll = sentences.length + vocab.length
  const totalFav = sentences.filter((s) => s.favorite ?? false).length + vocab.filter((v) => v.favorite ?? false).length
  const totalReview = sentences.filter((s) => s.toReview ?? false).length + vocab.filter((v) => v.toReview ?? false).length
  const available = scope === "favorites" ? totalFav : scope === "review" ? totalReview : totalAll

  const scopeOptions: { id: Scope; label: string; icon: typeof Star; count: number; emptyHint: string }[] = [
    { id: "all", label: t("review.scopeAll"), icon: GraduationCap, count: totalAll, emptyHint: t("review.emptyAll") },
    { id: "favorites", label: t("review.scopeFavorites"), icon: Star, count: totalFav, emptyHint: t("review.emptyFavorites") },
    { id: "review", label: t("review.scopeReview"), icon: Bookmark, count: totalReview, emptyHint: t("review.emptyReview") },
  ]

  const start = () => {
    const d = buildDeck(sentences, vocab, scope)
    setDeck(d)
    setIndex(0)
    setRevealed(false)
    setSpeakResult(null)
    setPhase(d.length === 0 ? "setup" : "session")
  }

  const reset = () => {
    setPhase("setup")
    setDeck([])
    setIndex(0)
    setRevealed(false)
    setSpeakResult(null)
  }

  const goNext = () => {
    if (index + 1 >= deck.length) setPhase("done")
    else {
      setIndex((i) => i + 1)
      setRevealed(false)
      setSpeakResult(null)
    }
  }
  const goPrev = () => {
    if (index > 0) {
      setIndex((i) => i - 1)
      setRevealed(false)
      setSpeakResult(null)
    }
  }

  const card = deck[index]
  const progress = deck.length ? Math.round(((index + (revealed ? 1 : 0.5)) / deck.length) * 100) : 0
  const speakMeta = speakResult ? speakScoreMeta(speakResult.score, t) : null

  // คีย์ลัดระหว่าง session: Space = เฉลย (แล้วกดอีก = ถัดไป), ←→ = เปลี่ยนการ์ด — มือไม่ต้องออกจากคีย์บอร์ด
  // preventDefault ที่ keydown กัน Space ไปกดปุ่มที่กำลังโฟกัสอยู่ด้วย (ป้องกัน advance สองจังหวะ)
  // (ลำดับ hook คงที่ — effect คืน callback เดิมเมื่อ dependency ไม่เกี่ยว)
  useEffect(() => {
    if (!open || phase !== "session") return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return
      if (e.key === " ") {
        e.preventDefault()
        if (revealed) goNext()
        else setRevealed(true)
      } else if (e.key === "ArrowRight") {
        e.preventDefault()
        goNext()
      } else if (e.key === "ArrowLeft") {
        e.preventDefault()
        goPrev()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, phase, revealed, index, deck.length])

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset() // ปิดแล้ว → รีเซ็ตกลับ setup รอครั้งหน้า
        onOpenChange(o)
      }}
    >
      {/* เต็มจอบนมือถือ (เป็น "โหมดฝึก" ไม่ใช่ popup จิ๋ว — เหตุผลเดียวกับที่ article ย้ายออกจาก dialog)
          + กว้างขึ้นบน desktop (2xl) ให้การ์ด/ปุ่มอ่านสบาย */}
      <DialogContent className="max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:max-h-none max-sm:w-full max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:p-4 sm:max-w-2xl rounded-2xl max-w-[92vw]">

        {phase === "setup" && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-primary" />
              <DialogTitle className="text-lg font-bold">{t("review.titlePrefix")}{langLabel ? ` ${langLabel}` : ""}</DialogTitle>
            </div>
            <p className="text-sm text-muted-foreground -mt-2">
              {t("review.intro")}
            </p>

            {/* ขอบเขต: ทั้งหมด / โปรด / คั่นหน้า (toReview) */}
            <div className="grid grid-cols-3 gap-2">
              {scopeOptions.map((opt) => {
                const Icon = opt.icon
                const active = scope === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setScope(opt.id)}
                    aria-pressed={active}
                    className={cn(
                      "flex flex-col items-center gap-1 rounded-xl border p-3 transition-colors",
                      active ? "border-(--lang-accent-ink)/50 bg-(--lang-accent)/10" : "border-border/60 bg-muted/30 hover:bg-muted/60",
                    )}
                  >
                    <Icon className={cn("h-4 w-4", active ? "text-(--lang-accent-ink)" : "text-muted-foreground")} />
                    <span className={cn("text-xs font-semibold", active ? "text-foreground" : "text-muted-foreground")}>{opt.label}</span>
                    <span className="text-[11px] tabular-nums text-muted-foreground">{opt.count}</span>
                  </button>
                )
              })}
            </div>

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl border border-border/60 p-3">
                <p className="font-display text-3xl font-semibold tabular-nums">{sentences.length}</p>
                <p className="text-xs text-muted-foreground">{t("review.statSentences")}</p>
              </div>
              <div className="rounded-xl border border-border/60 p-3">
                <p className="font-display text-3xl font-semibold tabular-nums">{vocab.length}</p>
                <p className="text-xs text-muted-foreground">{t("review.statVocab")}</p>
              </div>
            </div>

            <Button className="w-full rounded-xl" onClick={start} disabled={available === 0}>
              {t("review.start", { n: available })}
            </Button>
            {available === 0 && (
              <p className="text-xs text-center text-muted-foreground -mt-2">
                {scopeOptions.find((o) => o.id === scope)?.emptyHint ?? t("review.emptyAll")}
              </p>
            )}
          </div>
        )}

        {phase === "session" && card && (
          <SpeakResultContext.Provider value={setSpeakResult}>
          <div className="flex flex-col gap-4 flex-1">
            {/* ชื่อ dialog ต้องมีตลอดทุก phase — session ใช้แบบซ่อน (sr-only) กัน dialog ไร้ชื่อกลางรอบ */}
            <DialogTitle className="sr-only">{t("review.sessionTitle", { lang: langLabel ? ` ${langLabel}` : "", n: index + 1, total: deck.length })}</DialogTitle>

            {/* ความคืบหน้า — เผื่อทางขวาไม่ให้แท่ง progress ไปทับปุ่มปิด (X) ที่ลอย absolute มุมบนขวา */}
            <div className="flex items-center gap-3 pr-8">
              <span className="text-xs font-semibold tabular-nums text-muted-foreground shrink-0">{index + 1}/{deck.length}</span>
              <div
                className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden"
                role="progressbar"
                aria-label={t("review.progressAria")}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
              >
                <div className="h-full rounded-full bg-(--lang-accent-ink) transition-all" style={{ width: `${progress}%` }} />
              </div>
            </div>

            {/* การ์ด — flex-1 ให้กินพื้นที่เหลือของ dialog เต็มจอ (มือถือ) และตัวใหญ่ขึ้นให้อ่านสบาย */}
            <div className="rounded-2xl border border-border/60 bg-muted/30 p-5 min-h-44 flex flex-1 flex-col items-center justify-center text-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {card.type === "sentence" ? t("review.cardTypeSentence") : t("review.cardTypeVocab")}
              </span>
              <p className="text-xl md:text-2xl font-bold text-foreground wrap-anywhere">{card.cue}</p>
              {revealed ? (
                <div className="mt-2 flex flex-col items-center gap-1">
                  <p className="font-display text-xl md:text-2xl font-semibold text-primary wrap-anywhere">{card.target}</p>
                  {card.reading && <p className="text-sm italic text-muted-foreground">{card.reading}</p>}
                  {card.hint && <span className="text-[11px] font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded-md">{card.hint}</span>}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground mt-1">{t("review.guessHint")}</p>
              )}
            </div>

            {/* เฉลย หรือ ปุ่มเสียงหลังเฉลย */}
            <div className="flex flex-col gap-2">
              {!revealed ? (
                <Button variant="secondary" className="w-full rounded-xl" onClick={() => setRevealed(true)}>
                  <Eye className="h-4 w-4" /> {t("review.reveal")}
                </Button>
              ) : (
                <div className="flex gap-2 items-stretch">
                  <Button variant="outline" className="flex-1 rounded-xl" onClick={() => onSpeak(card.target)}>
                    <Volume2 className="h-4 w-4" /> {t("common.listen")}
                  </Button>
                  {/* ฟังช้าแบบเห็นได้ — การ์ดใน list view มี gesture กดค้าง แต่ตรงนี้มีที่ให้ปุ่มจริง
                      (keyboard/touch เข้าถึงได้ ไม่ต้องรู้ gesture ลับ)
                      ใช้ไอคอนเต่าแทนตัวเลข "0.7×" — ตอนนี้ช้าแบบสัมพัทธ์กับความเร็วที่ผู้ใช้ตั้ง เลขตายตัวจะหลอก */}
                  <Button
                    variant="outline"
                    className="rounded-xl"
                    onClick={() => onSpeak(card.target, { rate: SLOW_SPEAK_RATE })}
                    aria-label={t("review.listenSlowAria")}
                    title={t("review.listenSlowAria")}
                  >
                    <Turtle className="h-4 w-4" />
                  </Button>
                  <div className="flex items-center justify-center px-1">
                    <SpeakButton target={card.target} lang={tts} />
                  </div>
                </div>
              )}

              {/* ผลฝึกพูดของการ์ดนี้ — รับจาก SpeakButton ผ่าน context วาด inline (ไม่มีปัญหาล้นขอบ) */}
              {speakResult && speakMeta && (
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3 text-center">
                  <span className={cn("inline-block text-xs font-semibold px-2 py-0.5 rounded-md", speakMeta.className)}>
                    {speakMeta.text} ({speakResult.score}%)
                  </span>
                  {speakResult.score < 100 && (
                    <p className="text-xs mt-1.5 leading-relaxed">
                      <SpeakDiff diff={speakResult.diff} />
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* ก่อนหน้า / ถัดไป */}
            <div className="flex gap-2">
              <Button variant="ghost" className="rounded-xl" onClick={goPrev} disabled={index === 0}>
                <ChevronLeft className="h-4 w-4" /> {t("review.prev")}
              </Button>
              <Button className="flex-1 rounded-xl" onClick={goNext}>
                {index + 1 >= deck.length ? t("review.finish") : t("review.next")} <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            {/* คีย์ลัดของ session — แสดงเฉพาะจอที่มีคีย์บอร์ดจริง (hidden บนจอเล็ก) */}
            <p className="hidden sm:block text-center text-[11px] text-muted-foreground">
              {t("review.kbdHint")}
            </p>
          </div>
          </SpeakResultContext.Provider>
        )}

        {phase === "done" && (
          <div className="flex flex-col items-center gap-4 text-center py-4">
            <div className="h-14 w-14 rounded-full bg-(--lang-accent)/15 flex items-center justify-center">
              <GraduationCap className="h-7 w-7 text-(--lang-accent-ink)" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold">{t("review.doneTitle")}</DialogTitle>
              <p className="text-sm text-muted-foreground">{t("review.doneDesc", { n: deck.length, lang: langLabel ?? "" })}</p>
            </div>
            <Button variant="outline" className="w-full rounded-xl" onClick={reset}>
              <RotateCcw className="h-4 w-4" /> {t("review.again")}
            </Button>
          </div>
        )}

      </DialogContent>
    </Dialog>
  )
}
