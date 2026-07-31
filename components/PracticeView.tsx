"use client"

// มุมมอง "ฝึก" — container สลับโหมดฝึกย่อย (Flashcard / Dictation)
// key บน component ย่อย = langKey → remount + สร้างคิวใหม่เมื่อเปลี่ยนภาษา

import { useState } from "react"
import FlashcardReview from "@/components/FlashcardReview"
import DictationPractice from "@/components/DictationPractice"
import { cn } from "@/lib/utils"
import type { Grade } from "@/lib/srs"
import type { Sentence, Vocab } from "@/lib/types"

type Props = {
  langKey: string
  sentences: Sentence[]
  vocab: Vocab[]
  ttsRate: number
  onTtsRateChange: (v: number) => void
  onSpeak: (text: string, opts?: { rate?: number }) => void
  onReview: (kind: "sentence" | "vocab", id: string, grade: Grade) => void
  onDictationReview: (id: string, grade: Grade, score: number, transcript: string) => void
}

type Mode = "flashcard" | "dictation"

const RATES: { value: number; label: string }[] = [
  { value: 0.75, label: "0.75×" },
  { value: 1, label: "1×" },
  { value: 1.25, label: "1.25×" },
  { value: 1.5, label: "1.5×" },
]

export default function PracticeView({ langKey, sentences, vocab, ttsRate, onTtsRateChange, onSpeak, onReview, onDictationReview }: Props) {
  const [mode, setMode] = useState<Mode>("flashcard")

  return (
    <div className="flex flex-col gap-4">
      {/* สลับโหมดฝึก */}
      <div className="grid grid-cols-2 gap-1 bg-muted/60 p-1 rounded-lg">
        <button
          type="button"
          onClick={() => setMode("flashcard")}
          className={cn("h-9 rounded-md text-xs font-semibold transition-colors", mode === "flashcard" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground")}
        >
          Flashcard
        </button>
        <button
          type="button"
          onClick={() => setMode("dictation")}
          className={cn("h-9 rounded-md text-xs font-semibold transition-colors", mode === "dictation" ? "bg-background shadow-sm text-foreground" : "text-muted-foreground")}
        >
          Dictation
        </button>
      </div>

      {/* ตัวคุมความเร็วเสียง (มีประโยชน์ตอนฝึก) */}
      <div className="flex items-center justify-end gap-2 text-xs text-muted-foreground">
        <span>ความเร็วเสียง</span>
        <div className="flex gap-1 bg-muted/60 p-0.5 rounded-md">
          {RATES.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => onTtsRateChange(r.value)}
              className={cn(
                "px-2 h-7 rounded text-[11px] font-medium tabular-nums transition-colors",
                ttsRate === r.value ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {mode === "flashcard" ? (
        <FlashcardReview key={langKey} sentences={sentences} vocab={vocab} onSpeak={onSpeak} onReview={onReview} />
      ) : (
        <DictationPractice key={langKey} sentences={sentences} ttsRate={ttsRate} onSpeak={onSpeak} onReview={onDictationReview} />
      )}
    </div>
  )
}
