"use client"

// โหมดฝึก Flashcard (SRS) — สร้างคิวจากการ์ดที่ถึงเวลาทบทวน + การ์ดใหม่จำกัดจำนวน
// flow: หน้าการ์ด (ซ่อนคำแปล) → เฉลย → เกรด Again/Hard/Good/Easy → pop ออกจากคิว
// ผู้ปกครอบ (RiPhSaApp) ส่ง onReview ซึ่งจะ optimistic + recordReview (schedule ฝั่ง server)

import { useState } from "react"
import { Volume2, Eye, RotateCcw } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { toSrsSnapshot, isDue, type Grade } from "@/lib/srs"
import type { Sentence, Vocab } from "@/lib/types"

// จำนวนการ์ดใหม่สูงสุดที่จะดึงเข้าคิวต่อเซสชัน (กันน้ำท่วมทั้งคลัง)
const NEW_PER_SESSION = 15

type CardItem = { kind: "sentence"; card: Sentence } | { kind: "vocab"; card: Vocab }

// Fisher–Yates shuffle (in-place บนสำเนา)
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// สร้างคิว: การ์ด due ทั้งหมด + การ์ดใหม่จำกัด NEW_PER_SESSION — สลับลำดับ
function buildQueue(sentences: Sentence[], vocab: Vocab[]): CardItem[] {
  const due: CardItem[] = []
  const fresh: CardItem[] = []
  for (const s of sentences) {
    const snap = toSrsSnapshot(s)
    if (isDue(snap)) due.push({ kind: "sentence", card: s })
    else if (snap.state === null) fresh.push({ kind: "sentence", card: s })
  }
  for (const v of vocab) {
    const snap = toSrsSnapshot(v)
    if (isDue(snap)) due.push({ kind: "vocab", card: v })
    else if (snap.state === null) fresh.push({ kind: "vocab", card: v })
  }
  return [...shuffle(due), ...shuffle(fresh).slice(0, NEW_PER_SESSION)]
}

const GRADES: { grade: Grade; label: string; hint: string; cls: string }[] = [
  { grade: "again", label: "ลืม", hint: "อีกสักครู่", cls: "border-red-500/40 text-red-600 hover:bg-red-500/10" },
  { grade: "hard", label: "ยาก", hint: "เร็วๆ", cls: "border-amber-500/40 text-amber-600 hover:bg-amber-500/10" },
  { grade: "good", label: "พอใจ", hint: "อีกสักวัน", cls: "border-sky-500/40 text-sky-600 hover:bg-sky-500/10" },
  { grade: "easy", label: "ง่าย", hint: "นานๆ", cls: "border-emerald-500/40 text-emerald-600 hover:bg-emerald-500/10" },
]

type Props = {
  sentences: Sentence[]
  vocab: Vocab[]
  onSpeak: (text: string) => void
  onReview: (kind: "sentence" | "vocab", id: string, grade: Grade) => void
}

export default function FlashcardReview({ sentences, vocab, onSpeak, onReview }: Props) {
  // คิวอยู่ใน state — pop ทีละใบเมื่อเกรด (ไม่ re-derive ระหว่างเซสชัน กัน reset ตำแหน่ง)
  // parent ส่ง key={activeCode} → เปลี่ยนภาษาแล้ว remount และสร้างคิวใหม่
  const [queue, setQueue] = useState<CardItem[]>(() => buildQueue(sentences, vocab))
  const [revealed, setRevealed] = useState(false)
  const [reviewed, setReviewed] = useState(0)

  const current = queue[0]

  const handleGrade = (grade: Grade) => {
    if (!current) return
    onReview(current.kind, current.card.id, grade)
    setQueue((q) => q.slice(1))
    setRevealed(false)
    setReviewed((n) => n + 1)
  }

  const restart = () => {
    setQueue(buildQueue(sentences, vocab))
    setRevealed(false)
    setReviewed(0)
  }

  // ---- ว่าง: ไม่มีอะไรทบทวน ----
  if (!current) {
    return (
      <div className="text-center py-16 px-4 rounded-2xl border border-dashed border-foreground/15">
        <p className="text-3xl mb-2">🎉</p>
        <p className="text-sm font-medium text-foreground">
          {reviewed > 0 ? `ทบทวนครบ ${reviewed} ใบแล้ว!` : "ไม่มีการ์ดให้ทบทวนตอนนี้"}
        </p>
        <p className="text-xs text-muted-foreground mt-1">กลับมาใหม่เมื่อการ์ดถึงเวลา หรือเพิ่มการ์ดใหม่ในแท็บคลัง</p>
        <Button type="button" variant="secondary" className="mt-4 rounded-xl" onClick={restart}>
          <RotateCcw className="h-4 w-4" /> โหลดคิวใหม่
        </Button>
      </div>
    )
  }

  const item = current.card
  const isSentence = current.kind === "sentence"
  const text = isSentence ? (item as Sentence).sentence : (item as Vocab).word
  const reading = item.reading
  const thai = item.thai
  const note = isSentence ? (item as Sentence).note : ""
  const example = !isSentence ? (item as Vocab).example : ""

  return (
    <div className="flex flex-col gap-4">
      {/* ความคืบหน้าของเซสชัน */}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="font-medium">
          {isSentence ? "ประโยค" : "คำศัพท์"}
        </span>
        <span className="tabular-nums">ทบทวนแล้ว {reviewed} • เหลือ {queue.length}</span>
      </div>

      <Card className="border-border/70 shadow-sm rounded-2xl bg-card/60">
        <CardContent className="p-6 flex flex-col gap-4 min-h-56 justify-center">
          {/* ด้านหน้า: ข้อความต้นฉบับ + คำอ่าน */}
          <div className="flex flex-col items-center gap-2 text-center">
            <p className="text-xl md:text-2xl font-bold text-foreground wrap-break-word">{text}</p>
            {reading && <p className="text-sm text-muted-foreground/80 italic">{reading}</p>}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-muted-foreground hover:text-foreground"
              onClick={() => onSpeak(text)}
            >
              <Volume2 className="h-4 w-4" /> ฟังเสียง
            </Button>
          </div>

          {/* ด้านหลัง: คำแปล + โน้ต/ตัวอย่าง — ซ่อนจนกว่าจะกดเฉลย */}
          {revealed ? (
            <div className="flex flex-col gap-2 border-t border-border/40 pt-4">
              <p className="text-base font-medium text-foreground bg-muted/40 p-3 rounded-xl border border-border/30">
                {thai}
              </p>
              {note && <p className="text-xs text-muted-foreground/80 bg-background/40 p-2 rounded-lg border border-border/20">Note: {note}</p>}
              {example && <p className="text-xs text-muted-foreground italic bg-background/50 p-2 rounded-lg border border-border/20">Ex: {example}</p>}
            </div>
          ) : (
            <Button type="button" variant="secondary" className="self-center rounded-xl gap-1.5" onClick={() => setRevealed(true)}>
              <Eye className="h-4 w-4" /> แสดงคำแปล
            </Button>
          )}
        </CardContent>
      </Card>

      {/* ปุ่มเกรด — เปิดใช้หลังเฉลย (ยังไม่เฉลยได้แค่ "ลืม"/ข้าม) */}
      {revealed ? (
        <div className="grid grid-cols-4 gap-2">
          {GRADES.map((g) => (
            <button
              key={g.grade}
              type="button"
              onClick={() => handleGrade(g.grade)}
              className={cn(
                "flex flex-col items-center gap-0.5 h-16 rounded-xl border bg-background transition-colors",
                g.cls,
              )}
            >
              <span className="text-sm font-semibold">{g.label}</span>
              <span className="text-[10px] opacity-70">{g.hint}</span>
            </button>
          ))}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => handleGrade("again")}
          className="self-center text-xs text-muted-foreground hover:text-foreground underline underline-offset-4"
        >
          ข้ามการ์ดนี้ (ถือว่าลืม)
        </button>
      )}
    </div>
  )
}
