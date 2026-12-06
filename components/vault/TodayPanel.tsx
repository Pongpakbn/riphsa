"use client"

// แผง "วันนี้" ของหน้าคลัง (ตาม mockup) — เป้ารายวัน (วงแหวน + streak) · ต้องทบทวนตอนนี้ (+ปุ่มเริ่ม + แถบสถานะ) ·
// % ที่จำได้ตามสถานการณ์ (กดกรองได้) · ประโยคของวันนี้ · โน้ตด่วน
// desktop: คอลัมน์ขวา scroll ในตัวเอง / มือถือ: ย่อเป็นการ์ดเดียวบนสุด (ต้องทบทวน · streak · เป้า · ปุ่มเริ่ม)
// ตัวเลขทั้งหมดคิดใน lib/today.ts และ lib/streak.ts (pure) — ที่นี่แค่จัดวาง

import { useMemo, useState } from "react"
import Link from "next/link"
import { AlertCircleIcon, BedDoubleIcon, BriefcaseIcon, CheckIcon, CloudSunIcon, FlameIcon, HandIcon, HeartPulseIcon, MessageCircleIcon, NewspaperIcon, PhoneIcon, PlaneIcon, PresentationIcon, ShoppingBagIcon, StickyNoteIcon, SunIcon, TagsIcon, UtensilsIcon, Volume2Icon } from "@pongpakbn/icons"
import type { ComponentType } from "react"
import type { IconProps } from "@pongpakbn/icons"
import { Button } from "@pongpakbn/ui"
import ShowPhraseDialog from "@/components/shared/ShowPhraseDialog"
import { useI18n } from "@/components/shared/I18nProvider"
import { todayBangkok } from "@/lib/article"
import { articleReadKey, isArticleReadToday } from "@/lib/article-read"
import { useLocalStorage } from "@/lib/use-local-storage"
import { dayMonthLabel } from "@/lib/date-labels"
import { computeStreak, type ReviewLogEntry } from "@/lib/streak"
import {
  LEECH_FILTER, estimateMinutes, leechCount, memoryCounts, phraseOfDay, situationKey, situations, todayQueueCount,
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
  lang: string // ภาษาที่กำลังดู — ลิงก์บทความ/คุย AI ไปภาษาเดียวกัน
  online: boolean // บทความกับคุย AI ต้องใช้เน็ต → ออฟไลน์ปิดลิงก์
  reviewLog: ReviewLogEntry[]
  situation: string | null
  onPickSituation: (id: string | null) => void
  onStart: () => void
  onSpeak: (text: string) => void
  scratchpad: string
  onOpenScratchpad: () => void
  className?: string
}

const card = "rounded-container-lg border border-border-subtle bg-surface-card"

// วงแหวนเป้ารายวัน — r=15.5 → เส้นรอบวง ≈ 97.4 (ตรงกับ mockup)
export function GoalRing({ done, goal }: { done: number; goal: number }) {
  const pct = goal > 0 ? Math.min(1, done / goal) : 0
  return (
    <div className="relative size-21 shrink-0" role="img" aria-label={`${done}/${goal}`}>
      <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="18" cy="18" r="15.5" fill="none" strokeWidth="3.5" className="stroke-border-subtle" />
        <circle cx="18" cy="18" r="15.5" fill="none" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${(pct * 97.4).toFixed(1)} 97.4`} className="stroke-text-brand" />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center font-bold leading-none">
        <span className="text-heading-sm tabular-nums">
          {done}
          <small className="mt-0.5 block text-caption font-medium text-text-secondary">/ {goal}</small>
        </span>
      </div>
    </div>
  )
}

export default function TodayPanel({ corpus, lang, online, reviewLog, situation, onPickSituation, onStart, onSpeak, scratchpad, onOpenScratchpad, className }: TodayPanelProps) {
  const { t, locale } = useI18n()
  const [newPerDay] = useNewPerDay()
  const [dailyGoal] = useDailyGoal()

  const today = todayBangkok()
  const queue = todayQueueCount(corpus, newPerDay)
  const counts = useMemo(() => memoryCounts(corpus), [corpus])
  const phrase = useMemo(() => phraseOfDay(corpus.sentences, today), [corpus, today])
  const groups = useMemo(() => situations(corpus.sentences), [corpus])
  const leeches = useMemo(() => leechCount(corpus), [corpus])
  const { streak, todayCount, goalMet } = computeStreak(reviewLog, today, dailyGoal)
  const [showOpen, setShowOpen] = useState(false)
  const [readOn] = useLocalStorage<string>(articleReadKey(lang), "")
  const articleRead = isArticleReadToday(readOn, today)
  const labelOf = (id: string) => {
    const key = situationKey(id)
    return key ? t(key) : id
  }
  // ป้ายวันที่ตายตัว (ไม่ใช้ Intl — ICU ของ server/เบราว์เซอร์ย่อวันไม่ตรงกัน → hydration mismatch) ดู lib/date-labels.ts
  const dateLabel = dayMonthLabel(locale, today)
  const total = counts.new + counts.learning + counts.known

  return (
    <>
      {/* ===== มือถือ: การ์ดเดียวย่อ ===== */}
      <section aria-label={t("today.title")} className={cn("flex flex-col gap-3 rounded-container-lg bg-surface-inverse px-4 py-3.5 text-text-inverse lg:hidden", className)}>
        <div className="flex items-center gap-3">
        <div className="min-w-0">
          <div className="text-caption">{t("today.dueNow")}</div>
          <div className="text-heading-md font-bold leading-none tabular-nums">{queue} <span className="text-body-sm font-medium">{t("today.cardsUnit")}</span></div>
        </div>
        <span className="flex-1" />
        <div className="text-right text-caption">
          {streak > 0 && <div className="flex items-center justify-end gap-1"><FlameIcon size="sm" aria-hidden />{t("today.streak", { n: streak })}</div>}
          <div className="tabular-nums">{todayCount}/{dailyGoal}</div>
        </div>
        <Button variant="secondary" size="sm" onClick={onStart} disabled={queue === 0} className="shrink-0">
          {t("today.start")}
        </Button>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-text-inverse/20 pt-2.5 text-caption">
          <Link href={`/article?lang=${lang}`} aria-disabled={!online} tabIndex={online ? undefined : -1} className={cn("inline-flex items-center gap-1.5 underline-offset-2 hover:underline", !online && "pointer-events-none text-text-disabled")}>
            {articleRead ? <CheckIcon size="sm" aria-hidden /> : <NewspaperIcon size="sm" aria-hidden />}
            {articleRead ? t("today.articleDone") : t("today.readArticle")}
          </Link>
          <Link href={`/chat?lang=${lang}`} aria-disabled={!online} tabIndex={online ? undefined : -1} className={cn("inline-flex items-center gap-1.5 underline-offset-2 hover:underline", !online && "pointer-events-none text-text-disabled")}>
            <MessageCircleIcon size="sm" aria-hidden /> {t("today.practiseChat")}
          </Link>
        </div>
      </section>

      {/* ===== desktop: แผงขวา ===== */}
      <aside aria-label={t("today.title")} className={cn("hidden flex-col gap-4 overflow-y-auto border-l border-border-subtle bg-background-subtle/60 px-5 py-5 lg:flex", className)}>
        <h2 className="flex items-baseline gap-2 text-body-md font-semibold">
          {t("today.title")} <span className="text-caption font-normal text-text-secondary">{dateLabel}</span>
        </h2>

        <div className={cn(card, "flex items-center gap-4 p-4")}>
          <GoalRing done={todayCount} goal={dailyGoal} />
          <div className="min-w-0">
            <div className="font-semibold">{t("today.dailyGoal")}</div>
            <div className="mb-2 mt-0.5 text-caption text-text-secondary">{goalMet ? t("today.goalDone") : t("today.goalLeft", { n: Math.max(0, dailyGoal - todayCount) })}</div>
            {streak > 0 && (
              <span className="inline-flex items-center gap-1.5 text-body-sm font-semibold text-text-brand">
                <FlameIcon size="sm" aria-hidden /> {t("today.streak", { n: streak })}
              </span>
            )}
          </div>
        </div>

        <div className={cn(card, "flex flex-col gap-3 p-4")}>
          <div className="flex items-end justify-between gap-2">
            <div>
              <div className="text-caption text-text-secondary">{t("today.dueNow")}</div>
              <div className="text-heading-lg font-bold leading-none tabular-nums">
                {queue} <span className="text-body-sm font-medium text-text-secondary">{t("today.cardsUnit")}</span>
              </div>
            </div>
            <Button size="sm" onClick={onStart} disabled={queue === 0}>
              {t("today.start")}
            </Button>
          </div>
          {queue > 0 && <div className="text-caption text-text-secondary">{t("today.minutes", { n: estimateMinutes(queue) })}</div>}
          {total > 0 && (
            <div role="img" aria-label={`${t("today.statusNew")} ${counts.new}, ${t("today.statusLearning")} ${counts.learning}, ${t("today.statusKnown")} ${counts.known}`} className="flex h-2 gap-0.5 overflow-hidden rounded-pill">
              <i className="bg-label-info-solid" style={{ flex: counts.new }} />
              <i className="bg-label-warning-solid" style={{ flex: counts.learning }} />
              <i className="bg-label-success-solid" style={{ flex: counts.known }} />
            </div>
          )}
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-caption text-text-secondary">
            <Legend color="bg-label-info-solid" label={t("today.statusNew")} n={counts.new} />
            <Legend color="bg-label-warning-solid" label={t("today.statusLearning")} n={counts.learning} />
            <Legend color="bg-label-success-solid" label={t("today.statusKnown")} n={counts.known} />
            {leeches > 0 && <Legend color="bg-label-danger-solid" label={t("today.leech")} n={leeches} />}
          </div>
        </div>

        <div className={cn(card, "flex flex-col gap-1 p-4")}>
          <div className="mb-1.5 text-caption font-semibold">{t("today.plan")}</div>
          <PlanLink href={`/article?lang=${lang}`} disabled={!online} done={articleRead} icon={<NewspaperIcon size="sm" aria-hidden />} label={articleRead ? t("today.articleDone") : t("today.readArticle")} />
          <PlanLink href={`/chat?lang=${lang}`} disabled={!online} done={false} icon={<MessageCircleIcon size="sm" aria-hidden />} label={t("today.practiseChat")} />
        </div>

        {groups.length > 0 && (
          <nav aria-label={t("today.situations")} className={cn(card, "flex flex-col gap-1 p-4")}>
            <div className="mb-1.5 flex justify-between text-caption">
              <b className="font-semibold">{t("today.knownBySituation")}</b>
              <span className="text-text-secondary">{groups.length}</span>
            </div>
            {groups.map((g) => {
              const Icon = SITUATION_ICONS[g.id] ?? TagsIcon
              const pct = Math.round((g.known / g.count) * 100)
              const active = situation === g.id
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onPickSituation(active ? null : g.id)}
                  aria-pressed={active}
                  title={t("today.knownPct", { n: pct })}
                  className={cn("grid grid-cols-[18px_1fr_38px] items-center gap-2 rounded-control-md px-1.5 py-1 text-left text-caption transition-colors", active ? "bg-background-subtle font-semibold" : "hover:bg-background-subtle")}
                >
                  <Icon size="sm" aria-hidden className="text-text-secondary" />
                  <span className="min-w-0">
                    <span className="block truncate">{labelOf(g.id)}</span>
                    <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-pill bg-border-subtle">
                      <i className={cn("block h-full rounded-pill", pct < 30 ? "bg-label-danger-solid" : "bg-label-success-solid")} style={{ width: `${pct}%` }} />
                    </span>
                  </span>
                  <span className="text-right tabular-nums text-text-secondary">{pct}%</span>
                </button>
              )
            })}
            {leeches > 0 && (
              <button
                type="button"
                onClick={() => onPickSituation(situation === LEECH_FILTER ? null : LEECH_FILTER)}
                aria-pressed={situation === LEECH_FILTER}
                title={t("today.leechHint")}
                className={cn("mt-1 flex items-center gap-2 rounded-control-md px-1.5 py-1 text-caption transition-colors", situation === LEECH_FILTER ? "bg-background-subtle font-semibold" : "hover:bg-background-subtle")}
              >
                <AlertCircleIcon size="sm" aria-hidden className="text-label-danger-foreground" />
                {t("today.leech")}
                <span className="ml-auto tabular-nums text-text-secondary">{leeches}</span>
              </button>
            )}
          </nav>
        )}

        {/* ประโยคของวันนี้ — เก็บไว้จากแผงเดิม (mockup ไม่มี แต่เป็นฟีเจอร์ที่ใช้อยู่) */}
        {phrase && (
          <div className={cn(card, "flex flex-col gap-1.5 p-4")}>
            <span className="text-caption text-text-secondary">{t("today.phrase")}</span>
            <p className="font-display text-heading-sm leading-snug text-balance">“{phrase.sentence}”</p>
            <p className="text-body-sm text-text-secondary">
              {phrase.thai}
              {phrase.category ? ` · ${labelOf(phrase.category)}` : ""}
            </p>
            {/* แผง "วันนี้" กว้างแค่ 320px — ปุ่มสองปุ่ม (โดยเฉพาะป้ายไทยที่ยาวกว่า) ล้นขอบการ์ดได้ → ให้ขึ้นบรรทัดใหม่แทนการทับขอบ */}
            <div className="mt-1 flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" className="w-fit" onClick={() => onSpeak(phrase.sentence)}>
                <Volume2Icon size="sm" /> {t("today.listen")}
              </Button>
              <Button variant="secondary" size="sm" className="w-fit" onClick={() => setShowOpen(true)}>
                <PresentationIcon size="sm" /> {t("show.menu")}
              </Button>
            </div>
            <ShowPhraseDialog open={showOpen} onOpenChange={setShowOpen} text={phrase.sentence} reading={phrase.reading} thai={phrase.thai} onSpeak={onSpeak} />
          </div>
        )}

        {scratchpad.trim() && (
          <button type="button" onClick={onOpenScratchpad} className={cn(card, "flex flex-col gap-1 p-4 text-left transition-colors hover:bg-background-subtle")}>
            <span className="flex items-center gap-1.5 text-body-sm font-semibold"><StickyNoteIcon size="sm" aria-hidden />{t("scratchpad.title")}</span>
            <span className="line-clamp-4 whitespace-pre-line text-caption leading-relaxed text-text-secondary">{scratchpad}</span>
          </button>
        )}
      </aside>
    </>
  )
}

// แถวในการ์ด "แผนวันนี้" — ลิงก์ไปหน้าบทความ/คุย AI; ทำเสร็จแล้วขึ้นติ๊กเขียว; ออฟไลน์ = กดไม่ได้
function PlanLink({ href, disabled, done, icon, label }: { href: string; disabled: boolean; done: boolean; icon: React.ReactNode; label: string }) {
  return (
    <Link
      href={href}
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : undefined}
      className={cn("flex items-center gap-2 rounded-control-md px-1.5 py-1.5 text-body-sm transition-colors hover:bg-background-subtle", disabled && "pointer-events-none text-text-disabled", done && "text-text-secondary")}
    >
      <span className={cn("text-text-secondary", done && "text-label-success-foreground")}>{done ? <CheckIcon size="sm" aria-hidden /> : icon}</span>
      {label}
    </Link>
  )
}

function Legend({ color, label, n }: { color: string; label: string; n: number }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <i aria-hidden className={cn("h-2 w-2 rounded-pill", color)} />
      {label} <span className="tabular-nums">{n}</span>
    </span>
  )
}
