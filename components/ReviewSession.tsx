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

import { useEffect, useEffectEvent, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeftIcon, BookmarkIcon, CalendarClockIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, EditIcon, EyeIcon, FlameIcon, GraduationCapIcon, HeadphonesIcon, RotateCcwIcon, SlidersHorizontalIcon, StarIcon, TurtleIcon, Undo2Icon, Volume2Icon } from "@pongpakbn/icons"
import { DoneIllustration } from "@pongpakbn/illustrations"
import { Checkbox, SegmentedControl, IconButton, Button, buttonVariants } from "@pongpakbn/ui"
import { Card, CardContent } from "@/components/ui/card"
import SpeakButton, { SpeakResultContext, speakScoreMeta, SpeakDiff, type SpeakResult } from "@/components/speak/SpeakButton"
import ReviewGradeBar, { GRADE_OPTIONS, useGradeIntervalLabel } from "@/components/review/ReviewGradeBar"
import ReviewTypingPanel from "@/components/review/ReviewTypingPanel"
import ReviewSpeakPanel from "@/components/review/ReviewSpeakPanel"
import { effectiveReviewMode, suggestGrade } from "@/lib/review-speak"
import { useSpeechSupported } from "@/lib/use-speech-recognition"
import ReviewSidePanel from "@/components/review/ReviewSidePanel"
import MemoryStatusBadge from "@/components/vault/MemoryStatusBadge"
import { useNavConfig } from "@/components/layout/AppShell"
import SpeakingStatsCard from "@/components/speak/SpeakingStatsCard"
import { useStarterFocus } from "@/lib/use-starter-focus"
import { useListenOnce } from "@/lib/use-review-settings"
import { useOnlineStatus } from "@/lib/use-online-status"
import EntryFormDialog, { type EntryFormIntent } from "@/components/vault/EntryFormDialog"
import { useI18n } from "@/components/shared/I18nProvider"
import { SLOW_SPEAK_RATE } from "@/lib/use-long-press"
import { splitByDue } from "@/lib/srs"
import {
  INITIAL_REVIEW_SESSION,
  buildDeck,
  forgottenItems,
  justFinished,
  reviewTransition,
  remainingCounts,
  reviewedCount,
  sentenceCard,
  sessionProgress,
  vocabCard,
  type ReviewScope,
  type ReviewSessionAction,
  type ReviewSessionState,
} from "@/lib/review-session"
import { LEVELS } from "@/lib/level"
import { computeStreak, type ReviewLogEntry } from "@/lib/streak"
import { todayBangkok } from "@/lib/article"
import { LANG_BY_CODE } from "@/lib/languages"
import { normalizeLangData } from "@/lib/data"
import { useSpeak } from "@/lib/use-speech"
import { useSpeechRate } from "@/lib/use-speech-rate"
import { useThaiRegister } from "@/lib/use-thai-register"
import { useNewPerDay, useDailyGoal, useReviewMode } from "@/lib/use-review-settings"
import { usePersistUnfinishedSession, useReviewGrades } from "@/lib/use-review-queue"
import { useEditDialogState, useReviewCardEdit } from "@/lib/use-review-card-edit"
import { cn } from "@/lib/utils"
import { estimateMinutes } from "@/lib/today"
import type { Grade, Level, ReviewGradeInput, LangData, Sentence, Vocab } from "@/lib/types"
import type { ReviewCard } from "@/lib/review-session"

type SaveStatus = "idle" | "saving" | "saved" | "queued" | "error"

type ReviewSessionProps = {
  lang: string
  corpus: LangData // คลังของภาษานี้จาก server — normalize ต่ออีกหนึ่งรอบตรงนี้
  // ประวัติทบทวนรายวันจาก server + เป้าทบทวนต่อวัน — ใช้ใน done-screen (streak + "วันนี้ x/y")
  reviewLog: ReviewLogEntry[]
  // DB ล่มตอน render — โชว์การ์ด error + ลองใหม่ แทน setup screen หลอน ๆ (คู่หูกับ seedFailed ของหน้าคลัง)
  loadFailed?: boolean
}

export default function ReviewSession({ lang, corpus, reviewLog, loadFailed }: ReviewSessionProps) {
  const { t } = useI18n()
  const router = useRouter()
  const langMeta = LANG_BY_CODE[lang]
  const langLabel = langMeta?.label
  const tts = langMeta?.tts ?? "en-US"

  // ---- settings ทบทวนหาเองจาก hook (localStorage — sync กับแผงตั้งค่า ผ่าน storage event ของ useLocalStorage) ----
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

  // state machine ของรอบ (deck/การ์ดปัจจุบัน/เฉลย/คะแนน) — logic อยู่ที่ lib/review-session.ts
  const [session, setSession] = useState<ReviewSessionState>(INITIAL_REVIEW_SESSION)
  const { phase, deck, index, revealed, grades } = session
  // เริ่มที่ "ค้างวันนี้" — สิ่งที่ผู้เรียนส่วนใหญ่ต้องการ (ขอบเขตอื่นอยู่ใต้ "ปรับแต่ง")
  const [scope, setScope] = useState<ReviewScope>("due")
  // รูปแบบการฝึก + ตัวเลือกฟังเป็นคำใบ้ + กรองระดับ — คงไว้ตลอดการเข้าหน้า (ไม่ reset ตอนจบรอบ)
  // flip = พลิกการ์ด · typing = พิมพ์จากความจำ · speak = พูดจากความจำ — จำค่าล่าสุด (lib/review-speak.ts)
  const [storedMode, setMode] = useReviewMode()
  const speechSupported = useSpeechSupported()
  const mode = effectiveReviewMode(storedMode, speechSupported)
  // ยังไม่เคยติ๊กเองในหน้านี้ → ตามที่กดมาจากหน้าฝึก (useListenOnce)
  const [listenOnce, setListenOnce] = useListenOnce()
  const [listeningChoice, setListening] = useState<boolean | null>(null)
  const listening = listeningChoice ?? listenOnce === true
  // ทิศของการ์ด: produce = เห็นไทย นึกภาษาเป้าหมาย (ฝึกพูด) / recognize = เห็นภาษาเป้าหมาย นึกความหมาย (ฝึกเข้าใจ)
  // ใช้ตารางนัดเดียวกันทั้งสองทิศ (ไม่แยก SRS ต่อทิศแบบ Anki — ยังไม่เพิ่มฟิลด์ใน DB)
  const [direction, setDirection] = useState<"produce" | "recognize">("produce")
  const [showOptions, setShowOptions] = useState(false)
  const [levelFilter, setLevelFilter] = useState<Level | null>(null)
  // ผลฝึกพูดของการ์ดปัจจุบัน — รับจาก SpeakButton ผ่าน context แล้ววาด inline (ไม่ล้นขอบจอแคบ)
  const [speakResult, setSpeakResult] = useState<SpeakResult | null>(null)
  // สถานะการส่งคะแนน + จำนวนการ์ดใหม่ของรอบนี้ (นับตอนกดส่ง — หลัง refresh ข้อมูล srs เปลี่ยนแล้ว)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle")
  const [doneNewCount, setDoneNewCount] = useState<number | null>(null)
  // ตราประทับ "เจออีก 3 วัน" ของการ์ดที่เพิ่งให้คะแนน — โชว์บนการ์ดใบถัดไปแล้วจางหาย (key ใหม่ = เล่นแอนิเมชันใหม่)
  const [stamp, setStamp] = useState<{ key: number; text: string; ink: string } | null>(null)
  const intervalLabel = useGradeIntervalLabel()
  const online = useOnlineStatus()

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

  // แก้การ์ดกลางรอบ (คีย์ E) — บันทึกผ่าน Server Action เดียวกับหน้าคลัง แล้วแก้การ์ดใน deck ทันที
  // (deck เป็น snapshot ตอนเริ่มรอบ — refresh อย่างเดียวไม่พอ การ์ดที่เห็นอยู่จะยังเป็นข้อความเก่า)
  const editDialog = useEditDialogState<EntryFormIntent>()
  const cardEdit = useReviewCardEdit(lang, current, t, () => router.refresh())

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
  // เมนูซ้ายอยู่ที่ layout ร่วม — ส่งภาษา + ป้ายจำนวนที่รอ (กด "ทบทวน" บนหน้านี้ = ไม่ทำอะไร จัดการใน AppShell)
  useNavConfig({ activeCode: lang, dueCount })
  const totalDue = dueCount + Math.min(fSentences.filter((s) => !s.srs).length + fVocab.filter((v) => !v.srs).length, newPerDay)

  const available = scope === "favorites" ? totalFav : scope === "review" ? totalReview : scope === "due" ? totalDue : totalAll

  const scopeOptions: { id: ReviewScope; label: string; icon: typeof StarIcon; count: number; emptyHint: string }[] = [
    { id: "due", label: t("review.scopeDue"), icon: CalendarClockIcon, count: totalDue, emptyHint: t("review.emptyDue") },
    { id: "all", label: t("review.scopeAll"), icon: GraduationCapIcon, count: totalAll, emptyHint: t("review.emptyAll") },
    { id: "favorites", label: t("review.scopeFavorites"), icon: StarIcon, count: totalFav, emptyHint: t("review.emptyFavorites") },
    { id: "review", label: t("review.scopeReview"), icon: BookmarkIcon, count: totalReview, emptyHint: t("review.emptyReview") },
  ]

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

  // ทุกการเปลี่ยนสถานะของรอบผ่านที่นี่: คำนวณสถานะถัดไปแบบ pure แล้วจัดการผลข้างเคียงในจังหวะเดียวกัน
  // — รอบเพิ่งจบ → ส่งคะแนน (ครั้งเดียว) · เปลี่ยนการ์ด/เริ่มรอบใหม่ → ล้างผลฝึกพูดของการ์ดเดิม
  const act = (action: ReviewSessionAction) => {
    const next = reviewTransition(session, action)
    if (next === session) return
    setSession(next)
    if (next.index !== session.index || next.deck !== session.deck) setSpeakResult(null)
    if (action.type === "start" || action.type === "reset") {
      setSaveStatus("idle")
      setDoneNewCount(null)
      setStamp(null)
    }
    if (justFinished(session, next)) void submit(next.grades)
  }

  const [starterFocus] = useStarterFocus(lang)
  const start = () => {
    // ตรึงค่าไว้ในรอบนี้ แล้วล้างธง ไม่ให้ค้างไปรอบหน้า
    setListening(listening)
    setListenOnce(false)
    act({ type: "start", deck: buildDeck(fSentences, fVocab, scope, newPerDay, register, { focus: starterFocus }) })
  }
  // ทวนเฉพาะคำที่ตอบ "ลืม" ในรอบที่เพิ่งจบ — สร้างการ์ดจากคลังล่าสุด (สถานะ SRS หลังส่งคะแนน → ระยะบนปุ่มถูก)
  // ให้คะแนน "จำได้" ตอนนี้ไม่ดันระยะออกไป (ยังไม่ถึงนัด 10 นาที → gradeSrs ถือเป็นทบทวนก่อนกำหนด) — เป็นการซ้อมล้วน
  const forgotten = forgottenItems(session)
  const redoForgotten = () => {
    const cards = forgotten
      .map(({ type, itemId }): ReviewCard | null => {
        if (type === "sentence") {
          const it = sentences.find((x) => x.id === itemId)
          return it ? sentenceCard(it, register) : null
        }
        const it = vocab.find((x) => x.id === itemId)
        return it ? vocabCard(it, register) : null
      })
      .filter((c): c is ReviewCard => c !== null)
    act({ type: "start", deck: cards })
  }
  const reset = () => act({ type: "reset" })
  const undo = () => {
    setStamp(null)
    act({ type: "undo" })
  }
  const openEdit = () => {
    const c = deck[index]
    if (!c) return
    if (c.type === "sentence") {
      const item = sentences.find((x) => x.id === c.itemId)
      if (item) editDialog.openFor({ kind: "edit-sentence", item })
    } else {
      const item = vocab.find((x) => x.id === c.itemId)
      if (item) editDialog.openFor({ kind: "edit-vocab", item })
    }
  }
  const saveEditedSentence = async (item: Sentence) => {
    const ok = await cardEdit.saveSentence(item)
    if (ok) {
      const { cue, target, reading, hint } = sentenceCard(item, register)
      act({ type: "updateCard", kind: "sentence", itemId: item.id, patch: { cue, target, reading, hint } })
    }
    return ok
  }
  const saveEditedVocab = async (item: Vocab) => {
    const ok = await cardEdit.saveVocab(item)
    if (ok) {
      const { cue, target, reading, hint } = vocabCard(item, register)
      act({ type: "updateCard", kind: "vocab", itemId: item.id, patch: { cue, target, reading, hint } })
    }
    return ok
  }
  const reveal = () => act({ type: "reveal" })
  const goNext = () => act({ type: "next" })
  const goPrev = () => act({ type: "prev" })
  // จบตรงนี้: ส่งคะแนนที่ให้แล้ว ไม่ต้องไล่จนครบ deck (deck "ทั้งหมด" ไม่มีเพดาน อาจยาวหลายร้อยใบ)
  const finishEarly = () => act({ type: "finishEarly" })
  const handleGrade = (rating: Grade) => {
    const graded = deck[index]
    const opt = GRADE_OPTIONS.find((o) => o.rating === rating)
    if (graded && opt) setStamp({ key: Date.now(), text: t("review.seeAgainIn", { when: intervalLabel(graded.srs, rating) }), ink: opt.ink })
    act({ type: "grade", rating })
  }

  // ออกกลางรอบ (กลับคลัง/ปิดแท็บ) → คะแนนที่ให้แล้วเข้าคิว ไม่หายทั้งรอบ (lib/use-review-queue.ts)
  usePersistUnfinishedSession(lang, phase === "session", grades, () => setSession((s) => reviewTransition(s, { type: "clearGrades" })))

  const card = deck[index]
  // โหมดพิมพ์ฝึกได้ทิศเดียว (พิมพ์ภาษาเป้าหมาย) — recognize มีผลเฉพาะโหมดพลิก
  const recognize = direction === "recognize" && mode === "flip"
  const progress = sessionProgress(session)
  const speakMeta = speakResult ? speakScoreMeta(speakResult.score, t) : null
  // โหมดพูด: คะแนนแนะนำเกรด (ปุ่มเด่น + Space/Enter) — ผู้เรียนกดเกรดอื่นได้
  const suggested = mode === "speak" && speakResult ? suggestGrade(speakResult.score) : undefined
  const chatCards = fSentences.filter((s) => s.tags?.includes("chat")).length

  // streak ของ done-screen — แทนแถวของวันนี้ด้วย "ฐานตอนเปิดหน้า + ที่ทำในรอบนี้" กันนับซ้ำ
  // (server ยังไม่รู้รอบนี้ระหว่าง refresh ไหลมา และ computeStreak รวมซ้ำต่อวันให้เองถ้ามีหลายแถว)
  const todayStr = todayBangkok()
  const streakInfo = computeStreak(
    [...reviewLog.filter((l) => l.date !== todayStr), { date: todayStr, reviewCount: todayBase + sessionReviewed }],
    todayStr,
    dailyGoal,
  )

  // คีย์ลัดระหว่าง session: Space = พลิก (กดอีก = ให้คะแนน "จำได้"), ←→ = ข้าม/ย้อน, 1–4 = ให้คะแนนหลังพลิก
  // หลังพลิกแล้ว Space ไม่ "ข้าม" อีกต่อไป — เดิมทำให้ข้ามการ์ดโดยไม่ได้ให้คะแนนจน SRS ไม่ได้ข้อมูล
  // มือไม่ต้องออกจากคีย์บอร์ด — preventDefault ที่ keydown กัน Space ไปกดปุ่มที่กำลังโฟกัสอยู่ด้วย
  // useEffectEvent: handler อ่าน revealed/goNext/handleGrade ล่าสุดเสมอ (ไม่มี stale closure)
  // โดยไม่ต้องถอด/ผูก listener ใหม่ทุกครั้งที่ state เปลี่ยน — ผูกใหม่เฉพาะตอนเข้า/ออก session
  const onSessionKey = useEffectEvent((e: KeyboardEvent) => {
    // ฟอร์มแก้เปิดอยู่ → คีย์ทั้งหมดเป็นของฟอร์ม (ไม่งั้น Space บนปุ่มในฟอร์มจะไปพลิก/ให้คะแนนการ์ดข้างหลัง)
    if (editDialog.open) return
    const target = e.target as HTMLElement | null
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return
    if (e.repeat) return // กดค้าง = ห้ามพลิกแล้วให้คะแนน/เลิกทำรัวต่อในทีเดียว
    // Ctrl/⌘+Z หรือ Z เฉยๆ = เลิกทำคะแนนล่าสุด (แบบ Anki)
    if ((e.key === "z" || e.key === "Z") && !e.altKey && !e.shiftKey) {
      e.preventDefault()
      undo()
      return
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === "e" || e.key === "E") {
      e.preventDefault()
      openEdit()
      return
    }
    // R = ฟังเสียงซ้ำ (แบบ Anki) — ได้ทุกจังหวะ ทั้งก่อนและหลังเปิดคำตอบ
    if ((e.key === "r" || e.key === "R") && deck[index]) {
      e.preventDefault()
      onSpeak(deck[index].target)
      return
    }
    if (e.key === " " || (revealed && e.key === "Enter")) {
      e.preventDefault()
      if (revealed) handleGrade(suggested ?? 3)
      else reveal()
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
  })
  useEffect(() => {
    if (loadFailed || phase !== "session") return
    const onKey = (e: KeyboardEvent) => onSessionKey(e)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [loadFailed, phase])

  // หน้าเริ่มรอบ: Enter = เริ่มเลย (คู่กับป้าย Enter บนปุ่ม) — ข้ามเมื่อโฟกัสอยู่ที่ปุ่ม/ช่องอื่น ให้ปุ่มนั้นทำงานตามปกติ
  const onSetupKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key !== "Enter" || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
    const target = e.target as HTMLElement | null
    if (target && target !== document.body) return
    if (available === 0) return
    e.preventDefault()
    start()
  })
  useEffect(() => {
    if (loadFailed || phase !== "setup") return
    const onKey = (e: KeyboardEvent) => onSetupKey(e)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [loadFailed, phase])

  // นโยบายเสียงอัตโนมัติของการ์ด: โหมดฟัง = เล่นตอนเข้าการ์ด (คำใบ้คือเสียง), โหมดพลิก = เล่นตอนเฉลย
  // (เข้าการ์ดเงียบให้คิดก่อน กดเฉลย = ได้ยินเฉลยทันที; โหมดพิมพ์ไม่เล่น — ต้องดึงคำจากความจำเอง)
  // onSpeak ห่อด้วย useEffectEvent เพื่อไม่ให้เล่นซ้ำเมื่อ rate เปลี่ยนกลางรอบ — ไปทางเดียว: เข้าการ์ด/เฉลยใหม่ = เล่นใหม่
  const speakCard = useEffectEvent((text: string) => onSpeak(text))
  useEffect(() => {
    if (loadFailed || phase !== "session") return
    const c = deck[index]
    if (!c) return
    if (listening) {
      // !revealed กันเล่นซ้ำตอนกดเฉลย — โหมดฟังเฉลยเป็น "ข้อความ" ที่เห็น ไม่ต้องได้ยินซ้ำ
      if (!revealed) speakCard(c.target)
    } else if (recognize) {
      // ทิศ recognize: โจทย์คือภาษาเป้าหมาย → ได้ยินตั้งแต่เข้าการ์ด (เหมือนได้ยินคนพูด) ไม่เล่นซ้ำตอนเฉลย
      if (!revealed) speakCard(c.target)
    } else if ((mode === "flip" || mode === "speak") && revealed) {
      speakCard(c.target)
    }
  }, [loadFailed, phase, listening, mode, recognize, revealed, index, deck])

  // header ดำ sticky สไตล์เดียวกับหน้าคลัง/บทความ — กลับคลัง + ชื่อหน้า + ธีม

  // DB ล่มตอน render — การ์ด error + ลองใหม่ (วางหลัง hooks ทั้งหมด ลำดับ hook ไม่เปลี่ยน)
  if (loadFailed) {
    return (
      <div className="relative min-h-screen lg:min-h-inset-body bg-background-canvas text-text-primary">
        <main className="relative z-base min-h-inset-body flex items-center justify-center p-4">
          <div className="text-center max-w-sm rounded-container-lg border border-dashed border-feedback-danger-border/40 px-6 py-10">
            <p className="text-body-sm font-semibold">{t("vault.seedFailedTitle")}</p>
            <p className="mt-1.5 text-caption text-text-secondary">{t("vault.seedFailedDesc")}</p>
            <Button type="button" variant="link" className="mt-4 h-auto p-0" onClick={() => window.location.reload()}>
              {t("common.retry")}
            </Button>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="relative min-h-screen lg:min-h-inset-body bg-background-canvas text-text-primary">
      <div>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px]">
      {/* min-h ตามจอเต็มลบ header — ให้ session/done กางการ์ดเต็มความสูงที่เหลือเหมือนสมัยเป็น dialog เต็มจอ */}
      <main className="relative z-base mx-auto w-full max-w-3xl px-4 md:px-6 py-4 sm:py-6 flex flex-col min-h-inset-body">

        {phase === "setup" && (
          // หน้าเริ่มรอบ (โทน clean): เริ่มที่ "ค้างวันนี้" ทันที — ตัวเลือกทั้งหมดซ่อนใต้ "ปรับแต่ง"
          // ผู้เรียนส่วนใหญ่แค่อยากทวนของวันนี้ ไม่ต้องตัดสินใจ 4 ขอบเขต × 2 โหมด × 4 ระดับก่อนเริ่ม
          <div className="flex flex-1 flex-col items-center justify-center gap-6 py-6 text-center">
            <div className="flex flex-col items-center gap-1">
              <span className="text-body-sm text-text-secondary">{scopeOptions.find((o) => o.id === scope)?.label}</span>
              <p className="font-display text-6xl font-normal tabular-nums leading-none py-1">{available}</p>
              <p className="text-body-sm text-text-secondary">
                {t("review.setupCards")}
                {available > 0 && ` · ${t("today.minutes", { n: estimateMinutes(available) })}`}
              </p>
            </div>

            <div className="flex w-full max-w-sm flex-col gap-2">
              {/* จำนวนโชว์ตัวใหญ่ด้านบนแล้ว — ปุ่มไม่ต้องซ้ำตัวเลข */}
              <Button size="lg" className="w-full" onClick={start} disabled={available === 0}>
                {t("today.start")}
                <kbd className="hidden sm:inline font-mono text-caption text-action-primary-foreground/60">Enter</kbd>
              </Button>
              {available === 0 && (
                <p className="text-caption text-text-secondary">
                  {scopeOptions.find((o) => o.id === scope)?.emptyHint ?? t("review.emptyAll")}
                  {scope !== "all" && totalAll > 0 && (
                    <>
                      {" "}
                      <Button type="button" variant="link" size="sm" className="h-auto" onClick={() => setScope("all")}>
                        {t("review.useAllInstead")}
                      </Button>
                    </>
                  )}
                </p>
              )}
              {chatCards > 0 && speechSupported && mode !== "speak" && (
                <p className="mt-2 text-caption text-text-secondary">
                  {t("review.chatSpeakHint", { n: chatCards })}{" "}
                  <Button type="button" variant="link" size="sm" className="h-auto" onClick={() => setMode("speak")}>
                    {t("review.useSpeakMode")}
                  </Button>
                </p>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowOptions((v) => !v)}
                aria-expanded={showOptions}
                className="mx-auto mt-1"
                iconStart={<SlidersHorizontalIcon size="sm" />}
                iconEnd={<ChevronDownIcon size="sm" className={cn("transition-transform", showOptions && "rotate-180")} />}
              >
                {t("review.customize")}
              </Button>
            </div>

            {listening && !showOptions && (
              <p className="flex items-center gap-1.5 text-caption text-text-secondary">
                <HeadphonesIcon size="sm" aria-hidden /> {t("review.listeningOn")}
              </p>
            )}

            {showOptions && (
              <div className="flex w-full max-w-md flex-col gap-4 rounded-container-lg bg-background-subtle p-4 text-left">
                <OptionRow label={t("review.optScope")}>
                  <Segmented
                    ariaLabel={t("review.optScope")}
                    value={scope}
                    onChange={setScope}
                    options={scopeOptions.map((o) => ({ id: o.id, label: o.label, count: o.count }))}
                  />
                  {scope === "due" && <p className="mt-1.5 text-caption text-text-secondary">{t("review.dueHint", { n: newPerDay })}</p>}
                </OptionRow>
                <OptionRow label={t("review.optMode")}>
                  <Segmented
                    ariaLabel={t("review.optMode")}
                    value={mode}
                    onChange={setMode}
                    options={[
                      { id: "flip", label: t("review.modeFlip") },
                      { id: "typing", label: t("review.modeTyping") },
                      ...(speechSupported ? [{ id: "speak" as const, label: t("review.modeSpeak") }] : []),
                    ]}
                  />
                </OptionRow>
                {mode === "flip" && (
                  <OptionRow label={t("review.optDirection")}>
                    <Segmented
                      ariaLabel={t("review.optDirection")}
                      value={direction}
                      onChange={setDirection}
                      options={[
                        { id: "produce", label: t("review.dirProduce", { lang: langLabel ?? "" }) },
                        { id: "recognize", label: t("review.dirRecognize", { lang: langLabel ?? "" }) },
                      ]}
                    />
                  </OptionRow>
                )}
                {hasLevels && (
                  <OptionRow label={t("filters.levelLabel")}>
                    <Segmented
                      ariaLabel={t("filters.levelLabel")}
                      value={levelFilter === null ? "all" : String(levelFilter)}
                      onChange={(v) => setLevelFilter(v === "all" ? null : (Number(v) as Level))}
                      options={[{ id: "all", label: t("filters.levelAll") }, ...LEVELS.map((n) => ({ id: String(n), label: String(n) }))]}
                    />
                  </OptionRow>
                )}
                <Checkbox
                  checked={listening}
                  onCheckedChange={(c) => setListening(c === true)}
                  label={
                    <span className="flex items-center gap-2">
                      <HeadphonesIcon size="sm" className="text-text-secondary" />
                      {t("review.listeningToggle")}
                    </span>
                  }
                />
              </div>
            )}
          </div>
        )}

        {phase === "session" && card && (
          <SpeakResultContext.Provider value={setSpeakResult}>
          <div className="flex flex-col gap-4 flex-1">
            {/* ความคืบหน้า */}
            <div className="flex items-center gap-3">
              <span className="text-caption font-semibold tabular-nums text-text-secondary shrink-0">{index + 1}/{deck.length}</span>
              <div
                className="h-1 flex-1 rounded-pill bg-background-subtle overflow-hidden"
                role="progressbar"
                aria-label={t("review.progressAria")}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
              >
                <div className="h-full rounded-pill bg-action-primary-default transition-all" style={{ width: `${progress}%` }} />
              </div>
              {grades.length > 0 && index + 1 < deck.length && (
                <Button variant="ghost" size="sm" className="shrink-0" onClick={finishEarly} title={t("review.finishEarlyHint")}>
                  {t("review.finishEarly")}
                </Button>
              )}
            </div>
            {/* ตัวนับที่เหลือแบบ Anki — ใหม่ · ทบทวน · ลืม (ลืม = การ์ดที่วนกลับมาในรอบนี้) */}
            {(() => {
              const rc = remainingCounts(session)
              return (
                <div className="-mt-2 flex items-center gap-3 text-caption text-text-secondary tabular-nums" aria-live="polite">
                  <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-1.5 w-1.5 rounded-pill border border-muted-foreground/60" />{t("review.countNew", { n: rc.fresh })}</span>
                  <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-1.5 w-1.5 rounded-pill bg-text-primary/70" />{t("review.countReview", { n: rc.review })}</span>
                  {rc.again > 0 && (
                    <span className="inline-flex items-center gap-1.5 text-text-brand"><span aria-hidden className="h-1.5 w-1.5 rounded-pill bg-text-brand" />{t("review.countAgain", { n: rc.again })}</span>
                  )}
                  <span className="ml-auto hidden sm:inline">{t("review.replayHint")}</span>
                </div>
              )
            })()}

            {/* การ์ด (โทน clean) — flex-1 ให้กินพื้นที่เหลือของจอ
                หน้า: คำใบ้ไทยตัวใหญ่ + คำถามชัดว่าให้นึกอะไร (แตะทั้งใบเพื่อเปิด — เป้านิ้วใหญ่สุดบนจอ)
                หลัง: คำตอบภาษาเป้าหมาย (Fraunces ตัวใหญ่) เด่นสุด คำใบ้ย่อลงเป็นสีจาง
                key เปลี่ยนตอนเปิด (เฉพาะโหมดพลิก) → remount เล่นแอนิเมชันเผยคำตอบ; โหมดพิมพ์ห้าม remount (state ของช่องพิมพ์)
                โหมดฟัง: คำใบ้คือเสียง (เล่นอัตโนมัติตอนเข้าการ์ด — effect ด้านบน) แทนคำแปล */}
            {/* เดสก์ท็อป: การ์ดสูงคงที่ วางสูงกว่ากึ่งกลางนิดหน่อย (spacer บน 1 : ล่าง 2) — ไม่ยืดเต็มจอจนโล่ง
                มือถือ: การ์ดกินพื้นที่ที่เหลือทั้งหมด (flex-1) ให้ปุ่มอยู่ล่างใกล้นิ้ว */}
            <div aria-hidden className="hidden sm:block flex-1" />
            <div className="relative flex flex-1 flex-col sm:flex-none sm:h-review-card">
              {stamp && (
                <div className="pointer-events-none absolute inset-x-0 top-4 z-sticky flex justify-center">
                  <span
                    key={stamp.key}
                    aria-live="polite"
                    className={cn("animate-stamp rounded-pill border border-border-subtle bg-surface-card px-3 py-1 text-caption font-medium shadow-raised", stamp.ink)}
                  >
                    {stamp.text}
                  </span>
                </div>
              )}
              <Card
                key={mode === "flip" ? `${card.id}-${revealed ? "back" : "front"}` : card.id}
                className={cn(
                  "relative min-h-64 flex-1 rounded-container-xl border border-border-subtle bg-surface-card text-center shadow-raised [--card-spacing:--spacing(6)] sm:[--card-spacing:--spacing(10)]",
                  mode === "flip" && revealed && "animate-reveal",
                  mode === "flip" && !revealed && "cursor-pointer",
                )}
                onClick={mode === "flip" && !revealed ? reveal : undefined}
                role={mode === "flip" && !revealed ? "button" : undefined}
                tabIndex={mode === "flip" && !revealed ? 0 : undefined}
                aria-label={mode === "flip" && !revealed ? t("review.flipAria") : undefined}
              >
                {/* ป้ายสถานะความจำของการ์ดใบนี้ (มุมซ้ายบน — ตาม mockup) */}
                <div className="absolute left-5 top-5"><MemoryStatusBadge item={{ srs: card.srs }} /></div>
                <CardContent className="flex w-full flex-1 flex-col items-center justify-center gap-3 sm:gap-4">
                  <span className="text-caption text-text-secondary">
                    {card.type === "sentence" ? t("review.cardTypeSentence") : t("review.cardTypeVocab")}
                    {!revealed && langLabel ? ` · ${recognize ? t("review.promptMeaning") : t("review.promptSay", { lang: langLabel })}` : ""}
                  </span>
                  {listening ? (
                    <Button
                      variant="secondary"
                      size="lg"
                      className="gap-2"
                      onClick={(e) => { e.stopPropagation(); onSpeak(card.target) }}
                      aria-label={t("review.replayAria")}
                      title={t("review.replayAria")}
>
                      <Volume2Icon size="md"  /> {t("common.listen")}
                    </Button>
                  ) : mode === "flip" && revealed ? (
                    <>
                      {recognize ? (
                        <p className="font-display text-heading-md sm:text-heading-lg leading-snug text-text-secondary wrap-anywhere">{card.target}</p>
                      ) : (
                        <p className="text-body-md sm:text-heading-sm leading-relaxed text-text-secondary wrap-anywhere">{card.cue}</p>
                      )}
                      <span aria-hidden className="h-px w-10 bg-border-subtle" />
                    </>
                  ) : recognize ? (
                    <div className="flex flex-col items-center gap-1">
                      <p className="font-display text-heading-xl sm:text-display-md lg:text-display-lg font-medium tracking-tight leading-tight text-text-primary wrap-anywhere">{card.target}</p>
                      {card.reading && <p className="text-body-sm italic text-text-secondary">{card.reading}</p>}
                    </div>
                  ) : (
                    <p className="text-heading-lg sm:text-heading-xl lg:text-display-md font-semibold leading-snug text-text-primary wrap-anywhere">{card.cue}</p>
                  )}
                  {mode === "typing" ? (
                    <ReviewTypingPanel
                      key={card.id}
                      target={card.target}
                      reading={card.reading}
                      checked={revealed}
                      onCheck={reveal}
                    />
                  ) : revealed ? (
                    <div className="flex flex-col items-center gap-1">
                      {recognize ? (
                        <p className="text-heading-lg sm:text-heading-xl lg:text-display-md font-semibold leading-snug text-text-primary wrap-anywhere">{card.cue}</p>
                      ) : (
                        <p className="font-display text-heading-xl sm:text-display-md lg:text-display-lg font-medium tracking-tight leading-tight text-text-primary wrap-anywhere">{card.target}</p>
                      )}
                      {/* โหมดฟังซ่อนคำแปลตอนถาม — เฉลยต้องบอกความหมายด้วย ไม่งั้นรู้แค่ว่าได้ยินคำอะไร */}
                      {listening && !recognize && <p className="text-body-md text-text-secondary wrap-anywhere">{card.cue}</p>}
                      {!recognize && (card.reading || card.hint) && (
                        <p className="text-body-sm text-text-secondary">
                          {card.reading && <span className="italic">{card.reading}</span>}
                          {card.reading && card.hint && " · "}
                          {card.hint && <span className="font-mono text-caption">{card.hint}</span>}
                        </p>
                      )}
                      {/* ปุ่มเสียงในการ์ด — เฉลยแล้วเสียงเล่นอัตโนมัติ ปุ่มนี้ไว้ฟังซ้ำ/ฟังช้า/ฝึกพูด (40px กันพลาดนิ้ว) */}
                      <div className="mt-3 flex items-center justify-center gap-2">
                        <IconButton label={t("common.listen")} size="lg" variant="secondary" icon={<Volume2Icon size="md"  />} onClick={() => onSpeak(card.target)} />
                        <IconButton label={t("review.listenSlowAria")} size="lg" variant="secondary" icon={<TurtleIcon size="md"  />} onClick={() => onSpeak(card.target, { rate: SLOW_SPEAK_RATE })} />
                        {/* โหมดพูดมีปุ่มไมค์ของตัวเองด้านล่าง — SpeakButton ตอน mount จะส่ง null มาล้างผลคะแนนทิ้ง */}
                        {mode !== "speak" && <SpeakButton target={card.target} lang={tts} buttonClassName="h-10 w-10" />}
                      </div>
                    </div>
                  ) : mode === "flip" ? (
                    <p className="text-caption text-text-secondary mt-2">
                      <span className="sm:hidden">{t("review.guessHint")}</span>
                      <span className="hidden sm:inline">{t("review.flipHintKey", { key: "Space" })}</span>
                    </p>
                  ) : null}
                  {mode === "speak" && (
                    <ReviewSpeakPanel
                      key={card.id}
                      target={card.target}
                      lang={tts}
                      onScored={(r) => {
                        setSpeakResult(r)
                        if (!revealed) reveal()
                      }}
                    />
                  )}
                  {revealed && card.said && (
                    <p className="text-caption text-text-secondary wrap-anywhere">{t("review.saidBefore", { text: card.said })}</p>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* ผลฝึกพูดของการ์ดนี้ — รับจาก SpeakButton ผ่าน context วาด inline (ไม่มีปัญหาล้นขอบ) */}
            {mode !== "typing" && speakResult && speakMeta && (
              <div className="rounded-container-md border border-border-subtle bg-background-subtle/30 p-3 text-center">
                <span className={cn("inline-block text-caption font-semibold px-2 py-0.5 rounded-control-md", speakMeta.className)}>
                  {speakMeta.text} ({speakResult.score}%)
                </span>
                {speakResult.score < 100 && (
                  <p className="text-caption mt-1.5 leading-relaxed">
                    <SpeakDiff diff={speakResult.diff} />
                  </p>
                )}
              </div>
            )}

            {/* ทำอะไรต่อ — มีปุ่มหลักทีละปุ่มเสมอ:
                ก่อนพลิก (โหมดพลิก) = "พลิกดูคำตอบ" · หลังพลิก/ตรวจ = แถบให้คะแนนที่บอกว่าจะเจออีกเมื่อไร
                ย้อน/ข้ามลดเป็นลิงก์เล็กด้านล่าง — ข้ามได้แต่ไม่ใช่ทางที่ชวนกด (SRS ต้องได้คะแนน) */}
            {revealed ? (
              <ReviewGradeBar onGrade={handleGrade} srs={card.srs} suggested={suggested} />
            ) : mode !== "typing" ? (
              <Button size="lg" className="w-full" onClick={reveal}>
                <EyeIcon size="sm"  /> {t("review.reveal")}
                <kbd className="hidden sm:inline font-mono text-caption text-action-primary-foreground/60">Space</kbd>
              </Button>
            ) : null}
            {/* แถวรอง: ย้อน · เลิกทำ (Z) | แก้ไข (E) · ข้าม — ปุ่มเล็กสีจาง ไม่แย่งปุ่มหลัก */}
            <div className="flex items-center justify-between gap-2 -mt-1">
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="sm" onClick={goPrev} disabled={index === 0}>
                  <ChevronLeftIcon size="sm"  /> {t("review.prev")}
                </Button>
                {session.past.length > 0 && (
                  <Button variant="ghost" size="sm" onClick={undo} title={t("review.undoHint")}>
                    <Undo2Icon size="sm"  /> {t("review.undo")}
                    <kbd className="hidden sm:inline font-mono text-caption border border-border-subtle rounded-control-sm px-1">Z</kbd>
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="sm" onClick={openEdit} title={t("review.editHint")}>
                  <EditIcon size="sm"  /> {t("review.edit")}
                  <kbd className="hidden sm:inline font-mono text-caption border border-border-subtle rounded-control-sm px-1">E</kbd>
                </Button>
                {!revealed && (
                  <Button variant="ghost" size="sm" onClick={goNext}>
                    {t("review.skip")} <ChevronRightIcon size="sm"  />
                  </Button>
                )}
              </div>
            </div>
            <div aria-hidden className="hidden sm:block flex-2" />
          </div>
          </SpeakResultContext.Provider>
        )}

        {phase === "done" && (
          // หน้าจบรอบ (โทน clean): ชมก่อน → ตัวเลขสั้นๆ (จำได้/ลืม) → streak → ทำอะไรต่อ
          // กึ่งกลางแนวตั้งในจอ (จอเตี้ยเกิน = เลื่อนได้ตาม flow เดิม)
          <div className="flex flex-1 flex-col items-center justify-center gap-6 py-6 text-center">
            <div aria-hidden className="w-full max-w-60">
              <DoneIllustration />
            </div>
            <div className="flex flex-col items-center gap-1">
              <p className="font-display text-heading-xl font-normal">{t("review.doneTitle")}</p>
              <p className="text-body-sm text-text-secondary">{t("review.doneDesc", { n: reviewedCount(session), lang: langLabel ?? "" })}</p>
            </div>

            {/* สรุปคะแนนของรอบ — ตัวเลขใหญ่ 2 ตัวที่สำคัญ (จำได้ / ลืม) รายละเอียด 4 ระดับเป็นบรรทัดเล็ก */}
            {grades.length > 0 && (
              <div className="flex flex-col items-center gap-2">
                <div className="flex items-end gap-10">
                  <div>
                    <p className="font-display text-display-md tabular-nums">{grades.filter((g) => g.rating >= 2).length}</p>
                    <p className="text-caption text-text-secondary">{t("review.doneRemembered")}</p>
                  </div>
                  <div>
                    <p className="font-display text-display-md tabular-nums text-text-brand">{grades.filter((g) => g.rating === 1).length}</p>
                    <p className="text-caption text-text-secondary">{t("review.gradeAgain")}</p>
                  </div>
                </div>
                <p className="text-caption text-text-secondary tabular-nums">
                  {t("review.gradeHard")} {grades.filter((g) => g.rating === 2).length} · {t("review.gradeGood")} {grades.filter((g) => g.rating === 3).length} · {t("review.gradeEasy")} {grades.filter((g) => g.rating === 4).length}
                  {doneNewCount !== null && doneNewCount > 0 && ` · ${t("review.statNew", { n: doneNewCount })}`}
                </p>
              </div>
            )}

            {/* streak + เป้าประจำวัน — แรงจูงใจเบาๆ */}
            <p className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-body-sm text-text-secondary">
              <span className="inline-flex items-center gap-1">
                <FlameIcon size="sm" aria-hidden className="text-text-brand" /> {t("review.streakDays", { n: streakInfo.streak })}
              </span>
              <span className={cn(streakInfo.goalMet && "text-feedback-success-foreground")}>
                {streakInfo.goalMet ? t("review.goalMet") : t("review.todayProgress", { done: streakInfo.todayCount, goal: dailyGoal })}
              </span>
            </p>

            <SpeakingStatsCard className="w-full max-w-sm" />

            {/* สถานะการส่งคะแนน — ออฟไลน์ก็ถือว่าเก็บสำเร็จ (คิวไว้ในเครื่องแล้ว) */}
            {saveStatus === "saving" && <p className="text-caption text-text-secondary">{t("review.doneSaving")}</p>}
            {saveStatus === "saved" && <p className="text-caption text-feedback-success-foreground">{t("review.doneSaved")}</p>}
            {saveStatus === "queued" && <p className="text-caption text-text-brand">{t("review.doneQueued")}</p>}
            {saveStatus === "error" && <p className="text-caption text-feedback-danger-foreground">{t("review.doneSaveError")}</p>}

            <div className="flex w-full max-w-sm flex-col gap-2">
              {forgotten.length > 0 && (
                <Button className="h-11 w-full" onClick={redoForgotten}>
                  <RotateCcwIcon size="sm"  /> {t("review.redoForgotten", { n: forgotten.length })}
                </Button>
              )}
              <Link href="/" className={cn(buttonVariants({ variant: forgotten.length > 0 ? "secondary" : "primary" }), "h-11 w-full")}>
                <ArrowLeftIcon size="sm"  /> {t("review.backHome")}
              </Link>
              <Button variant="ghost" className="w-full" onClick={reset}>
                {t("review.again")}
              </Button>
            </div>
          </div>
        )}

      </main>

      {/* แผงข้าง (desktop): streak · สัปดาห์ · เป้ารายวัน · ออฟไลน์ · คีย์ลัด */}
      <ReviewSidePanel reviewLog={reviewLog} todayCount={todayBase + sessionReviewed} dailyGoal={dailyGoal} newPerDay={newPerDay} online={online} className="lg:sticky lg:top-(--wds-sidebar-inset-header-height) lg:h-inset-body" />
      </div>
      </div>

      {/* ฟอร์มแก้การ์ด (คีย์ E) — key = nonce ให้ remount อ่านรายการล่าสุดทุกครั้งที่เปิด */}
      <EntryFormDialog
        key={editDialog.nonce}
        open={editDialog.open}
        onOpenChange={editDialog.setOpen}
        activeCode={lang}
        activeLang={langMeta}
        intent={editDialog.target}
        pending={cardEdit.pending}
        onSaveSentence={saveEditedSentence}
        onSaveVocab={saveEditedVocab}
        onSpeak={onSpeak}
      />
    </div>
  )
}

// ---- ชิ้นส่วนเล็กของหน้าเริ่มรอบ (presentation ล้วน) ----

function OptionRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-caption font-medium text-text-secondary">{label}</span>
      {children}
    </div>
  )
}

// ปุ่มเลือกแบบแถบ (segmented) — เลือกได้ค่าเดียว ใช้ SegmentedControl ของ design system
function Segmented<T extends string>({ value, onChange, options, ariaLabel }: {
  value: T
  onChange: (v: T) => void
  options: { id: T; label: string; count?: number }[]
  ariaLabel: string
}) {
  return (
    <SegmentedControl
      aria-label={ariaLabel}
      size="sm"
      fullWidth
      value={value}
      onValueChange={onChange}
      options={options.map((o) => ({ value: o.id, label: o.label, count: o.count }))}
    />
  )
}
