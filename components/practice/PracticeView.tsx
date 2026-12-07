"use client"

// หน้า "ฝึกวันนี้" (มุมมองเริ่มต้นของ "/") — สามขั้นของวัน: ซ้อมพูด → คุยสักรอบ → อ่านบทความ
// ตัวเลขคิดใน lib/today.ts และ lib/streak.ts (pure) — ที่นี่แค่จัดวาง

import { useState, type ReactNode } from "react"
import Link from "next/link"
import { CheckIcon, FlameIcon, HomeIcon, MessageCircleIcon, NewspaperIcon, PresentationIcon, RotateCcwIcon, Volume2Icon } from "@pongpakbn/icons"
import { Button } from "@pongpakbn/ui"
import ChapterRow from "@/components/practice/ChapterRow"
import HabitCard from "@/components/practice/HabitCard"
import ShowPhraseDialog from "@/components/shared/ShowPhraseDialog"
import SpeakingStatsCard from "@/components/speak/SpeakingStatsCard"
import { useI18n } from "@/components/shared/I18nProvider"
import { GoalRing } from "@/components/vault/TodayPanel"
import { todayBangkok } from "@/lib/article"
import { articleReadKey, isArticleReadToday } from "@/lib/article-read"
import { chatPracticedKey } from "@/lib/chat-practiced"
import { dayMonthLabel } from "@/lib/date-labels"
import { computeStreak, type ReviewLogEntry } from "@/lib/streak"
import { estimateMinutes, phraseOfDay, todayQueueCount } from "@/lib/today"
import { useLocalStorage } from "@/lib/use-local-storage"
import { useDailyGoal, useListenOnce, useNewPerDay } from "@/lib/use-review-settings"
import { cn } from "@/lib/utils"
import type { LangData } from "@/lib/types"

type PracticeViewProps = {
  corpus: LangData
  lang: string
  online: boolean // คุย AI กับบทความต้องใช้เน็ต
  reviewLog: ReviewLogEntry[]
  onStart: () => void
  onSpeak: (text: string) => void
  onOpenLibrary: () => void
}

const card = "rounded-container-lg border border-border-subtle bg-surface-card"

export default function PracticeView({ corpus, lang, online, reviewLog, onStart, onSpeak, onOpenLibrary }: PracticeViewProps) {
  const { t, locale } = useI18n()
  const [newPerDay] = useNewPerDay()
  const [, setListenOnce] = useListenOnce()
  const startReview = (listen: boolean) => {
    setListenOnce(listen)
    onStart()
  }
  const [dailyGoal] = useDailyGoal()
  const today = todayBangkok()
  const queue = todayQueueCount(corpus, newPerDay)
  const { streak, todayCount, goalMet } = computeStreak(reviewLog, today, dailyGoal)
  const phrase = phraseOfDay(corpus.sentences, today)
  const [readOn] = useLocalStorage<string>(articleReadKey(lang), "")
  const [chattedOn] = useLocalStorage<string>(chatPracticedKey(lang), "")
  const [showOpen, setShowOpen] = useState(false)

  const reviewDone = goalMet || (queue === 0 && todayCount > 0)
  const chatDone = chattedOn === today
  const articleDone = isArticleReadToday(readOn, today)
  const doneCount = [reviewDone, chatDone, articleDone].filter(Boolean).length

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-5 pb-28 md:px-6 lg:pb-8">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-heading-md font-semibold tracking-tight">{t("practice.title")}</h2>
        <span className="text-caption text-text-secondary">{dayMonthLabel(locale, today)}</span>
        <span className="flex-1" />
        <span className="text-body-sm text-text-secondary tabular-nums">{t("practice.progress", { n: doneCount })}</span>
      </div>

      <div className={cn(card, "flex items-center gap-4 p-4")}>
        <GoalRing done={todayCount} goal={dailyGoal} />
        <div className="min-w-0">
          <div className="font-semibold">{t("today.dailyGoal")}</div>
          <div className="mt-0.5 text-caption text-text-secondary">{goalMet ? t("today.goalDone") : t("today.goalLeft", { n: Math.max(0, dailyGoal - todayCount) })}</div>
          {streak > 0 && (
            <span className="mt-1.5 inline-flex items-center gap-1.5 text-body-sm font-semibold text-text-brand">
              <FlameIcon size="sm" aria-hidden /> {t("today.streak", { n: streak })}
            </span>
          )}
        </div>
      </div>

      <ChapterRow sentences={corpus.sentences} lang={lang} />

      <ol className="flex flex-col gap-3">
        <Step
          done={reviewDone}
          icon={<RotateCcwIcon size="md" aria-hidden />}
          title={t("practice.speakTitle")}
          detail={queue > 0 ? t("practice.speakDetail", { n: queue, m: estimateMinutes(queue) }) : t("practice.speakEmpty")}
        >
          <div className="flex flex-col items-stretch gap-1">
            <Button type="button" onClick={() => startReview(false)} disabled={queue === 0}>{t("today.start")}</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => startReview(true)} disabled={queue === 0}>{t("practice.listenStart")}</Button>
          </div>
        </Step>
        <Step done={chatDone} icon={<MessageCircleIcon size="md" aria-hidden />} title={t("practice.chatTitle")} detail={online ? t("practice.chatDetail") : t("practice.needsNet")}>
          <StepLink href={`/chat?lang=${lang}`} disabled={!online} label={t("practice.chatGo")} />
        </Step>
        <Step done={articleDone} icon={<NewspaperIcon size="md" aria-hidden />} title={t("practice.articleTitle")} detail={online ? t("practice.articleDetail") : t("practice.needsNet")}>
          <StepLink href={`/article?lang=${lang}`} disabled={!online} label={t("practice.articleGo")} />
        </Step>
      </ol>

      <SpeakingStatsCard />

      <HabitCard lang={lang} />

      {phrase && (
        <div className={cn(card, "flex flex-col gap-1.5 p-4")}>
          <span className="text-caption text-text-secondary">{t("today.phrase")}</span>
          <p className="font-display text-heading-sm leading-snug text-balance">“{phrase.sentence}”</p>
          <p className="text-body-sm text-text-secondary">{phrase.thai}</p>
          <div className="mt-1 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => onSpeak(phrase.sentence)}>
              <Volume2Icon size="sm" /> {t("today.listen")}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setShowOpen(true)}>
              <PresentationIcon size="sm" /> {t("show.menu")}
            </Button>
          </div>
          <ShowPhraseDialog open={showOpen} onOpenChange={setShowOpen} text={phrase.sentence} reading={phrase.reading} thai={phrase.thai} onSpeak={onSpeak} />
        </div>
      )}

      <Button type="button" variant="ghost" className="mx-auto gap-1.5" onClick={onOpenLibrary}>
        <HomeIcon size="sm" aria-hidden /> {t("practice.openLibrary")}
      </Button>
    </main>
  )
}

function Step({ done, icon, title, detail, children }: { done: boolean; icon: ReactNode; title: string; detail: string; children: ReactNode }) {
  const { t } = useI18n()
  return (
    <li data-done={done || undefined} className={cn(card, "flex flex-wrap items-center gap-3 p-4")}>
      <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-pill", done ? "bg-label-success-background text-label-success-foreground" : "bg-background-subtle text-text-secondary")}>
        {done ? <CheckIcon size="md" aria-label={t("practice.done")} /> : icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{title}</div>
        <div className="text-caption text-text-secondary">{detail}</div>
      </div>
      {children}
    </li>
  )
}

function StepLink({ href, disabled, label }: { href: string; disabled: boolean; label: string }) {
  return (
    <Link
      href={href}
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : undefined}
      className={cn("wds-focus-ring rounded-control-md border border-border-default px-4 py-2 text-body-sm font-medium transition-colors hover:bg-background-subtle", disabled && "pointer-events-none text-text-disabled")}
    >
      {label}
    </Link>
  )
}
