"use client"

// หน้าคุยกับ AI — ฝึกสนทนาแบบผลัดกันพูด: พิมพ์/พูด (STT ผ่าน VoiceInput) → AI ตอบในภาษาเป้าหมาย
// พร้อมคำอ่าน + คำแปลไทย และ "พูดแบบนี้เป็นธรรมชาติกว่า" ใต้ข้อความของผู้ใช้ → อ่านออกเสียงด้วย TTS เดิม (useSpeak)
// ไม่เก็บประวัติที่ไหนเลย (ตามที่ออกแบบ) — ออกจากหน้า/รีเฟรช = เริ่มใหม่; เก็บแค่ค่าตั้ง (อ่านอัตโนมัติ/แสดงคำแปล)
// เรียก AI ผ่าน server action chatReply (lib/gemini.ts) เท่านั้น — budget ฝั่ง client เหมือน lookup

import { useEffect, useRef, useState, type ComponentType } from "react"
import Link from "next/link"
import { AlertCircleIcon, ArrowLeftIcon, BedDoubleIcon, BriefcaseIcon, GlobeIcon, HandIcon, HeadphonesIcon, HeartPulseIcon, LanguagesIcon, MessageCircleIcon, MicIcon, PlaneIcon, RotateCcwIcon, SendIcon, ShoppingBagIcon, SparklesIcon, SunIcon, UtensilsIcon, Volume2Icon, VolumeXIcon } from "@pongpakbn/icons"
import type { IconProps } from "@pongpakbn/icons"
import { Spinner, IconButton } from "@pongpakbn/ui"
import { Button, buttonVariants } from "@/components/ui/button"
import { Radio, RadioGroup, SegmentedControl } from "@pongpakbn/ui"
import { AppRail } from "@/components/layout/AppNav"
import ThemeToggle from "@/components/shared/ThemeToggle"
import LanguageToggle from "@/components/shared/LanguageToggle"
import Flag from "@/components/shared/Flag"
import { VoiceInput } from "@/components/speak/VoiceInput"
import { useI18n } from "@/components/shared/I18nProvider"
import { chatReply } from "@/lib/gemini"
import type { ChatLevel, ChatScenarioId, ChatTurn } from "@/lib/chat"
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

type UserMsg = { id: number; role: "user"; text: string; correction?: string; correctionNote?: string }
type AiMsg = { id: number; role: "ai"; text: string; reading: string; thai: string }
type Msg = UserMsg | AiMsg

// ไอคอนประจำสถานการณ์ — ใช้ icon ของ design system แทน emoji (กฎ workspace: ห้าม emoji)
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
        next[next.length - 1] = { ...last, correction: reply.correction, correctionNote: reply.correctionNote }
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
    void request(next)
  }

  // ไมค์ของโหมดคุยต่อเนื่อง — instance แยกจากปุ่มไมค์ใน VoiceInput (singleton ใน hook กันฟังซ้อนกันเอง)
  // ผลระหว่างพูดเขียนลงช่องพิมพ์ให้เห็น / จบประโยค → ส่งเลย
  const rec = useSpeechRecognition(language?.tts ?? "en-US", {
    onResult: (text, isFinal) => {
      setDraft(text)
      if (isFinal && text) sendText(text)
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

  const reset = () => {
    reqId.current++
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
    <div className="relative min-h-screen bg-background-canvas text-text-primary">
      {/* แถบไอคอนซ้าย (desktop) — เมนู "คุย AI" ไฮไลต์ · จดด่วน/ตั้งค่าอยู่ที่หน้าคลัง */}
      <AppRail current="chat" activeCode={lang} online={online} dueCount={0} hasNote={false} onReview={() => { window.location.assign(`/review?lang=${lang}`) }} />
      <div className="flex min-h-screen flex-col lg:pl-[72px]">
      <header className="sticky top-0 z-40 bg-surface-card/95 backdrop-blur text-text-primary border-b border-border-subtle">
        {/* มือถือ: gap แคบ + ซ่อนชื่อหน้า (เหลือธง) — ปุ่ม 7 ตัวเต็มแถวกว้างเกิน 375px (วัดจริง ~507px) */}
        <div className="w-full px-4 md:px-6 flex items-center gap-1 sm:gap-3 h-16">
          <Link
            href="/"
            title={t("article.backHomeAria")}
            aria-label={t("article.backHomeAria")}
            className={cn(
              buttonVariants({ variant: "ghost" }), "h-9 px-2.5 sm:px-3 text-text-secondary",
            )}
          >
            <ArrowLeftIcon size="sm"  />
            <span className="hidden sm:inline text-caption font-medium">{t("article.backHomeLabel")}</span>
          </Link>
          <h1 className="font-display text-heading-sm font-semibold tracking-tight text-text-primary flex items-center gap-2">
            {language && <Flag cc={language.cc} />}
            <span className="hidden sm:inline">{t("chat.title")}</span>
          </h1>
          <div className="flex-1" />
          {/* เขียนเป็น JSX ตรงๆ (ไม่ผ่าน iconToggle) — react-hooks/refs ตีความการส่ง handler ที่แตะ ref เข้า helper ว่าอ่าน ref ตอน render */}
          <IconButton label={t("chat.handsFree")} size="sm" variant="secondary" icon={<HeadphonesIcon size="sm"  />} type="button" onClick={toggleHandsFree} aria-pressed={handsFree} />
          {iconToggle(autoSpeak, () => setAutoSpeak(!autoSpeak), t("chat.autoSpeak"), autoSpeak ? <Volume2Icon size="sm"  /> : <VolumeXIcon size="sm"  />)}
          {iconToggle(aiVoice, () => setAiVoice(!aiVoice), t("chat.aiVoice"), <SparklesIcon size="sm"  />)}
          {iconToggle(showThai, () => setShowThai(!showThai), t("chat.showThai"), <LanguagesIcon size="sm"  />)}
          <IconButton label={t("chat.reset")} size="sm" variant="ghost" icon={<RotateCcwIcon size="sm"  />} type="button" onClick={reset} disabled={msgs.length === 0 && !pending} />
          <ThemeToggle />
          <LanguageToggle />
        </div>
      </header>

      <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[300px_minmax(0,1fr)]">
      {/* รายการสถานการณ์ (desktop) — เลือกได้ก่อนเริ่มคุย; เปลี่ยนกลางบทไม่ได้ ต้องกด "เริ่มใหม่" ก่อน */}
      <aside aria-label={t("chat.scenarioTitle")} className="hidden flex-col gap-1 border-r border-border-subtle bg-background-subtle/60 px-3.5 py-5 lg:flex lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem)] lg:overflow-y-auto">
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
                locked && "opacity-40 cursor-not-allowed hover:bg-transparent",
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

      <main className="relative z-10 mx-auto w-full max-w-3xl flex-1 px-4 md:px-6 py-6 flex flex-col gap-4">
        {msgs.length === 0 && !pending ? (
          <div className="mx-auto flex w-full max-w-lg flex-col items-center gap-5 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-pill bg-background-subtle">
              <MessageCircleIcon size="md" aria-hidden className="text-text-secondary" />
            </span>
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
              <div className="flex max-w-[92%] items-start justify-end gap-2.5">
                <div className="rounded-container-lg rounded-br-control-md bg-text-primary px-4 py-2.5 text-text-inverse whitespace-pre-wrap break-words">
                  {m.text}
                </div>
                <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-pill bg-(--lang-accent)/15 text-caption font-semibold text-(--lang-accent-ink)">{t("chat.me")}</span>
              </div>
              {m.correction && (
                <div className="max-w-[85%] rounded-container-md border border-border-subtle border-l-[3px] border-l-label-warning-solid bg-surface-card px-4 py-3 text-body-sm">
                  <div className="flex items-start gap-1.5">
                    <div className="flex-1">
                      <p className="flex items-center gap-1.5 text-caption font-semibold text-label-warning-foreground">
                        <SparklesIcon size="sm" aria-hidden />
                        {hasThai(m.text) ? t("chat.translationLabel", { lang: language?.label ?? lang }) : t("chat.correctionLabel")}
                      </p>
                      <p className="text-text-primary">{m.correction}</p>
                      {m.correctionNote && <p className="mt-0.5 text-caption text-text-secondary">{m.correctionNote}</p>}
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
              <div className="max-w-[85%] rounded-container-lg rounded-bl-control-md border border-border-subtle bg-surface-card px-4 py-2.5">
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
              <Button type="button" variant="secondary" size="sm" className="h-7 text-caption" onClick={() => void request(msgs)}>
                {t("common.retry")}
              </Button>
            )}
          </div>
        )}
        <div ref={bottomRef} />
      </main>

      {/* ช่องพิมพ์ติดล่าง — Enter ส่ง (form submit), ไมค์ใน VoiceInput ฟังเป็นภาษาเป้าหมาย */}
      <footer className="sticky bottom-0 z-30 border-t border-border-subtle bg-surface-card/95 backdrop-blur">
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
                  <span className="absolute inline-flex h-full w-full rounded-pill bg-feedback-danger-solid opacity-75 animate-ping" />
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
        <form onSubmit={send} className="mx-auto flex w-full max-w-3xl items-center gap-2 px-4 md:px-6 py-3">
          <div className="flex-1">
            <VoiceInput
              value={draft}
              onChange={(v) => setDraft(v.slice(0, CHAT_LIMIT.message))}
              lang={language?.tts ?? "en-US"}
              placeholder={online ? t("chat.placeholder", { lang: language?.label ?? lang }) : t("chat.offline")}
              disabled={!online}
              onFinalResult={sendText}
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
