"use client"

// แผง "วันนี้" ของหน้าคลัง (โทน Claude clean) — สิ่งแรกที่ผู้เรียนเห็นเมื่อเปิดแอป:
// คำทักทาย + จำนวนการ์ดที่รอวันนี้ + ปุ่มเริ่มทบทวน (ปุ่มหลักปุ่มเดียว) → ตัวเลขความจำ → ประโยคของวันนี้ → หมวดสถานการณ์
// desktop: คอลัมน์ซ้ายของหน้าคลัง (scroll ในตัวเอง) / มือถือ: ซ้อนบนสุด หมวดเป็นแถบเลื่อนแนวนอน
// ตัวเลขทั้งหมดคิดใน lib/today.ts (pure) — ที่นี่แค่จัดวาง

import { useMemo, useState } from "react"
import { AlertCircleIcon, BedDoubleIcon, BriefcaseIcon, CloudSunIcon, FlameIcon, HandIcon, HeartPulseIcon, PhoneIcon, PlaneIcon, PresentationIcon, ShoppingBagIcon, SunIcon, TagsIcon, UtensilsIcon, Volume2Icon } from "@pongpakbn/icons"
import type { ComponentType } from 'react'
import type { IconProps } from "@pongpakbn/icons"
import { Button } from "@/components/ui/button"
import ShowPhraseDialog from "@/components/shared/ShowPhraseDialog"
import { useI18n } from "@/components/shared/I18nProvider"
import { todayBangkok } from "@/lib/article"
import { computeStreak, type ReviewLogEntry } from "@/lib/streak"
import {
  LEECH_FILTER, dayPartBangkok, estimateMinutes, leechCount, memoryCounts, phraseOfDay, situationKey, situations, todayQueueCount,
} from "@/lib/today"
import { useDailyGoal, useNewPerDay } from "@/lib/use-review-settings"
import { cn } from "@/lib/utils"
import type { LangData } from "@/lib/types"

// ไอคอนต่อหมวด (presentation ล้วน) — หมวดที่ไม่รู้จักใช้ป้าย Tag
const SITUATION_ICONS: Record<string, ComponentType<IconProps>> = {
  intro: HandIcon,
  daily: SunIcon,
  restaurant: UtensilsIcon,
  shopping: ShoppingBagIcon,
  travel: PlaneIcon,
  hotel: BedDoubleIcon,
  work: BriefcaseIcon,
  phone: PhoneIcon,
  health: HeartPulseIcon,
  weather: CloudSunIcon,
}

type TodayPanelProps = {
  corpus: LangData
  reviewLog: ReviewLogEntry[]
  situation: string | null
  onPickSituation: (id: string | null) => void
  onStart: () => void
  onSpeak: (text: string) => void
  className?: string
}

export default function TodayPanel({ corpus, reviewLog, situation, onPickSituation, onStart, onSpeak, className }: TodayPanelProps) {
  const { t } = useI18n()
  const [newPerDay] = useNewPerDay()
  const [dailyGoal] = useDailyGoal()

  const today = todayBangkok()
  const queue = todayQueueCount(corpus, newPerDay)
  const counts = useMemo(() => memoryCounts(corpus), [corpus])
  const phrase = useMemo(() => phraseOfDay(corpus.sentences, today), [corpus, today])
  const groups = useMemo(() => situations(corpus.sentences), [corpus])
  const leeches = useMemo(() => leechCount(corpus), [corpus])
  const streak = computeStreak(reviewLog, today, dailyGoal).streak
  const part = dayPartBangkok()
  const greeting = part === "morning" ? t("today.greetingMorning") : part === "afternoon" ? t("today.greetingAfternoon") : t("today.greetingEvening")
  const [showOpen, setShowOpen] = useState(false)
  const labelOf = (id: string) => {
    const key = situationKey(id)
    return key ? t(key) : id
  }

  return (
    <aside className={cn("flex flex-col gap-4 lg:gap-6", className)}>
      {/* คำทักทาย + งานวันนี้ — มือถือย่อเหลือ 2 บรรทัด + ปุ่ม (ให้การ์ดขึ้นเร็ว) ตัวเลขความจำโชว์เฉพาะ desktop */}
      <div className="flex flex-col gap-3">
        <h2 className="font-display text-heading-md lg:text-heading-lg leading-snug font-normal">
          {greeting}
          <span className="block text-text-secondary">{queue > 0 ? t("today.queue", { n: queue }) : t("today.queueEmpty")}</span>
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={onStart} disabled={queue === 0} className="h-10 px-4 text-body-sm">
            {t("today.start")}
            {queue > 0 && <span className="opacity-60">· {t("today.minutes", { n: estimateMinutes(queue) })}</span>}
          </Button>
          {streak > 0 && (
            <span className="inline-flex items-center gap-1 text-body-sm text-text-secondary">
              <FlameIcon size="sm" aria-hidden className="text-streak" /> {t("today.streak", { n: streak })}
            </span>
          )}
        </div>
        <dl className="mt-1 hidden lg:grid grid-cols-3 gap-2 text-caption text-text-secondary">
          {([
            ["learning", counts.learning, t("today.statusLearning")],
            ["known", counts.known, t("today.statusKnown")],
            ["new", counts.new, t("today.statusNew")],
          ] as const).map(([key, n, label]) => (
            <div key={key}>
              <dd className="font-display text-heading-md text-text-primary tabular-nums">{n}</dd>
              <dt>{label}</dt>
            </div>
          ))}
        </dl>
      </div>

      {/* ประโยคของวันนี้ — มือถือซ่อน (ให้รายการขึ้นเร็ว) */}
      {phrase && (
        <div className="hidden lg:flex flex-col gap-1.5 rounded-container-md bg-background-subtle p-4">
          <span className="text-caption text-text-secondary">{t("today.phrase")}</span>
          <p className="font-display text-heading-sm leading-snug">“{phrase.sentence}”</p>
          <p className="text-body-sm text-text-secondary">
            {phrase.thai}
            {phrase.category ? ` · ${labelOf(phrase.category)}` : ""}
          </p>
          <div className="mt-1 flex gap-2">
            <Button variant="secondary" size="sm" className="w-fit" onClick={() => onSpeak(phrase.sentence)}>
              <Volume2Icon size="sm"  /> {t("today.listen")}
            </Button>
            <Button variant="secondary" size="sm" className="w-fit" onClick={() => setShowOpen(true)}>
              <PresentationIcon size="sm"  /> {t("show.menu")}
            </Button>
          </div>
          <ShowPhraseDialog open={showOpen} onOpenChange={setShowOpen} text={phrase.sentence} reading={phrase.reading} thai={phrase.thai} onSpeak={onSpeak} />
        </div>
      )}

      {/* หมวดสถานการณ์ — desktop รายการแนวตั้ง / มือถือแถบชิปเลื่อนแนวนอน */}
      {groups.length > 0 && (
        <nav aria-label={t("today.situations")} className="flex flex-col gap-2 min-w-0">
          <span className="hidden lg:block text-caption font-medium text-text-secondary">{t("today.situations")}</span>
          <div className="-mx-4 px-4 flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:mx-0 lg:px-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:pb-0">
            <SituationItem
              label={t("today.all")}
              count={corpus.sentences.length}
              active={situation === null}
              onClick={() => onPickSituation(null)}
            />
            {groups.map((g) => (
              <SituationItem
                key={g.id}
                icon={SITUATION_ICONS[g.id] ?? TagsIcon}
                label={labelOf(g.id)}
                count={g.count}
                knownPct={Math.round((g.known / g.count) * 100)}
                active={situation === g.id}
                onClick={() => onPickSituation(g.id)}
                knownLabel={t("today.knownPct", { n: Math.round((g.known / g.count) * 100) })}
              />
            ))}
            {/* คำยาก (ลืมบ่อย) — โผล่เมื่อมีจริงเท่านั้น ประโยค+คำศัพท์รวมกัน */}
            {leeches > 0 && (
              <SituationItem
                icon={AlertCircleIcon}
                label={t("today.leech")}
                count={leeches}
                active={situation === LEECH_FILTER}
                onClick={() => onPickSituation(LEECH_FILTER)}
                knownLabel={t("today.leechHint")}
              />
            )}
          </div>
        </nav>
      )}
    </aside>
  )
}

function SituationItem({ icon: Icon, label, count, knownPct, knownLabel, active, onClick }: {
  icon?: ComponentType<IconProps>
  label: string
  count: number
  knownPct?: number
  knownLabel?: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={knownLabel}
      className={cn(
        "group shrink-0 flex items-center gap-2 text-body-sm transition-colors",
        // มือถือ: ชิปมีกรอบ / desktop: แถวรายการเต็มกว้าง
        "rounded-pill border border-border-subtle px-3 py-1.5 lg:rounded-container-sm lg:border-0 lg:px-2.5 lg:py-2",
        active ? "bg-text-primary text-text-inverse lg:bg-background-subtle lg:text-text-primary lg:font-medium" : "text-text-secondary hover:bg-background-subtle hover:text-text-primary",
      )}
    >
      {Icon && <Icon aria-hidden size="sm" className="hidden lg:block shrink-0" />}
      <span className="whitespace-nowrap lg:flex-1 lg:text-left">{label}</span>
      <span className="hidden lg:flex items-center gap-2">
        {knownPct !== undefined && knownPct > 0 && (
          <span aria-hidden className="h-1 w-8 overflow-hidden rounded-pill bg-border-subtle">
            <span className="block h-full rounded-pill bg-(--lang-accent)" style={{ width: `${knownPct}%` }} />
          </span>
        )}
        <span className="w-6 text-right text-caption tabular-nums opacity-70">{count}</span>
      </span>
    </button>
  )
}
