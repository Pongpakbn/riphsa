"use client"

// ปุ่มไมค์ของโหมดพูด — เห็นคำใบ้ไทย → พูดภาษาเป้าหมาย → ให้คะแนนในเครื่อง (scoreSpeech) แล้วเฉลย
// ผลคะแนนส่งขึ้นไปให้ ReviewSession แสดงและแนะนำเกรด; พูดซ้ำได้ทั้งก่อนและหลังเฉลย

import { Button } from "@pongpakbn/ui"
import { MicIcon } from "@pongpakbn/icons"
import type { SpeakResult } from "@/components/speak/SpeakButton"
import { useI18n } from "@/components/shared/I18nProvider"
import { scoreSpeech } from "@/lib/levenshtein"
import { useSpeechRecognition } from "@/lib/use-speech-recognition"
import { useSpeakingStats } from "@/lib/use-speaking-stats"
import { cn } from "@/lib/utils"

export default function ReviewSpeakPanel({ target, lang, onScored }: { target: string; lang: string; onScored: (r: SpeakResult) => void }) {
  const { t } = useI18n()
  const { record } = useSpeakingStats()
  const { isListening, error, start, stop } = useSpeechRecognition(lang, {
    onResult: (text, isFinal) => {
      if (!isFinal || !text) return
      const { score, diff } = scoreSpeech(target, text)
      record({ target, score })
      onScored({ target, score, diff })
    },
  })

  return (
    <div className="mt-2 flex flex-col items-center gap-1.5">
      <Button type="button" size="lg" variant="secondary" className="gap-2" aria-pressed={isListening} onClick={() => (isListening ? stop() : start())}>
        <MicIcon size="md" aria-hidden className={cn(isListening && "animate-pulse")} />
        {isListening ? t("speak.listening") : t("review.speakNow")}
      </Button>
      {error === "not-allowed" && <p className="text-caption text-feedback-danger-foreground">{t("speak.micDenied")}</p>}
      {error && error !== "not-allowed" && error !== "no-speech" && error !== "aborted" && (
        <p className="text-caption text-feedback-danger-foreground">{t("speak.micError", { error })}</p>
      )}
    </div>
  )
}
