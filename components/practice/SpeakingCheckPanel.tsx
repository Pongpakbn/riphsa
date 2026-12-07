"use client"

// เนื้อในกล่องวัดผล: คำถาม 3 ข้อ → อัดเสียง → ฟังเทียบกับครั้งก่อน

import { useEffect, useMemo } from "react"
import { Button } from "@pongpakbn/ui"
import { MicIcon } from "@pongpakbn/icons"
import { useI18n } from "@/components/shared/I18nProvider"
import { todayBangkok } from "@/lib/article"
import { dayMonthLabel } from "@/lib/date-labels"
import { CHECK_QUESTIONS, daysUntilNextCheck, type SpeakingCheck } from "@/lib/speaking-check"
import { useSpeakingCheck } from "@/lib/use-speaking-check"
import { cn } from "@/lib/utils"

export default function SpeakingCheckPanel() {
  const { t } = useI18n()
  const { checks, recording, error, start, stop, remove } = useSpeakingCheck()
  const days = daysUntilNextCheck(checks.map((c) => c.date), todayBangkok())

  return (
    <div className="flex flex-col gap-3">
      <p className="text-body-sm text-text-secondary">{t("habit.checkHow")}</p>
      <ol className="list-decimal pl-5 text-body-md">
        {CHECK_QUESTIONS.map((q) => <li key={q}>{q}</li>)}
      </ol>
      <p className="text-caption text-text-secondary">{days === 0 ? t("habit.checkDue") : t("habit.checkNext", { n: days })}</p>
      <Button type="button" className="gap-2" aria-pressed={recording} onClick={() => (recording ? stop() : void start())}>
        <MicIcon size="md" aria-hidden className={cn(recording && "animate-pulse")} />
        {recording ? t("habit.stop") : t("habit.record")}
      </Button>
      {error && <p role="alert" className="text-caption text-feedback-danger-foreground">{error === "denied" ? t("speak.micDenied") : t("habit.recordFailed")}</p>}
      {checks.length > 0 && (
        <ul className="flex max-h-56 flex-col gap-2 overflow-y-auto border-t border-border-subtle pt-3">
          {checks.map((c) => <Recording key={c.date} check={c} onRemove={() => remove(c.date)} />)}
        </ul>
      )}
      <p className="text-caption text-text-secondary">{t("habit.checkPrivacy")}</p>
    </div>
  )
}

function Recording({ check, onRemove }: { check: SpeakingCheck; onRemove: () => void }) {
  const { locale, t } = useI18n()
  const url = useMemo(() => URL.createObjectURL(check.audio), [check.audio])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  const ext = check.audio.type.includes("mp4") ? "m4a" : "webm"

  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-body-sm font-semibold">{dayMonthLabel(locale, check.date)}</span>
        <span className="flex items-center gap-3 text-caption">
          <a href={url} download={`speaking-${check.date}.${ext}`} className="wds-focus-ring underline">{t("habit.download")}</a>
          <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={onRemove}>{t("habit.delete")}</Button>
        </span>
      </div>
      <audio controls src={url} className="w-full" />
    </li>
  )
}
