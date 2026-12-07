"use client"

// "พูดใหม่" ใต้คำแก้ในแชต — ผู้เรียนพูดประโยคที่ถูกออกมาเองทันที แล้วเทียบระดับคำด้วย scoreSpeech
// ให้คะแนนในเครื่องล้วน (ไม่เรียก AI) — เบราว์เซอร์ที่ไม่มี speech recognition (Firefox) ไม่แสดงอะไรเลย

import { Button } from "@pongpakbn/ui"
import { MicIcon } from "@pongpakbn/icons"
import { SpeakDiff, speakScoreMeta } from "@/components/speak/SpeakButton"
import { useI18n } from "@/components/shared/I18nProvider"
import { scoreSpeech } from "@/lib/levenshtein"
import { useSpeechRecognition } from "@/lib/use-speech-recognition"
import { useSpeakingStats } from "@/lib/use-speaking-stats"
import { cn } from "@/lib/utils"

type SayAgainProps = { target: string; lang: string; onStart?: () => void; onScored?: (score: number) => void }

export default function SayAgain({ target, lang, onStart, onScored }: SayAgainProps) {
  const { t } = useI18n()
  const { record } = useSpeakingStats()
  const { isListening, finalTranscript, error, supported, start, stop } = useSpeechRecognition(lang, {
    onResult: (text, isFinal) => {
      if (!isFinal || !text) return
      const { score } = scoreSpeech(target, text)
      record({ target, score })
      onScored?.(score)
    },
  })
  if (!supported) return null

  const result = finalTranscript ? scoreSpeech(target, finalTranscript) : null
  const meta = result ? speakScoreMeta(result.score, t) : null

  const toggle = () => {
    if (isListening) return stop()
    onStart?.() // หยุดเสียง AI ก่อน ไม่ให้ไมค์ได้ยินเสียงตัวเอง
    start()
  }

  return (
    <div className="mt-1.5 flex flex-col items-start gap-1">
      <Button type="button" variant="secondary" size="sm" className="gap-1.5" onClick={toggle} aria-pressed={isListening}>
        <MicIcon size="sm" aria-hidden className={cn(isListening && "animate-pulse")} />
        {isListening ? t("speak.listening") : t("chat.sayAgain")}
      </Button>
      <div aria-live="polite">
        {result && meta && (
          <>
            <span className={cn("inline-block rounded-control-md px-2 py-0.5 text-caption font-semibold", meta.className)}>
              {meta.text} ({result.score}%)
            </span>
            {result.score < 100 && (
              <p className="mt-1 text-caption leading-relaxed">
                <SpeakDiff diff={result.diff} />
              </p>
            )}
          </>
        )}
        {error === "not-allowed" && <p className="text-caption text-feedback-danger-foreground">{t("speak.micDenied")}</p>}
        {error && error !== "not-allowed" && error !== "no-speech" && error !== "aborted" && (
          <p className="text-caption text-feedback-danger-foreground">{t("speak.micError", { error })}</p>
        )}
      </div>
    </div>
  )
}
