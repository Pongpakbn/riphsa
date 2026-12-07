"use client"

// หน้าคุยกับ AI — ฝึกสนทนาแบบผลัดกันพูด: พิมพ์/พูด (STT ผ่าน VoiceInput) → AI ตอบในภาษาเป้าหมาย
// พร้อมคำอ่าน + คำแปลไทย และ "พูดแบบนี้เป็นธรรมชาติกว่า" ใต้ข้อความของผู้ใช้ → อ่านออกเสียงด้วย TTS เดิม (useSpeak)
// ไม่เก็บประวัติที่ไหนเลย (ตามที่ออกแบบ) — ออกจากหน้า/รีเฟรช = เริ่มใหม่; เก็บแค่ค่าตั้ง (อ่านอัตโนมัติ/แสดงคำแปล)
// เรียก AI ผ่าน server action chatReply (lib/gemini.ts) เท่านั้น — budget ฝั่ง client เหมือน lookup

import { useEffect, useRef, useState, type ComponentType } from "react"
import { AlertCircleIcon, BedDoubleIcon, CheckIcon, PlusIcon, BriefcaseIcon, GlobeIcon, HandIcon, HeadphonesIcon, HeartPulseIcon, LanguagesIcon, MessageCircleIcon, MicIcon, PlaneIcon, RotateCcwIcon, SendIcon, ShoppingBagIcon, SparklesIcon, SunIcon, UtensilsIcon, Volume2Icon, VolumeXIcon } from "@pongpakbn/icons"
import { ConversationIllustration } from "@pongpakbn/illustrations"
import type { IconProps } from "@pongpakbn/icons"
import { Spinner, IconButton, Button } from "@pongpakbn/ui"
import { Radio, RadioGroup, SegmentedControl } from "@pongpakbn/ui"
import { useNavConfig } from "@/components/layout/AppShell"
import { VoiceInput } from "@/components/speak/VoiceInput"
import SayAgain from "@/components/speak/SayAgain"
import { buildChatNote } from "@/lib/chat-note"
import { chatPracticedKey } from "@/lib/chat-practiced"
import { todayBangkok } from "@/lib/article"
import { useSpeakingStats } from "@/lib/use-speaking-stats"
import { PASS_SCORE } from "@/lib/speaking-stats"
import { useI18n } from "@/components/shared/I18nProvider"
import { chatHint, chatReply } from "@/lib/gemini"
import { sentenceExists, upsertSentence } from "@/lib/db/actions"
import { nowISO, uid } from "@/lib/data"
import type { ChatHint, ChatLevel, ChatScenarioId, ChatTurn } from "@/lib/chat"
import {
  CHAT_LEVELS,
  CHAT_LEVEL_LABEL_KEY,
  CHAT_LIMIT,
  CHAT_SCENARIOS,
  CHAT_SCENARIO_LABEL_KEY,
  hasThai,
  isChatLevel,
} from "@/lib/chat"
import { LANG_BY_CODE } from "@/lib/languages"
import { checkAiBudget, recordAiCall } from "@/lib/ai-budget"
import { useSpeak } from "@/lib/use-speech"
import { useAiVoice } from "@/lib/use-ai-voice"
import { useSpeechRecognition } from "@/lib/use-speech-recognition"
import { toast } from "@/lib/toast"
import { useSpeechRate } from "@/lib/use-speech-rate"
import { useLocalStorage } from "@/lib/use-local-storage"
import { markEffectivelyOffline, markOnline, useOnlineStatus } from "@/lib/use-online-status"
import { cn } from "@/lib/utils"

type UserMsg = { id: number; role: "user"; text: string; correction?: string; correctionNote?: string; correctionThai?: string }
type AiMsg = { id: number; role: "ai"; text: string; reading: string; thai: string }
type Msg = UserMsg | AiMsg

// ไอคอนประจำสถานการณ์ — ใช้ icon ของ design system แทน emoji (กฎ workspace: ห้าม emoji)
// สถานการณ์แชต → หมวดของคลัง (ให้ติดแผง "ตามสถานการณ์" ที่หน้าคลัง) — ไม่มีคู่ตรงใช้ daily
const SCENARIO_CATEGORY: Record<ChatScenarioId, string> = {
  free: "daily", cafe: "restaurant", restaurant: "restaurant", directions: "travel", hotel: "hotel",
  shopping: "shopping", airport: "travel", pharmacy: "health", interview: "work", friend: "intro",
}

const SCENARIO_ICON: Record<ChatScenarioId, ComponentType<IconProps>> = {
  free: MessageCircleIcon,
  cafe: SunIcon,
  restaurant: UtensilsIcon,
  directions: GlobeIcon,
  hotel: BedDoubleIcon,
  shopping: ShoppingBagIcon,
  airport: PlaneIcon,
  pharmacy: HeartPulseIcon,
  interview: BriefcaseIcon,
  friend: HandIcon,
}

function ScenarioGlyph({ id }: { id: ChatScenarioId }) {
  const Icon = SCENARIO_ICON[id]
  return <Icon size="sm" aria-hidden />
}

export default function ChatSession({ lang }: { lang: string }) {
  const { t } = useI18n()
  const language = LANG_BY_CODE[lang]
  const online = useOnlineStatus()
  // เมนูซ้ายอยู่ที่ layout ร่วม (app/(main)/layout.tsx) — หน้านี้บอกแค่ภาษา
  useNavConfig({ activeCode: lang })
  const [speechRate] = useSpeechRate()
  const speak = useSpeak(lang, speechRate)
  const [autoSpeak, setAutoSpeak] = useLocalStorage<boolean>("riphsa:chat-autospeak", true)
  const [showThai, setShowThai] = useLocalStorage<boolean>("riphsa:chat-show-thai", true)
  // เสียง AI สมจริง (Gemini TTS) — ปิดเป็นค่าเริ่มต้น: วัดจริงช้า 4–6 วิ/ข้อความ และ free tier แค่ ~3/นาที ~10/วัน
  // เสียงของเครื่อง (pickVoice เลือก Natural/Google ให้) เริ่มพูดทันที ไม่เปลืองโควต้า — Edge ได้เสียง neural ฟรี
  // key ใหม่ (-v2) เพื่อไม่ให้ค่า true ที่ค้างจากค่าเริ่มต้นเดิมทับค่าเริ่มต้นใหม่
  const [aiVoice, setAiVoice] = useLocalStorage<boolean>("riphsa:chat-ai-voice-v2", false)
  const voice = useAiVoice(lang, t)

  // โหมดคุยต่อเนื่อง (hands-free): AI พูดจบ → เปิดไมค์ให้เอง → พูดจบ → ส่งเอง → วนไป
  // ไม่ persist — เปิดหน้ามาแล้วไมค์ทำงานเองโดยไม่ได้กดจะน่าตกใจ; ref ไว้ให้ callback ที่มาทีหลังอ่านค่าล่าสุด
  const [handsFree, setHandsFree] = useState(false)
  const handsFreeRef = useRef(false)
  const [speaking, setSpeaking] = useState(false)
  // ทุกครั้งที่เริ่มพูด/หยุดเสียง token เปลี่ยน → onEnd ของเสียงเก่า (ที่ถูกตัด) ไม่ไปเปิดไมค์ผิดจังหวะ
  const speakToken = useRef(0)

  // อ่านออกเสียง: เสียง AI ถ้าเปิด — ใช้ไม่ได้ (งบหมด/เน็ต/autoplay) → แจ้งแล้ว fallback เสียงของเครื่อง
  // onEnd เรียกเมื่ออ่านจบจริงเท่านั้น (ไม่เรียกถ้าถูกตัดด้วยเสียงใหม่/stopAllAudio)
  const say = async (text: string, onEnd?: () => void) => {
    const token = ++speakToken.current
    const finish = () => {
      if (token !== speakToken.current) return
      setSpeaking(false)
      onEnd?.()
    }
    setSpeaking(true)
    if (!aiVoice) {
      voice.stop()
      speak(text, { onEnd: finish })
      return
    }
    const r = await voice.play(text, finish)
    if (token !== speakToken.current) return
    if (!r.ok) {
      if (r.limited) {
        // ชนโควต้า → ปิดเสียง AI ไปเลยแล้วแจ้งครั้งเดียว (ไม่ใช่ error ซ้ำทุกข้อความ) — เปิดใหม่ได้ที่ปุ่มเสียง AI
        setAiVoice(false)
        toast(t("chat.aiVoiceLimited"), { tone: "error" })
      } else {
        toast(r.error, { tone: "error" })
      }
      speak(text, { onEnd: finish })
    }
  }

  // สถานการณ์ + ระดับ — เลือกได้ตอนยังไม่เริ่มคุย (เปลี่ยนกลางบทไม่ได้ กด "เริ่มใหม่" เพื่อเปลี่ยน)
  // ระดับจำไว้ข้ามครั้ง (มักคงที่ต่อผู้เรียน) / สถานการณ์ไม่จำ — เข้าหน้าใหม่เริ่มที่คุยอิสระ
  const [scenario, setScenario] = useState<ChatScenarioId>("free")
  const [storedLevel, setLevel] = useLocalStorage<ChatLevel>("riphsa:chat-level", "intermediate")
  const level: ChatLevel = isChatLevel(storedLevel) ? storedLevel : "intermediate"
  // ข้อความที่บันทึกคำแก้เป็นการ์ดแล้ว (กันกดซ้ำ) — เคลียร์พร้อมแชตใหม่เพราะ id เริ่มนับใหม่
  // ติ๊กขั้น "คุย" ของหน้าฝึก เมื่อผู้เรียนส่งข้อความเอง
  const [, setChattedOn] = useLocalStorage<string>(chatPracticedKey(lang), "")
  const [savedIds, setSavedIds] = useState<Set<number>>(new Set())
  const [savingId, setSavingId] = useState<number | null>(null)
  // คำแก้ที่พูดตามแล้วยังไม่ผ่าน → เสนอให้เก็บไว้ซ้อม (เสนอเท่านั้น ไม่เก็บเอง)
  const [failedIds, setFailedIds] = useState<Set<number>>(new Set())
  const markSaid = (id: number, score: number) =>
    setFailedIds((prev) => {
      const next = new Set(prev)
      if (score < PASS_SCORE) next.add(id)
      else next.delete(id)
      return next
    })
  // ใบ้ "จะพูดอะไรต่อ" — ผูกกับจำนวนข้อความตอนขอ (forLen) ส่ง/รีเซ็ตแล้วจำนวนเปลี่ยน = ใบ้เก่าหายเอง
  const [hint, setHint] = useState<{ forLen: number; items: ChatHint[] } | null>(null)
  const [hintLoading, setHintLoading] = useState(false)
  const scenarioInfo = CHAT_SCENARIOS.find((sc) => sc.id === scenario) ?? CHAT_SCENARIOS[0]
  const ScenarioIcon = SCENARIO_ICON[scenarioInfo.id]

  const [msgs, setMsgs] = useState<Msg[]>([])
  const [draft, setDraft] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const nextId = useRef(1)
  // กดเริ่มใหม่ระหว่างรอคำตอบ → ทิ้งคำตอบเก่าที่มาถึงทีหลัง
  const reqId = useRef(0)
  const bottomRef = useRef<HTMLDivElement>(null)

  // เลื่อนลงล่างสุดทุกครั้งที่มีข้อความใหม่/สถานะเปลี่ยน
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })
  }, [msgs, pending, error])

  // ขอคำตอบจาก AI สำหรับบทสนทนา `list` (รอบสุดท้ายเป็นของผู้ใช้ หรือว่าง = ให้ AI เปิดบท)
  const request = async (list: Msg[]) => {
    const budget = checkAiBudget(t)
    if (!budget.ok) {
      setError(budget.message)
      return
    }
    const id = ++reqId.current
    setPending(true)
    setError(null)
    const history: ChatTurn[] = list.map((m) => ({ role: m.role, text: m.text }))
    let out: Awaited<ReturnType<typeof chatReply>>
    try {
      out = await chatReply(history, lang, scenario, level)
      markOnline()
    } catch {
      // action พังระดับ network (ไม่ใช่ { error }) → latch ออฟไลน์ตามแบบแผนของแอป
      markEffectivelyOffline()
      if (id === reqId.current) {
        setPending(false)
        setError(t("errors.networkTimeout"))
      }
      return
    }
    if (!("error" in out)) recordAiCall() // request จริงเผาโควต้าจริง — นับแม้ผลจะตกรุ่น
    if (id !== reqId.current) return
    setPending(false)
    if ("error" in out) {
      setError(out.error)
      return
    }
    const reply = out
    setMsgs((prev) => {
      const next = [...prev]
      // แนบ correction เข้ากับข้อความผู้ใช้ล่าสุด (แสดงใต้ bubble ของเขา)
      const last = next[next.length - 1]
      if (last?.role === "user" && reply.correction) {
        next[next.length - 1] = { ...last, correction: reply.correction, correctionNote: reply.correctionNote, correctionThai: reply.correctionThai }
      }
      next.push({ id: nextId.current++, role: "ai", text: reply.reply, reading: reply.reading, thai: reply.thai })
      return next
    })
    // โหมดคุยต่อเนื่องอ่านเสมอ (คือหัวใจของโหมด) แล้วเปิดไมค์ต่อเมื่ออ่านจบ
    if (handsFreeRef.current) void say(reply.reply, listenIfHandsFree)
    else if (autoSpeak) void say(reply.reply)
  }

  // ส่งข้อความ — ใช้ทั้งปุ่มส่ง/Enter และ "พูดจบแล้วส่งเลย" จากไมค์ (onFinalResult)
  const sendText = (raw: string) => {
    const text = raw.trim().slice(0, CHAT_LIMIT.message)
    if (!text || pending || !online) return
    const next: Msg[] = [...msgs, { id: nextId.current++, role: "user", text }]
    setMsgs(next)
    setDraft("")
    setChattedOn(todayBangkok())
    void request(next)
  }

  // ข้อความที่พูด (ไม่ใช่พิมพ์) นับเป็นการพูดหนึ่งครั้ง — ไม่มีประโยคเป้าหมายจึงไม่มีคะแนน
  const { record: recordSpoken } = useSpeakingStats()
  const sendSpoken = (text: string) => {
    recordSpoken()
    sendText(text)
  }

  // ไมค์ของโหมดคุยต่อเนื่อง — instance แยกจากปุ่มไมค์ใน VoiceInput (singleton ใน hook กันฟังซ้อนกันเอง)
  // ผลระหว่างพูดเขียนลงช่องพิมพ์ให้เห็น / จบประโยค → ส่งเลย
  const rec = useSpeechRecognition(language?.tts ?? "en-US", {
    onResult: (text, isFinal) => {
      setDraft(text)
      if (isFinal && text) sendSpoken(text)
    },
  })

  // เปิดไมค์ถ้ายังอยู่ในโหมดคุยต่อเนื่อง (ผู้ใช้อาจปิดโหมดระหว่างที่ AI กำลังพูด)
  const listenIfHandsFree = () => {
    if (handsFreeRef.current) rec.start()
  }

  const send = (e: React.FormEvent) => {
    e.preventDefault()
    sendText(draft)
  }

  // กดไมค์ = หยุดเสียงที่กำลังอ่านอยู่ก่อน (ทั้งเสียง AI และเสียงเครื่อง) ไม่งั้นไมค์จับเสียงลำโพงเป็นข้อความ
  const stopAllAudio = () => {
    speakToken.current++
    setSpeaking(false)
    voice.stop()
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel()
  }

  // คำแปลไทยของประโยคที่แก้: ใช้จาก AI ก่อน; ถ้าผู้ใช้พิมพ์ไทยมาเอง ข้อความนั้นก็คือคำแปล; ไม่มีทั้งคู่ = บันทึกไม่ได้ (การ์ดต้องมีคำแปล)
  const correctionThaiOf = (m: UserMsg) => m.correctionThai?.trim() || (hasThai(m.text) ? m.text.trim() : "")

  // บันทึกประโยคที่แก้แล้วเข้าคลัง → เป็นการ์ดใหม่ในคิวทบทวน (SRS) ของภาษานี้
  const saveCard = async (msgId: number, card: { sentence: string; thai: string; reading?: string; note?: string }) => {
    if (!card.sentence || !card.thai || savingId !== null || savedIds.has(msgId)) return
    setSavingId(msgId)
    try {
      // เช็คซ้ำก่อนเก็บ (หน้านี้ไม่ได้ถือคลัง) — เช็คไม่ได้ (ออฟไลน์/ล่ม) ให้ไปเก็บเลย เหมือน saveWord ของหน้าบทความ
      const dup = await sentenceExists(lang, card.sentence).catch(() => false)
      if (dup) {
        setSavedIds((prev) => new Set(prev).add(msgId))
        toast(t("toasts.dupSentence"))
        return
      }
      await upsertSentence(lang, {
        id: uid(),
        sentence: card.sentence,
        reading: card.reading || undefined,
        thai: card.thai,
        note: card.note ?? "",
        category: SCENARIO_CATEGORY[scenario],
        tags: ["chat"],
        createdAt: nowISO(),
      })
      setSavedIds((prev) => new Set(prev).add(msgId))
      toast(t("chat.savedToast"))
    } catch {
      toast(t("chat.saveFailed"), { tone: "error" })
    } finally {
      setSavingId(null)
    }
  }

  const askHint = async () => {
    if (hintLoading || pending) return
    const budget = checkAiBudget(t)
    if (!budget.ok) {
      toast(budget.message, { tone: "error" })
      return
    }
    const forLen = msgs.length
    setHintLoading(true)
    try {
      const out = await chatHint(msgs.map((m) => ({ role: m.role, text: m.text })), lang, scenario, level)
      markOnline()
      if (!("error" in out)) recordAiCall()
      if ("error" in out) toast(out.error, { tone: "error" })
      else setHint({ forLen, items: out.hints })
    } catch {
      markEffectivelyOffline()
      toast(t("errors.networkTimeout"), { tone: "error" })
    } finally {
      setHintLoading(false)
    }
  }

  const saveCorrection = (m: UserMsg) =>
    saveCard(m.id, { sentence: m.correction ?? "", thai: correctionThaiOf(m), note: buildChatNote(m.text, m.correctionNote ?? "") })
  // ประโยคที่ AI พูด (ประโยคที่ผู้เรียนได้ยินและอยากเก็บไว้ใช้) — มีคำอ่านและคำแปลไทยมาพร้อมแล้ว
  const saveAiReply = (m: AiMsg) => saveCard(m.id, { sentence: m.text, thai: m.thai, reading: m.reading })

  const reset = () => {
    setHint(null)
    reqId.current++
    setSavedIds(new Set())
    setMsgs([])
    setDraft("")
    setPending(false)
    setError(null)
    rec.stop()
    stopAllAudio()
  }

  const toggleHandsFree = () => {
    const on = !handsFree
    setHandsFree(on)
    handsFreeRef.current = on
    if (!on) {
      rec.stop()
      stopAllAudio()
      return
    }
    if (pending) return // คำตอบที่กำลังรอจะอ่านแล้วเปิดไมค์ต่อเอง
    if (msgs.length === 0) {
      void request([]) // ยังไม่มีบทสนทนา → ให้ AI ทักก่อน แล้ววนต่อ
      return
    }
    stopAllAudio()
    rec.start()
  }

  // ข้ามเสียงที่ AI กำลังพูด แล้วพูดตอบได้ทันที
  const skipAndListen = () => {
    stopAllAudio()
    rec.start()
  }

  // ลองใหม่ได้เมื่อรอบสุดท้ายเป็นของผู้ใช้ (ยังไม่ได้คำตอบ) หรือยังไม่มีข้อความ (AI เปิดบทไม่สำเร็จ)
  const canRetry = !pending && (msgs.length === 0 || msgs[msgs.length - 1].role === "user")

  const iconToggle = (on: boolean, onClick: () => void, label: string, icon: React.ReactNode) => (
    <IconButton
      label={label}
      size="sm"
      variant="ghost"
      pressed={on}
      onClick={onClick}
      icon={icon}
    />
  )

  return (
    <div className="relative min-h-screen lg:min-h-inset-body bg-background-canvas text-text-primary">
      <div className="flex min-h-screen lg:min-h-inset-body flex-col">

      <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[300px_minmax(0,1fr)]">
      {/* รายการสถานการณ์ (desktop) — เลือกได้ก่อนเริ่มคุย; เปลี่ยนกลางบทไม่ได้ ต้องกด "เริ่มใหม่" ก่อน */}
      <aside aria-label={t("chat.scenarioTitle")} className="hidden flex-col gap-1 border-r border-border-subtle bg-background-subtle/60 px-3.5 py-5 lg:flex lg:sticky lg:top-(--wds-sidebar-inset-header-height) lg:h-inset-body lg:overflow-y-auto">
        <span className="px-2.5 pb-2 text-caption font-semibold uppercase tracking-wide text-text-secondary">
          {t("chat.scenarioTitle")} · {CHAT_SCENARIOS.length}
        </span>
        {CHAT_SCENARIOS.map((sc) => {
          const on = sc.id === scenario
          const locked = !on && (msgs.length > 0 || pending)
          return (
            <button
              key={sc.id}
              type="button"
              aria-pressed={on}
              disabled={locked}
              title={locked ? t("chat.reset") : undefined}
              onClick={() => setScenario(sc.id)}
              className={cn(
                "flex items-center gap-2.5 rounded-container-md px-2.5 py-2 text-left text-body-sm transition-colors",
                on ? "bg-surface-card font-semibold text-text-primary shadow-sm" : "text-text-primary hover:bg-background-subtle",
                locked && "cursor-not-allowed text-text-disabled hover:bg-transparent",
              )}
            >
              <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-container-sm border border-border-subtle bg-surface-card">
                <ScenarioGlyph id={sc.id} />
              </span>
              <span className="min-w-0 truncate">{t(CHAT_SCENARIO_LABEL_KEY[sc.id])}</span>
            </button>
          )
        })}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
      {/* หัวบทสนทนา (desktop) — สถานการณ์ + ระดับ + เริ่มใหม่ */}
      <div className="hidden items-center gap-3.5 border-b border-border-subtle bg-surface-card px-7 py-4 lg:flex">
        <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-container-md bg-background-subtle">
          <ScenarioIcon size="md" aria-hidden />
        </span>
        <div className="min-w-0">
          <b className="font-semibold">{t(CHAT_SCENARIO_LABEL_KEY[scenario])}</b>
          <div className="text-caption text-text-secondary">{t(CHAT_LEVEL_LABEL_KEY[level])}</div>
        </div>
        <span className="flex-1" />
        <Button type="button" variant="secondary" size="sm" onClick={reset} disabled={msgs.length === 0 && !pending} className="gap-1.5">
          <RotateCcwIcon size="sm" aria-hidden /> {t("chat.reset")}
        </Button>
      </div>

      <main className="relative z-base mx-auto w-full max-w-3xl flex-1 px-4 md:px-6 py-6 flex flex-col gap-4">
        {/* ปุ่มควบคุมการคุย (เดิมอยู่บน header ของหน้า — ตอนนี้แถบบนใช้ร่วมทุกหน้า) */}
        <div className="flex items-center justify-end gap-1">
          <IconButton label={t("chat.handsFree")} size="sm" variant="secondary" icon={<HeadphonesIcon size="sm"  />} type="button" onClick={toggleHandsFree} aria-pressed={handsFree} />
          {iconToggle(autoSpeak, () => setAutoSpeak(!autoSpeak), t("chat.autoSpeak"), autoSpeak ? <Volume2Icon size="sm"  /> : <VolumeXIcon size="sm"  />)}
          {iconToggle(aiVoice, () => setAiVoice(!aiVoice), t("chat.aiVoice"), <SparklesIcon size="sm"  />)}
          {iconToggle(showThai, () => setShowThai(!showThai), t("chat.showThai"), <LanguagesIcon size="sm"  />)}
          <IconButton label={t("chat.reset")} size="sm" variant="ghost" icon={<RotateCcwIcon size="sm"  />} type="button" onClick={reset} disabled={msgs.length === 0 && !pending} />
        </div>
        {msgs.length === 0 && !pending ? (
          <div className="mx-auto flex w-full max-w-lg flex-col items-center gap-5 py-10 text-center">
            <div aria-hidden className="w-full max-w-60">
              <ConversationIllustration />
            </div>
            <div className="flex flex-col gap-1">
              <p className="font-display text-heading-md">{t("chat.emptyTitle", { lang: language?.label ?? lang })}</p>
              <p className="text-body-sm text-text-secondary">{t("chat.emptyHint", { lang: language?.label ?? lang })}</p>
            </div>

            {/* เลือกสถานการณ์ — AI เล่นบทตามนั้น (คุยอิสระ = ไม่มีบท) */}
            <RadioGroup
              legend={t("chat.scenarioTitle")}
              orientation="horizontal"
              variant="card"
              value={scenario}
              onValueChange={(v) => setScenario(v as typeof scenario)}
              className="w-full lg:hidden"
            >
              {CHAT_SCENARIOS.map((sc) => (
                <Radio key={sc.id} value={sc.id} label={
                    <span className="inline-flex items-center gap-1.5">
                      <ScenarioGlyph id={sc.id} />
                      {t(CHAT_SCENARIO_LABEL_KEY[sc.id])}
                    </span>
                  } />
              ))}
            </RadioGroup>

            {/* ระดับ — คุมความยากของคำ/ความยาวประโยคที่ AI ใช้ */}
            <div className="flex w-full flex-col gap-2">
              <span className="text-label-md text-text-primary">{t("chat.levelTitle")}</span>
              <SegmentedControl
                aria-label={t("chat.levelTitle")}
                fullWidth
                size="sm"
                value={level}
                onValueChange={(v) => setLevel(v as typeof level)}
                options={CHAT_LEVELS.map((lv) => ({ value: lv, label: t(CHAT_LEVEL_LABEL_KEY[lv]) }))}
              />
            </div>

            <Button type="button"  onClick={() => void request([])} disabled={!online}>
              {t("chat.start")}
            </Button>
            <p className="text-caption text-text-secondary">{t("chat.notSaved")}</p>
          </div>
        ) : (
          // ป้ายบอกสถานการณ์/ระดับของบทนี้ — เปลี่ยนได้ด้วย "เริ่มใหม่"
          <p className="self-center rounded-pill bg-background-subtle px-3 py-1 text-caption text-text-secondary lg:hidden">
            <span className="inline-flex items-center gap-1.5">
              <ScenarioIcon size="sm" aria-hidden />
              {t(CHAT_SCENARIO_LABEL_KEY[scenario])} · {t(CHAT_LEVEL_LABEL_KEY[level])}
            </span>
          </p>
        )}

        {msgs.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="flex flex-col items-end gap-1.5">
              <div className="flex max-w-11/12 items-start justify-end gap-2.5">
                <div className="rounded-container-lg rounded-br-control-md bg-text-primary px-4 py-2.5 text-text-inverse whitespace-pre-wrap break-words">
                  {m.text}
                </div>
                <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-pill bg-background-brand-subtle text-caption font-semibold text-text-brand">{t("chat.me")}</span>
              </div>
              {m.correction && (
                <div className="max-w-5/6 rounded-container-md border border-border-subtle border-l-(length:--wds-border-width-strong) border-l-label-warning-solid bg-surface-card px-4 py-3 text-body-sm">
                  <div className="flex items-start gap-1.5">
                    <div className="flex-1">
                      <p className="flex items-center gap-1.5 text-caption font-semibold text-label-warning-foreground">
                        <SparklesIcon size="sm" aria-hidden />
                        {hasThai(m.text) ? t("chat.translationLabel", { lang: language?.label ?? lang }) : t("chat.correctionLabel")}
                      </p>
                      <p className="text-text-primary">{m.correction}</p>
                      {m.correctionNote && <p className="mt-0.5 text-caption text-text-secondary">{m.correctionNote}</p>}
                      <SayAgain target={m.correction} lang={language?.tts ?? "en-US"} onStart={stopAllAudio} onScored={(score) => markSaid(m.id, score)} />
                      {failedIds.has(m.id) && !savedIds.has(m.id) && correctionThaiOf(m) && (
                        <p role="status" className="mt-1.5 text-caption font-semibold text-text-brand">{t("chat.offerSave")}</p>
                      )}
                      {correctionThaiOf(m) && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="mt-1.5 h-7 px-2"
                          disabled={savedIds.has(m.id) || savingId === m.id}
                          onClick={() => void saveCorrection(m)}
                        >
                          {savedIds.has(m.id)
                            ? <><CheckIcon size="sm" aria-hidden /> {t("common.saved")}</>
                            : savingId === m.id
                              ? <Spinner />
                              : <><PlusIcon size="sm" aria-hidden /> {t("chat.saveCorrection")}</>}
                        </Button>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 shrink-0"
                      onClick={() => void say(m.correction!)}
                      aria-label={t("chat.listenCorrection")}
                    >
                      {voice.loadingText === m.correction ? <Spinner  /> : <Volume2Icon size="sm"  />}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div key={m.id} className="flex items-start gap-2.5">
              <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-pill bg-label-success-background text-caption font-semibold text-label-success-foreground">AI</span>
              <div className="max-w-5/6 rounded-container-lg rounded-bl-control-md border border-border-subtle bg-surface-card px-4 py-2.5">
                <p className="font-display text-heading-sm font-normal leading-snug text-text-primary whitespace-pre-wrap break-words">{m.text}</p>
                {m.reading && <p className="mt-0.5 text-caption text-text-secondary">{m.reading}</p>}
                {showThai && m.thai && <p className="mt-1 text-body-sm text-text-secondary border-t border-border-subtle pt-1">{m.thai}</p>}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0 shrink-0 mt-1"
                onClick={() => void say(m.text)}
                aria-label={t("chat.listenReply")}
              >
                {voice.loadingText === m.text ? <Spinner  /> : <Volume2Icon size="sm"  />}
              </Button>
              {m.thai && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0 shrink-0 mt-1"
                  onClick={() => void saveAiReply(m)}
                  disabled={savedIds.has(m.id) || savingId === m.id}
                  aria-label={savedIds.has(m.id) ? t("common.saved") : t("chat.saveReply")}
                >
                  {savedIds.has(m.id) ? <CheckIcon size="sm" /> : savingId === m.id ? <Spinner /> : <PlusIcon size="sm" />}
                </Button>
              )}
            </div>
          ),
        )}

        {pending && (
          <p className="flex items-center gap-2 text-body-sm text-text-secondary" aria-live="polite">
            <Spinner  /> {t("chat.thinking")}
          </p>
        )}

        {error && (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-body-sm text-feedback-danger-foreground">
            <AlertCircleIcon size="sm" className="shrink-0" />
            <span>{error}</span>
            {canRetry && (
              <Button type="button" variant="secondary" size="sm" onClick={() => void request(msgs)}>
                {t("common.retry")}
              </Button>
            )}
          </div>
        )}
        <div ref={bottomRef} />
      </main>

      {/* ช่องพิมพ์ติดล่าง — Enter ส่ง (form submit), ไมค์ใน VoiceInput ฟังเป็นภาษาเป้าหมาย */}
      <footer className="sticky bottom-0 z-sticky border-t border-border-subtle bg-surface-card/95 backdrop-blur">
        {/* แถบสถานะโหมดคุยต่อเนื่อง — บอกว่าตอนนี้ถึงตาใคร + ทางลัดข้าม/เริ่มพูด */}
        {handsFree && (
          <div className="mx-auto flex w-full max-w-3xl items-center justify-center gap-2 px-4 md:px-6 pt-3 text-body-sm" aria-live="polite">
            {!rec.supported ? (
              <span className="text-text-secondary">{t("speak.unsupportedToast")}</span>
            ) : rec.error === "not-allowed" ? (
              <span className="text-feedback-danger-foreground">{t("speak.micDenied")}</span>
            ) : pending ? (
              <span className="flex items-center gap-2 text-text-secondary"><Spinner  /> {t("chat.thinking")}</span>
            ) : rec.isListening ? (
              <Button type="button" variant="secondary" size="sm" className="gap-2" onClick={() => rec.stop()}>
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full rounded-pill bg-feedback-danger-solid animate-ping" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-pill bg-feedback-danger-solid" />
                </span>
                {t("chat.hfListening")}
              </Button>
            ) : speaking ? (
              <Button type="button" variant="secondary" size="sm" className="gap-2" onClick={skipAndListen}>
                <Volume2Icon size="sm" className="animate-pulse" /> {t("chat.hfSpeaking")}
              </Button>
            ) : (
              <Button type="button" size="sm" className="gap-2" onClick={skipAndListen} disabled={!online}>
                <MicIcon size="sm"  /> {t("chat.hfIdle")}
              </Button>
            )}
          </div>
        )}
        {msgs.length > 0 && msgs[msgs.length - 1].role === "ai" && !pending && online && (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 px-4 pt-3 md:px-6">
            {hint && hint.forLen === msgs.length ? (
              <ul aria-label={t("chat.hintTitle")} className="flex flex-col gap-1.5">
                {hint.items.map((h) => (
                  <li key={h.text}>
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(h.text.slice(0, CHAT_LIMIT.message))
                        setHint(null)
                      }}
                      className="w-full rounded-container-md border border-border-subtle bg-surface-card px-3 py-2 text-left transition-colors hover:bg-background-subtle"
                    >
                      <span className="block text-body-sm text-text-primary">{h.text}</span>
                      {h.reading && <span className="block text-caption text-text-secondary">{h.reading}</span>}
                      {h.thai && <span className="block text-caption text-text-secondary">{h.thai}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Button type="button" variant="ghost" size="sm" className="w-fit gap-1.5" onClick={() => void askHint()} disabled={hintLoading}>
                {hintLoading ? <Spinner /> : <SparklesIcon size="sm" aria-hidden />} {t("chat.hint")}
              </Button>
            )}
          </div>
        )}
        <form onSubmit={send} className="mx-auto flex w-full max-w-3xl items-center gap-2 px-4 md:px-6 py-3">
          <div className="flex-1">
            <VoiceInput
              value={draft}
              onChange={(v) => setDraft(v.slice(0, CHAT_LIMIT.message))}
              lang={language?.tts ?? "en-US"}
              placeholder={online ? t("chat.placeholder", { lang: language?.label ?? lang }) : t("chat.offline")}
              disabled={!online}
              onFinalResult={sendSpoken}
              onListenStart={stopAllAudio}
            />
          </div>
          <IconButton label={t("chat.send")} size="md" variant="ghost" icon={<SendIcon size="sm"  />} type="submit" disabled={!draft.trim() || pending || !online} />
        </form>
      </footer>
      </div>
      </div>
      </div>
    </div>
  )
}
