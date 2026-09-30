"use client"

// หน้า "ทบทวน" (/review?lang=ja) — สร้างรอบ flashcard จากประโยค + คำศัพท์ของภาษาใน URL
// ย้ายมาจาก ReviewDialog เต็มจอ — เป็น route ของตัวเองตาม pattern ของ /article เพื่อให้ปุ่ม back
// ของเบราว์เซอร์/มือถือปิดรอบทบทวนได้ตามธรรมชาติ และ bookmark/PWA เข้าตรงหน้าทบทวนรายวันได้
// ระยะ: setup (เลือกขอบเขต ทั้งหมด/โปรด/คั่นหน้า/ค้างวันนี้) → session (พลิกการ์ด → ให้คะแนน → ฝึกออกเสียง) → done (สรุป+บันทึก)
// นำคลังที่มีอยู่กลับมา "ใช้งาน" แทนที่จะอ่านผ่านๆ — เติมวงจร "ทบทวน/ฝึก" ที่เป็นเป้าหมายของแอป
// ขอบเขต "คั่นหน้า" เชื่อมกับ flag toReview ของการ์ด → ทบทวนได้ตามที่คั่นไว้จริง
// ขอบเขต "ค้างวันนี้" = การ์ดที่ตัวจัดตาราง SRS นัดเจอวันนี้ + การ์ดใหม่ไม่เกิน cap ที่ตั้งไว้ (กันการ์ดใหม่ท่วม)
//
// คลัง + ปูมทบทวนมาจาก server component (app/review/page.tsx) ส่วน settings ที่ผู้เรียนตั้ง (register/
// newPerDay/dailyGoal/ความเร็วเสียง) หาเองผ่าน hook ของ lib/ — ไม่ต้องส่งผ่าน props จากหน้าคลังเหมือนสมัยเป็น dialog

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Volume2, ChevronLeft, ChevronRight, Eye, RotateCcw, GraduationCap, Star, Bookmark, CalendarClock, Turtle, Keyboard, Headphones, Signal, Flame, ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import ThemeToggle from "@/components/shared/ThemeToggle"
import LanguageToggle from "@/components/shared/LanguageToggle"
import SpeakButton, { SpeakResultContext, speakScoreMeta, SpeakDiff, type SpeakResult } from "@/components/speak/SpeakButton"
import ReviewGradeBar from "@/components/review/ReviewGradeBar"
import ReviewTypingPanel from "@/components/review/ReviewTypingPanel"
import { useI18n } from "@/components/shared/I18nProvider"
import { SLOW_SPEAK_RATE } from "@/lib/use-long-press"
import { splitByDue } from "@/lib/srs"
import { LEVELS } from "@/lib/level"
import { computeStreak, type ReviewLogEntry } from "@/lib/streak"
import { todayBangkok } from "@/lib/article"
import { applyThaiRegister } from "@/lib/thai-register"
import { LANG_BY_CODE } from "@/lib/languages"
import { normalizeLangData } from "@/lib/data"
import { useSpeak } from "@/lib/use-speech"
import { useSpeechRate } from "@/lib/use-speech-rate"
import { useThaiRegister } from "@/lib/use-thai-register"
import { useNewPerDay, useDailyGoal } from "@/lib/use-review-settings"
import { useReviewGrades } from "@/lib/use-review-queue"
import { cn } from "@/lib/utils"
import type { Grade, Level, ReviewGradeInput, Sentence, Vocab, LangData } from "@/lib/types"

// การ์ดทบทวน 1 ใบ — รวมประโยค/คำศัพท์เป็นรูปแบบเดียวกัน
type ReviewCard = {
  id: string // "s-<id>" / "v-<id>" — key เฉพาะภายใน deck
  itemId: string // id จริงของรายการในคลัง — ใช้ตอนส่งคะแนน (ReviewGradeInput.id)
  type: "sentence" | "vocab"
  cue: string // คำแปลไทย = คำใบ้
  target: string // ข้อความต้นฉบับที่จะได้ฝึกออกเสียง
  reading?: string
  hint?: string // ป้ายเล็ก (ประเภทคำ) — เฉพาะคำศัพท์
}

type Phase = "setup" | "session" | "done"
type Scope = "all" | "favorites" | "review" | "due"
// รูปแบบการฝึก: flip = พลิกการ์ดแบบเดิม, typing = พิมพ์จากความจำแล้วตรวจ (retrieval practice)
type Mode = "flip" | "typing"

type SaveStatus = "idle" | "saving" | "saved" | "queued" | "error"

type ReviewSessionProps = {
  lang: string
  corpus: LangData // คลังของภาษานี้จาก server — normalize ต่ออีกหนึ่งรอบตรงนี้
  // ประวัติทบทวนรายวันจาก server + เป้าทบทวนต่อวัน — ใช้ใน done-screen (streak + "วันนี้ x/y")
  reviewLog: ReviewLogEntry[]
  // DB ล่มตอน render — โชว์การ์ด error + ลองใหม่ แทน setup screen หลอน ๆ (คู่หูกับ seedFailed ของหน้าคลัง)
  loadFailed?: boolean
}

// สร้างสำรับจากคลังตามขอบเขตที่เลือก แล้วสลับลำดับ (Fisher–Yates)
// scope "due" = การ์ดที่ถึงกำหนด (dueAt ผ่านมาแล้ว) + การ์ดใหม่สุ่มไม่เกิน cap —
// ใช้ splitByDue ของ lib/srs.ts ให้เกณฑ์ due เดียวกับ badge บน toolbar
// cue (คำแปลไทย) แปลงตามรูปผู้พูดที่ผู้ใช้เลือก — การ์ดกลายเป็นตัวอย่างที่ผู้เรียนใช้ได้จริง
function buildDeck(sentences: Sentence[], vocab: Vocab[], scope: Scope, newPerDay: number, register: ReturnType<typeof useThaiRegister>[0]): ReviewCard[] {
  const cards: ReviewCard[] = []
  const pushSentence = (s: Sentence) => cards.push({ id: `s-${s.id}`, itemId: s.id, type: "sentence", cue: applyThaiRegister(s.thai, register), target: s.sentence, reading: s.reading })
  const pushVocab = (v: Vocab) => cards.push({ id: `v-${v.id}`, itemId: v.id, type: "vocab", cue: applyThaiRegister(v.thai, register), target: v.word, reading: v.reading, hint: v.pos || undefined })

  if (scope === "due") {
    const split = splitByDue({ sentences, vocab })
    // การ์ดค้างทบทวนทั้งหมด + การ์ดใหม่แบบสุ่ม (สับก่อนตัด) ตาม cap
    const newPool = [...split.newSentences, ...split.newVocab]
    for (let i = newPool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[newPool[i], newPool[j]] = [newPool[j], newPool[i]]
    }
    split.dueSentences.forEach(pushSentence)
    split.dueVocab.forEach(pushVocab)
    for (const item of newPool.slice(0, newPerDay)) {
      if ("sentence" in item) pushSentence(item)
      else pushVocab(item)
    }
  } else {
    const keep = (fav: boolean, rev: boolean) =>
      scope === "favorites" ? fav : scope === "review" ? rev : true
    for (const s of sentences) {
      if (!keep(s.favorite ?? false, s.toReview ?? false)) continue
      pushSentence(s)
    }
    for (const v of vocab) {
      if (!keep(v.favorite ?? false, v.toReview ?? false)) continue
      pushVocab(v)
    }
  }

  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return cards
}

export default function ReviewSession({ lang, corpus, reviewLog, loadFailed }: ReviewSessionProps) {
  const { t } = useI18n()
  const router = useRouter()
  const langMeta = LANG_BY_CODE[lang]
  const langLabel = langMeta?.label
  const tts = langMeta?.tts ?? "en-US"

  // ---- settings ทบทวนหาเองจาก hook (localStorage — sync กับแผง ⚙ ผ่าน storage event ของ useLocalStorage) ----
  const [speechRate] = useSpeechRate()
  const onSpeak = useSpeak(lang, speechRate)
  // cap การ์ดใหม่ของ scope "ค้างวันนี้" + เป้าทบทวนต่อวัน (done-screen)
  const [newPerDay] = useNewPerDay()
  const [dailyGoal] = useDailyGoal()
  // รูปผู้พูดของคำใบ้ไทย (คำแปล) — แปลงตอนสร้างการ์ดเท่านั้น
  const [register] = useThaiRegister()
  // ส่งคะแนนทั้ง session ก้อนเดียวตอนจบ + flush คิวที่ค้างจากตอนออฟไลน์ (lib/use-review-queue.ts)
  // refresh = router.refresh — revalidatePath('/review') ใน action ทำให้ prop คลัง/ปูมไหลมาใหม่
  const { submitGrades } = useReviewGrades(async () => { router.refresh() }, t)

  // สี accent ของภาษา (gimmick "Atelier") — หน้าคลังฉีดตอนสลับภาษา หน้านี้ฉีดครั้งเดียวตอนเปิด
  useEffect(() => {
    const accent = langMeta?.accent
    if (accent) document.documentElement.style.setProperty("--lang-accent", accent)
  }, [langMeta])

  const [phase, setPhase] = useState<Phase>("setup")
  const [scope, setScope] = useState<Scope>("all")
  // รูปแบบการฝึก + ตัวเลือกฟังเป็นคำใบ้ + กรองระดับ — คงไว้ตลอดการเข้าหน้า (ไม่ reset ตอนจบรอบ)
  const [mode, setMode] = useState<Mode>("flip")
  const [listening, setListening] = useState(false)
  const [levelFilter, setLevelFilter] = useState<Level | null>(null)
  const [deck, setDeck] = useState<ReviewCard[]>([])
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  // ผลฝึกพูดของการ์ดปัจจุบัน — รับจาก SpeakButton ผ่าน context แล้ววาด inline (ไม่ล้นขอบจอแคบ)
  const [speakResult, setSpeakResult] = useState<SpeakResult | null>(null)
  // คะแนนที่เก็บระหว่าง session — ยังไม่ส่งไหน เก็บสะสมแล้วยิงก้อนเดียวตอนจบ
  const [grades, setGrades] = useState<ReviewGradeInput[]>([])
  // สถานะการส่งคะแนน + จำนวนการ์ดใหม่ของรอบนี้ (นับตอนกดส่ง — หลัง refresh ข้อมูล srs เปลี่ยนแล้ว)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle")
  const [doneNewCount, setDoneNewCount] = useState<number | null>(null)

  // streak + เป้าประจำวัน (done-screen) — snapshot ปูม "วันนี้" ตอนเปิดหน้าเท่านั้น:
  // คะแนนส่งตอนจบ session → refresh จาก server อาจไหลมาระหว่างอยู่หน้านี้ ถ้าอ่าน reviewLog สดตลอด
  // จะนับซ้ำกับ sessionReviewed (snapshot ณ เปิด = ไม่มีทางมีของรอบนี้อยู่แล้ว)
  const [todayBase] = useState(() =>
    reviewLog.filter((l) => l.date === todayBangkok()).reduce((n, l) => n + l.reviewCount, 0),
  )
  const [sessionReviewed, setSessionReviewed] = useState(0)

  // ข้อมูลของภาษานี้ — normalize เติม field ใหม่ (favorite/tags/createdAt) ให้ครบเหมือนชั้น vault ของหน้าคลัง
  const current = useMemo(() => normalizeLangData(corpus), [corpus])
  const sentences = current.sentences
  const vocab = current.vocab

  // กรองระดับก่อนทุกการนับ/สร้าง deck — ใช้กับทุก scope (ทบทวน "ของง่ายก่อน" ได้ทั้ง due/ทั้งหมด/โปรด)
  // รายการที่ยังไม่ระบุระดับตกเมื่อเลือก 1/2/3 — เจตนา: "เฉพาะระดับนี้" (null = ทุกระดับรวมที่ไม่ระบุ)
  const hasLevels = sentences.some((s) => s.level !== undefined) || vocab.some((v) => v.level !== undefined)
  const fSentences = levelFilter === null ? sentences : sentences.filter((s) => s.level === levelFilter)
  const fVocab = levelFilter === null ? vocab : vocab.filter((v) => v.level === levelFilter)

  const totalAll = fSentences.length + fVocab.length
  const totalFav = fSentences.filter((s) => s.favorite ?? false).length + fVocab.filter((v) => v.favorite ?? false).length
  const totalReview = fSentences.filter((s) => s.toReview ?? false).length + fVocab.filter((v) => v.toReview ?? false).length
  // นับ due สดตอน render (pure — เกณฑ์เดียวกับ badge บน toolbar) — "now" ใหม่ทุก render ไม่ cache ข้ามวัน
  const dueSplit = phase !== "done" ? splitByDue({ sentences: fSentences, vocab: fVocab }) : null
  const dueCount = dueSplit ? dueSplit.dueSentences.length + dueSplit.dueVocab.length : 0
  const totalDue = dueCount + Math.min(fSentences.filter((s) => !s.srs).length + fVocab.filter((v) => !v.srs).length, newPerDay)

  const available = scope === "favorites" ? totalFav : scope === "review" ? totalReview : scope === "due" ? totalDue : totalAll

  const scopeOptions: { id: Scope; label: string; icon: typeof Star; count: number; emptyHint: string }[] = [
    { id: "due", label: t("review.scopeDue"), icon: CalendarClock, count: totalDue, emptyHint: t("review.emptyDue") },
    { id: "all", label: t("review.scopeAll"), icon: GraduationCap, count: totalAll, emptyHint: t("review.emptyAll") },
    { id: "favorites", label: t("review.scopeFavorites"), icon: Star, count: totalFav, emptyHint: t("review.emptyFavorites") },
    { id: "review", label: t("review.scopeReview"), icon: Bookmark, count: totalReview, emptyHint: t("review.emptyReview") },
  ]

  const resetTransient = () => {
    setIndex(0)
    setRevealed(false)
    setSpeakResult(null)
    setGrades([])
    setSaveStatus("idle")
    setDoneNewCount(null)
  }

  const start = () => {
    const d = buildDeck(fSentences, fVocab, scope, newPerDay, register)
    setDeck(d)
    resetTransient()
    setPhase(d.length === 0 ? "setup" : "session")
  }

  const reset = () => {
    setPhase("setup")
    setDeck([])
    resetTransient()
  }

  // ส่งคะแนนก้อนเดียวตอนจบ session — นับ "การ์ดใหม่" จากคลังก่อน refresh (สถานะ srs เดิม)
  const submit = async (list: ReviewGradeInput[]) => {
    if (list.length === 0) {
      setSaveStatus("saved")
      return
    }
    // นับเป็น "ทบทวนแล้ววันนี้" ทันที ไม่รอผลส่ง — ออฟไลน์คิวไว้ก็ยังทำไปจริง (streak เป็นความจริงฝั่งผู้เรียน)
    setSessionReviewed((n) => n + list.length)
    const newCount = list.filter((g) => {
      const item = g.kind === "sentence" ? sentences.find((s) => s.id === g.id) : vocab.find((v) => v.id === g.id)
      return item !== undefined && !item.srs
    }).length
    setDoneNewCount(newCount)
    setSaveStatus("saving")
    setSaveStatus(await submitGrades(lang, list))
  }

  const goNext = () => {
    if (index + 1 >= deck.length) {
      setPhase("done")
      void submit(grades)
    } else {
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

  // ให้คะแนนการ์ดที่เห็นเฉลยแล้ว → บันทึกคะแนน (ทับของเดิมถอยกลับมาเกรดซ้ำ) แล้วไปการ์ดถัดไป
  // ถ้าเป็นใบสุดท้าย → จบ session + ส่งคะแนนทันที (ไม่ต้องรอกดปุ่มอะไรเพิ่ม)
  const handleGrade = (rating: Grade) => {
    const card = deck[index]
    if (!card) return
    const next = [
      ...grades.filter((g) => !(g.kind === card.type && g.id === card.itemId)),
      { kind: card.type, id: card.itemId, rating },
    ]
    setGrades(next)
    if (index + 1 >= deck.length) {
      setPhase("done")
      void submit(next)
    } else {
      setIndex(index + 1)
      setRevealed(false)
      setSpeakResult(null)
    }
  }

  const card = deck[index]
  const progress = deck.length ? Math.round(((index + (revealed ? 1 : 0.5)) / deck.length) * 100) : 0
  const speakMeta = speakResult ? speakScoreMeta(speakResult.score, t) : null

  // streak ของ done-screen — แทนแถวของวันนี้ด้วย "ฐานตอนเปิดหน้า + ที่ทำในรอบนี้" กันนับซ้ำ
  // (server ยังไม่รู้รอบนี้ระหว่าง refresh ไหลมา และ computeStreak รวมซ้ำต่อวันให้เองถ้ามีหลายแถว)
  const todayStr = todayBangkok()
  const streakInfo = computeStreak(
    [...reviewLog.filter((l) => l.date !== todayStr), { date: todayStr, reviewCount: todayBase + sessionReviewed }],
    todayStr,
    dailyGoal,
  )

  // คีย์ลัดระหว่าง session: Space = เฉลย (แล้วกดอีก = ข้ามไปถัดไป), ←→ = เปลี่ยนการ์ด, 1–4 = ให้คะแนนหลังเฉลย
  // มือไม่ต้องออกจากคีย์บอร์ด — preventDefault ที่ keydown กัน Space ไปกดปุ่มที่กำลังโฟกัสอยู่ด้วย
  useEffect(() => {
    if (loadFailed || phase !== "session") return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return
      if (e.key === " " || (revealed && e.key === "Enter")) {
        e.preventDefault()
        if (revealed) goNext()
        else setRevealed(true)
      } else if (e.key === "ArrowRight") {
        e.preventDefault()
        goNext()
      } else if (e.key === "ArrowLeft") {
        e.preventDefault()
        goPrev()
      } else if (revealed && (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4")) {
        e.preventDefault()
        handleGrade(Number(e.key) as Grade)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, revealed, index, deck.length, grades])

  // นโยบายเสียงอัตโนมัติของการ์ด: โหมดฟัง = เล่นตอนเข้าการ์ด (คำใบ้คือเสียง), โหมดพลิก = เล่นตอนเฉลย
  // (เข้าการ์ดเงียบให้คิดก่อน กดเฉลย = ได้ยินเฉลยทันที; โหมดพิมพ์ไม่เล่น — ต้องดึงคำจากความจำเอง)
  // onSpeak ไม่อยู่ใน deps แบบชัด เพื่อไม่ให้เล่นซ้ำเมื่อ rate เปลี่ยนกลางรอบ — ไปทางเดียว: เข้าการ์ด/เฉลยใหม่ = เล่นใหม่
  useEffect(() => {
    if (loadFailed || phase !== "session") return
    const c = deck[index]
    if (!c) return
    if (listening) {
      // !revealed กันเล่นซ้ำตอนกดเฉลย — โหมดฟังเฉลยเป็น "ข้อความ" ที่เห็น ไม่ต้องได้ยินซ้ำ
      if (!revealed) onSpeak(c.target)
    } else if (mode === "flip" && revealed) {
      onSpeak(c.target)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, listening, mode, revealed, index, deck])

  // header ดำ sticky สไตล์เดียวกับหน้าคลัง/บทความ — กลับคลัง + ชื่อหน้า + ธีม
  const chrome = (
    <header className="sticky top-0 z-40 bg-zinc-900 text-zinc-100 border-b border-black/40">
      <div className="w-full px-4 md:px-8 lg:px-12 flex items-center gap-2 sm:gap-3 h-14">
        <Link
          href="/"
          title={t("review.backAria")}
          aria-label={t("review.backAria")}
          className="inline-flex h-9 items-center gap-1.5 rounded-md text-zinc-300 hover:bg-white/10 hover:text-white transition-colors px-2.5 sm:px-3"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline text-xs font-medium">{t("review.backLabel")}</span>
        </Link>
        <h1 className="font-display text-lg font-bold tracking-tight text-white truncate">
          {t("review.titlePrefix")}{langLabel ? ` ${langLabel}` : ""}
        </h1>
        <div className="flex-1" />
        <ThemeToggle />
        <LanguageToggle />
      </div>
    </header>
  )

  // DB ล่มตอน render — การ์ด error + ลองใหม่ (วางหลัง hooks ทั้งหมด ลำดับ hook ไม่เปลี่ยน)
  if (loadFailed) {
    return (
      <div className="relative min-h-screen bg-background text-foreground">
        <div aria-hidden className="grid-paper pointer-events-none fixed inset-0 z-0" />
        {chrome}
        <main className="relative z-10 min-h-[calc(100dvh-3.5rem)] flex items-center justify-center p-4">
          <div className="text-center max-w-sm rounded-2xl border border-dashed border-destructive/40 px-6 py-10">
            <p className="text-sm font-semibold">{t("vault.seedFailedTitle")}</p>
            <p className="mt-1.5 text-xs text-muted-foreground">{t("vault.seedFailedDesc")}</p>
            <button type="button" onClick={() => window.location.reload()} className="mt-4 text-sm font-medium text-primary hover:underline">
              {t("common.retry")}
            </button>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      {/* พื้นหลังกริดกราฟจางๆ (grid pattern โทนหมึก) — เดียวกับหน้าหลัก */}
      <div aria-hidden className="grid-paper pointer-events-none fixed inset-0 z-0" />

      {chrome}

      {/* min-h ตามจอเต็มลบ header — ให้ session/done กางการ์ดเต็มความสูงที่เหลือเหมือนสมัยเป็น dialog เต็มจอ */}
      <main className="relative z-10 mx-auto w-full max-w-2xl px-4 md:px-6 py-4 sm:py-6 flex flex-col min-h-[calc(100dvh-3.5rem)]">

        {phase === "setup" && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              {t("review.intro")}
            </p>

            {/* ขอบเขต: ค้างวันนี้ (SRS) / ทั้งหมด / โปรด / คั่นหน้า (toReview) — 4 ปุ่ม 2 แถวบนจอแคบ */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                      active ? "border-(--lang-accent-ink)/50 bg-(--lang-accent)/10" : "border-foreground/25 dark:border-white/15 bg-muted/30 hover:bg-muted/60",
                    )}
                  >
                    <Icon className={cn("h-4 w-4", active ? "text-(--lang-accent-ink)" : "text-muted-foreground")} />
                    <span className={cn("text-xs font-semibold", active ? "text-foreground" : "text-muted-foreground")}>{opt.label}</span>
                    <span className="text-[11px] tabular-nums text-muted-foreground">{opt.count}</span>
                  </button>
                )
              })}
            </div>
            {/* อธิบายกติกาของ scope "ค้างวันนี้" เฉพาะตอนเลือกอยู่ — เพิ่งเจอระบบใหม่ ผู้เรียนยังไม่รู้ว่า cap มาจากไหน */}
            {scope === "due" && (
              <p className="text-xs text-muted-foreground -mt-2">{t("review.dueHint", { n: newPerDay })}</p>
            )}

            {/* รูปแบบการฝึก — แกนต่างจากขอบเขต: scope = เรียน "อะไร", mode = ฝึก "แบบไหน"
                flip = พลิกการ์ดเดิม, typing = พิมพ์จากความจำแล้วตรวจ (active production) */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode("flip")}
                aria-pressed={mode === "flip"}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border p-3 transition-colors",
                  mode === "flip" ? "border-(--lang-accent-ink)/50 bg-(--lang-accent)/10" : "border-foreground/25 dark:border-white/15 bg-muted/30 hover:bg-muted/60",
                )}
              >
                <Eye className={cn("h-4 w-4", mode === "flip" ? "text-(--lang-accent-ink)" : "text-muted-foreground")} />
                <span className={cn("text-xs font-semibold", mode === "flip" ? "text-foreground" : "text-muted-foreground")}>{t("review.modeFlip")}</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("typing")}
                aria-pressed={mode === "typing"}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border p-3 transition-colors",
                  mode === "typing" ? "border-(--lang-accent-ink)/50 bg-(--lang-accent)/10" : "border-foreground/25 dark:border-white/15 bg-muted/30 hover:bg-muted/60",
                )}
              >
                <Keyboard className={cn("h-4 w-4", mode === "typing" ? "text-(--lang-accent-ink)" : "text-muted-foreground")} />
                <span className={cn("text-xs font-semibold", mode === "typing" ? "text-foreground" : "text-muted-foreground")}>{t("review.modeTyping")}</span>
              </button>
            </div>
            {/* ฟังเป็นคำใบ้ — ซ่อนคำแปล เล่นเสียงให้ฟังแทน (dictation เมื่อเปิดคู่กับโหมดพิมพ์) */}
            <button
              type="button"
              onClick={() => setListening((v) => !v)}
              aria-pressed={listening}
              className={cn(
                "flex items-center gap-2 rounded-xl border p-3 text-left transition-colors",
                listening ? "border-(--lang-accent-ink)/50 bg-(--lang-accent)/10" : "border-foreground/25 dark:border-white/15 bg-muted/30 hover:bg-muted/60",
              )}
            >
              <Headphones className={cn("h-4 w-4 shrink-0", listening ? "text-(--lang-accent-ink)" : "text-muted-foreground")} />
              <span className={cn("text-xs font-semibold flex-1", listening ? "text-foreground" : "text-muted-foreground")}>{t("review.listeningToggle")}</span>
            </button>

            {/* กรองระดับความยาก — โผล่เฉพาะภาษาที่คลังมีข้อมูลระดับ: ตอบ "เริ่มจากของง่ายได้ไหม"
                ใช้ร่วมกับทุกขอบเขต (เช่น การ์ดค้างวันนี้ × ระดับ 1) */}
            {hasLevels && (
              <div className="flex items-center gap-1.5" role="group" aria-label={t("filters.levelLabel")}>
                <Signal className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <button
                  type="button"
                  onClick={() => setLevelFilter(null)}
                  aria-pressed={levelFilter === null}
                  className={cn(
                    "h-8 flex-1 rounded-lg border text-xs font-medium transition-colors",
                    levelFilter === null ? "border-(--lang-accent-ink)/50 bg-(--lang-accent)/10 text-foreground" : "border-foreground/25 dark:border-white/15 bg-muted/30 text-muted-foreground hover:bg-muted/60",
                  )}
                >
                  {t("filters.levelAll")}
                </button>
                {LEVELS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setLevelFilter(levelFilter === n ? null : n)}
                    aria-pressed={levelFilter === n}
                    title={t("filters.levelN", { n })}
                    className={cn(
                      "h-8 flex-1 rounded-lg border text-xs font-semibold tabular-nums transition-colors",
                      levelFilter === n ? "border-(--lang-accent-ink)/50 bg-(--lang-accent)/10 text-foreground" : "border-foreground/25 dark:border-white/15 bg-muted/30 text-muted-foreground hover:bg-muted/60",
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl border border-foreground/25 dark:border-white/15 p-3">
                <p className="font-display text-3xl font-semibold tabular-nums">{fSentences.length}</p>
                <p className="text-xs text-muted-foreground">{t("review.statSentences")}</p>
              </div>
              <div className="rounded-xl border border-foreground/25 dark:border-white/15 p-3">
                <p className="font-display text-3xl font-semibold tabular-nums">{fVocab.length}</p>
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
            {/* ความคืบหน้า */}
            <div className="flex items-center gap-3">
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

            {/* การ์ด — flex-1 ให้กินพื้นที่เหลือของจอ และตัวใหญ่ขึ้นให้อ่านสบาย (Card spacing 5/8 = p-5 sm:p-8 เดิม)
                โหมดฟัง: คำใบ้คือเสียง (เล่นอัตโนมัติตอนเข้าการ์ด — effect ด้านบน) แทนคำแปล
                โหมดพิมพ์: แผงพิมพ์+ตรวจ (ReviewTypingPanel) แทนการเฉลยแบบอ่านผ่าน */}
            <Card className="min-h-44 flex-1 text-center [--card-spacing:--spacing(5)] sm:[--card-spacing:--spacing(8)]">
              <CardContent className="flex w-full flex-1 flex-col items-center justify-center gap-2 sm:gap-3">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {card.type === "sentence" ? t("review.cardTypeSentence") : t("review.cardTypeVocab")}
                </span>
                {listening ? (
                  <Button
                    variant="outline"
                    className="rounded-full h-12 px-6 gap-2 text-sm"
                    onClick={() => onSpeak(card.target)}
                    aria-label={t("review.replayAria")}
                    title={t("review.replayAria")}
                  >
                    <Volume2 className="h-5 w-5" /> {t("common.listen")}
                  </Button>
                ) : (
                  <p className="text-xl sm:text-2xl md:text-3xl lg:text-4xl font-bold text-foreground wrap-anywhere">{card.cue}</p>
                )}
                {mode === "typing" ? (
                  <ReviewTypingPanel
                    key={card.id}
                    target={card.target}
                    reading={card.reading}
                    checked={revealed}
                    onCheck={() => setRevealed(true)}
                  />
                ) : revealed ? (
                  <div className="mt-2 flex flex-col items-center gap-1">
                    <p className="font-display text-xl sm:text-2xl md:text-3xl lg:text-4xl font-semibold text-primary wrap-anywhere">{card.target}</p>
                    {card.reading && <p className="text-sm italic text-muted-foreground">{card.reading}</p>}
                    {card.hint && <span className="text-[11px] font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded-md">{card.hint}</span>}
                    {/* ปุ่มเสียงกระทัดรัดในการ์ด — เฉลยแล้วเสียงเล่นอัตโนมัติแล้ว ปุ่มนี้ไว้ฟังซ้ำ/ฟังช้า/ฝึกพูดด้วยแตะเดียว
                        (วางในการ์ดไม่กินแถวใต้การ์ด — จอเต็มจอต้องสะอาด ให้พื้นที่สมองอยู่กับคำเฉลย; 40px กันพลาดนิ้วบนมือถือ) */}
                    <div className="mt-3 flex items-center justify-center gap-2">
                      <Button
                        variant="outline"
                        size="icon-lg"
                        className="rounded-full"
                        onClick={() => onSpeak(card.target)}
                        aria-label={t("common.listen")}
                        title={t("common.listen")}
                      >
                        <Volume2 className="h-5 w-5" />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon-lg"
                        className="rounded-full"
                        onClick={() => onSpeak(card.target, { rate: SLOW_SPEAK_RATE })}
                        aria-label={t("review.listenSlowAria")}
                        title={t("review.listenSlowAria")}
                      >
                        <Turtle className="h-5 w-5" />
                      </Button>
                      <SpeakButton target={card.target} lang={tts} buttonClassName="h-10 w-10" />
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground mt-1">{t("review.guessHint")}</p>
                )}
              </CardContent>
            </Card>

            {/* ใต้การ์ด (โหมดพลิก ก่อนเฉลย) = ปุ่มเฉลยเต็มกว้าง — จุดเดียวที่นิ้ว/สายตาหา "ทำอะไรต่อ" เจอแน่นอน
                (โหมดพิมพ์: ปุ่ม "ตรวจ" อยู่ใน ReviewTypingPanel แล้ว; หลังเฉลย ปุ่มเสียงอยู่ในการ์ด) */}
            {mode === "flip" && !revealed && (
              <Button variant="secondary" className="w-full rounded-xl" onClick={() => setRevealed(true)}>
                <Eye className="h-4 w-4" /> {t("review.reveal")}
              </Button>
            )}

            {/* ผลฝึกพูดของการ์ดนี้ — รับจาก SpeakButton ผ่าน context วาด inline (ไม่มีปัญหาล้นขอบ) */}
            {mode === "flip" && speakResult && speakMeta && (
              <div className="rounded-xl border border-foreground/25 dark:border-white/15 bg-muted/30 p-3 text-center">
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

            {/* ก่อนหน้า + (แถบให้คะแนนหลังเฉลย | ปุ่มถัดไปก่อนเฉลย)
                ข้ามโดยไม่ให้คะแนนยังทำได้ (Space/→ หรือปุ่มถัดไปไม่โผล่ตอนเฉลยแล้ว — ใช้ Space) */}
            <div className="flex gap-2 items-stretch">
              <Button variant="ghost" className="rounded-xl self-stretch" onClick={goPrev} disabled={index === 0}>
                <ChevronLeft className="h-4 w-4" /> {t("review.prev")}
              </Button>
              {revealed ? (
                <ReviewGradeBar className="flex-1" onGrade={handleGrade} />
              ) : (
                <Button className="flex-1 rounded-xl" onClick={goNext}>
                  {index + 1 >= deck.length ? t("review.finish") : t("review.next")} <ChevronRight className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
          </SpeakResultContext.Provider>
        )}

        {phase === "done" && (
          // กึ่งกลางแนวตั้งในจอเต็ม — จบรอบแล้วให้สรุป "ลอย" ตรงกลาง ไม่เกาะบนสุด (จอเตี้ยเกิน = เลื่อนได้ตาม flow เดิม)
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center py-4">
            <div className="h-14 w-14 rounded-full bg-(--lang-accent)/15 flex items-center justify-center">
              <GraduationCap className="h-7 w-7 text-(--lang-accent-ink)" />
            </div>
            <div>
              <p className="text-lg font-bold">{t("review.doneTitle")}</p>
              <p className="text-sm text-muted-foreground">{t("review.doneDesc", { n: deck.length, lang: langLabel ?? "" })}</p>
            </div>

            {/* สรุปคะแนนของรอบนี้ — เห็นว่าจำได้/ลืมกี่ใบ ไม่ใช่แค่ "ผ่านไป n ใบ" */}
            {grades.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5 text-xs">
                <span className="px-2 py-0.5 rounded-md bg-red-500/10 text-red-700 dark:text-red-400">{t("review.gradeAgain")} {grades.filter((g) => g.rating === 1).length}</span>
                <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400">{t("review.gradeHard")} {grades.filter((g) => g.rating === 2).length}</span>
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">{t("review.gradeGood")} {grades.filter((g) => g.rating === 3).length}</span>
                <span className="px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-700 dark:text-sky-400">{t("review.gradeEasy")} {grades.filter((g) => g.rating === 4).length}</span>
                {doneNewCount !== null && doneNewCount > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-muted text-muted-foreground">{t("review.statNew", { n: doneNewCount })}</span>
                )}
              </div>
            )}

            {/* streak + เป้าประจำวัน — แรงจูงใจเบาๆ เห็นความสม่ำเสมอ (ไม่มี badge/แจ้งเตือน) */}
            <div className="flex flex-wrap justify-center gap-1.5 text-xs">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-500/10 text-orange-700 dark:text-orange-400">
                <Flame className="h-3 w-3" /> {t("review.streakDays", { n: streakInfo.streak })}
              </span>
              <span
                className={cn(
                  "px-2 py-0.5 rounded-md",
                  streakInfo.goalMet
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {streakInfo.goalMet
                  ? t("review.goalMet")
                  : t("review.todayProgress", { done: streakInfo.todayCount, goal: dailyGoal })}
              </span>
            </div>

            {/* สถานะการส่งคะแนน — ออฟไลน์ก็ถือว่าเก็บสำเร็จ (คิวไว้ในเครื่องแล้ว) */}
            {saveStatus === "saving" && <p className="text-xs text-muted-foreground">{t("review.doneSaving")}</p>}
            {saveStatus === "saved" && <p className="text-xs text-emerald-600 dark:text-emerald-400">{t("review.doneSaved")}</p>}
            {saveStatus === "queued" && <p className="text-xs text-amber-700 dark:text-amber-400">{t("review.doneQueued")}</p>}
            {saveStatus === "error" && <p className="text-xs text-red-600 dark:text-red-400">{t("review.doneSaveError")}</p>}

            <Button variant="outline" className="w-full rounded-xl" onClick={reset}>
              <RotateCcw className="h-4 w-4" /> {t("review.again")}
            </Button>
          </div>
        )}

      </main>
    </div>
  )
}
