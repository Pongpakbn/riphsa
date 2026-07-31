"use client"

// โหมดฝึก Dictation — เล่นเสียง TTS ของประโยค (ซ่อนข้อความ) แล้วให้พิมพ์ตามที่ได้ยิน
// ตรวจด้วย scoreSpeech (edit-distance) + word-diff + เกรด → recordReview (mode:'dictation')
// ใช้ sentences เท่านั้น (dictation เน้นประโยคยาวพอจะได้ยินทั้งประโยค)

import { useState } from "react"
import { Volume2, RotateCcw, Check } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { scoreSpeech } from "@/lib/levenshtein"
import { toSrsSnapshot, isDue, type Grade } from "@/lib/srs"
import type { Sentence } from "@/lib/types"

const NEW_PER_SESSION = 15

// สุ่มสลับ (Fisher–Yates) บนสำเนา
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// เกรดแนะนำจากคะแนน (ผู้ใช้ override ได้)
function suggestGrade(score: number): Grade {
  if (score >= 95) return "easy"
  if (score >= 80) return "good"
  if (score >= 60) return "hard"
  return "again"
}

const GRADE_LABELS: { grade: Grade; label: string }[] = [
  { grade: "again", label: "ลืม" },
  { grade: "hard", label: "ยาก" },
  { grade: "good", label: "พอใจ" },
  { grade: "easy", label: "ง่าย" },
]

type Props = {
  sentences: Sentence[]
  ttsRate: number
  onSpeak: (text: string, opts?: { rate?: number }) => void
  onReview: (id: string, grade: Grade, score: number, transcript: string) => void
}

export default function DictationPractice({ sentences, ttsRate, onSpeak, onReview }: Props) {
  const [queue, setQueue] = useState<Sentence[]>(() => {
    const due = sentences.filter((s) => isDue(toSrsSnapshot(s)))
    const fresh = sentences.filter((s) => toSrsSnapshot(s).state === null)
    return [...shuffle(due), ...shuffle(fresh).slice(0, NEW_PER_SESSION)]
  })
  const [typed, setTyped] = useState("")
  const [checked, setChecked] = useState(false)
  const [reviewed, setReviewed] = useState(0)

  const current = queue[0]

  const play = () => {
    if (current) onSpeak(current.sentence, { rate: ttsRate })
  }

  const check = () => {
    if (!current) return
    setChecked(true)
  }

  const handleGrade = (grade: Grade) => {
    if (!current) return
    const { score } = scoreSpeech(current.sentence, typed)
    onReview(current.id, grade, score, typed.trim())
    setQueue((q) => q.slice(1))
    setTyped("")
    setChecked(false)
    setReviewed((n) => n + 1)
  }

  const restart = () => {
    const due = sentences.filter((s) => isDue(toSrsSnapshot(s)))
    const fresh = sentences.filter((s) => toSrsSnapshot(s).state === null)
    setQueue([...shuffle(due), ...shuffle(fresh).slice(0, NEW_PER_SESSION)])
    setTyped("")
    setChecked(false)
    setReviewed(0)
  }

  if (!current) {
    return (
      <div className="text-center py-16 px-4 rounded-2xl border border-dashed border-foreground/15">
        <p className="text-3xl mb-2">🎧</p>
        <p className="text-sm font-medium text-foreground">
          {reviewed > 0 ? `ฝึก Dictation ครบ ${reviewed} ใบแล้ว!` : "ยังไม่มีประโยคให้ฝึก Dictation"}
        </p>
        <Button type="button" variant="secondary" className="mt-4 rounded-xl" onClick={restart}>
          <RotateCcw className="h-4 w-4" /> โหลดคิวใหม่
        </Button>
      </div>
    )
  }

  const result = checked ? scoreSpeech(current.sentence, typed) : null
  const suggested = result ? suggestGrade(result.score) : null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="font-medium">Dictation</span>
        <span className="tabular-nums">ฝึกแล้ว {reviewed} • เหลือ {queue.length}</span>
      </div>

      <Card className="border-border/70 shadow-sm rounded-2xl bg-card/60">
        <CardContent className="p-6 flex flex-col gap-4 min-h-40">
          <div className="flex flex-col items-center gap-3">
            <p className="text-sm text-muted-foreground">กดฟังเสียงแล้วพิมพ์ตามที่ได้ยิน</p>
            <Button type="button" onClick={play} className="rounded-xl gap-1.5">
              <Volume2 className="h-4 w-4" /> เล่นเสียง
            </Button>
            {current.reading && checked && (
              <p className="text-xs text-muted-foreground/70 italic">{current.reading}</p>
            )}
          </div>

          <Textarea
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="พิมพ์สิ่งที่ได้ยิน..."
            className="resize-none min-h-20 rounded-xl bg-background"
            disabled={checked}
          />

          {result && (
            <div className="flex flex-col gap-2 border-t border-border/40 pt-3">
              <div className="flex items-center justify-between">
                <span className={cn(
                  "text-xs font-semibold px-2 py-0.5 rounded-md",
                  result.score >= 80 ? "bg-green-500/15 text-green-700 dark:text-green-400"
                    : result.score >= 50 ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                    : "bg-red-500/15 text-red-700 dark:text-red-400",
                )}>
                  {result.score >= 80 ? "✓ เก่งมาก" : result.score >= 50 ? "ใกล้เคียง" : "ลองอีกครั้ง"} ({result.score}%)
                </span>
              </div>
              {/* เฉลย + word-diff */}
              <p className="text-sm">
                {result.diff.map((t, i) => (
                  <span
                    key={i}
                    className={cn(
                      t.type === "ok" && "text-foreground/80",
                      t.type === "miss" && "text-red-600 dark:text-red-400 line-through",
                      t.type === "extra" && "text-amber-600 dark:text-amber-400",
                    )}
                  >
                    {t.value}{" "}
                  </span>
                ))}
              </p>
              <p className="text-xs text-muted-foreground">เฉลย: {current.sentence}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {checked ? (
        <div className="grid grid-cols-4 gap-2">
          {GRADE_LABELS.map((g) => (
            <button
              key={g.grade}
              type="button"
              onClick={() => handleGrade(g.grade)}
              className={cn(
                "h-12 rounded-xl border text-sm font-semibold transition-colors",
                g.grade === suggested
                  ? "border-primary text-primary bg-primary/10"
                  : "border-border/60 text-muted-foreground hover:bg-muted",
              )}
            >
              {g.label}{g.grade === suggested ? " ✓" : ""}
            </button>
          ))}
        </div>
      ) : (
        <Button type="button" onClick={check} disabled={!typed.trim()} className="rounded-xl gap-1.5">
          <Check className="h-4 w-4" /> ตรวจคำตอบ
        </Button>
      )}
    </div>
  )
}
