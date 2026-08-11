"use client"

// โหมด "ทบทวน" — สร้างรอบ flashcard จากประโยค + คำศัพท์ของภาษาที่เลือก
// ระยะ: setup (เลือก ทั้งหมด/เฉพาะโปรด) → session (พลิกการ์ด + ฝึกออกเสียง) → done (สรุป)
// นำคลังที่มีอยู่กลับมา "ใช้งาน" แทนที่จะอ่านผ่านๆ — เติมวงจร "ทบทวน/ฝึก" ที่เป็นเป้าหมายของแอป

import { useState } from "react"
import { Volume2, ChevronLeft, ChevronRight, Eye, RotateCcw, GraduationCap, Star } from "lucide-react"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import SpeakButton from "@/components/SpeakButton"
import type { Sentence, Vocab } from "@/lib/types"

// การ์ดทบทวน 1 ใบ — รวมประโยค/คำศัพท์เป็นรูปแบบเดียวกัน
type ReviewCard = {
  id: string
  type: "sentence" | "vocab"
  cue: string // คำแปลไทย = คำใบ้
  target: string // ข้อความต้นฉบับที่จะได้ฝึกออกเสียง
  reading?: string
  hint?: string // ป้ายเล็ก (ประเภทคำ) — เฉพาะคำศัพท์
}

type Phase = "setup" | "session" | "done"

type ReviewDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  langLabel?: string
  tts: string
  sentences: Sentence[]
  vocab: Vocab[]
  onSpeak: (text: string) => void
}

// สร้างสำรับจากคลัง — แมปประโยค/คำศัพท์เป็น ReviewCard แล้วสลับลำดับ (Fisher–Yates)
function buildDeck(sentences: Sentence[], vocab: Vocab[], favoritesOnly: boolean): ReviewCard[] {
  const cards: ReviewCard[] = []
  for (const s of sentences) {
    if (favoritesOnly && !(s.favorite ?? false)) continue
    cards.push({ id: `s-${s.id}`, type: "sentence", cue: s.thai, target: s.sentence, reading: s.reading })
  }
  for (const v of vocab) {
    if (favoritesOnly && !(v.favorite ?? false)) continue
    cards.push({ id: `v-${v.id}`, type: "vocab", cue: v.thai, target: v.word, reading: v.reading, hint: v.pos || undefined })
  }
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return cards
}

export default function ReviewDialog({ open, onOpenChange, langLabel, tts, sentences, vocab, onSpeak }: ReviewDialogProps) {
  const [phase, setPhase] = useState<Phase>("setup")
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [deck, setDeck] = useState<ReviewCard[]>([])
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)

  const totalAll = sentences.length + vocab.length
  const totalFav = sentences.filter((s) => s.favorite ?? false).length + vocab.filter((v) => v.favorite ?? false).length
  const available = favoritesOnly ? totalFav : totalAll

  const start = () => {
    const d = buildDeck(sentences, vocab, favoritesOnly)
    setDeck(d)
    setIndex(0)
    setRevealed(false)
    setPhase(d.length === 0 ? "setup" : "session")
  }

  const reset = () => {
    setPhase("setup")
    setDeck([])
    setIndex(0)
    setRevealed(false)
  }

  const goNext = () => {
    if (index + 1 >= deck.length) setPhase("done")
    else {
      setIndex((i) => i + 1)
      setRevealed(false)
    }
  }
  const goPrev = () => {
    if (index > 0) {
      setIndex((i) => i - 1)
      setRevealed(false)
    }
  }

  const card = deck[index]
  const progress = deck.length ? Math.round(((index + (revealed ? 1 : 0.5)) / deck.length) * 100) : 0

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset() // ปิดแล้ว → รีเซ็ตกลับ setup รอครั้งหน้า
        onOpenChange(o)
      }}
    >
      <DialogContent className="sm:max-w-md rounded-2xl max-w-[92vw]">

        {phase === "setup" && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-bold">ทบทวน{langLabel ? ` ${langLabel}` : ""}</h2>
            </div>
            <p className="text-sm text-muted-foreground -mt-2">
              พลิกการ์ดจากคำแปล → ทายในใจ → เฉลยแล้วฝึกออกเสียง รวมประโยคและคำศัพท์ในคลัง
            </p>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/40 p-3 cursor-pointer">
              <span className="flex items-center gap-2 text-sm font-medium">
                <Star className="h-4 w-4 text-(--lang-accent)" /> เฉพาะรายการโปรด
              </span>
              <Switch checked={favoritesOnly} onCheckedChange={setFavoritesOnly} />
            </label>

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl border border-border/60 p-3">
                <p className="font-display text-3xl font-semibold tabular-nums">{sentences.length}</p>
                <p className="text-xs text-muted-foreground">ประโยค</p>
              </div>
              <div className="rounded-xl border border-border/60 p-3">
                <p className="font-display text-3xl font-semibold tabular-nums">{vocab.length}</p>
                <p className="text-xs text-muted-foreground">คำศัพท์</p>
              </div>
            </div>

            <Button className="w-full rounded-xl" onClick={start} disabled={available === 0}>
              เริ่มทบทวน{favoritesOnly ? ` (${totalFav})` : ` (${totalAll})`}
            </Button>
            {available === 0 && (
              <p className="text-xs text-center text-muted-foreground -mt-2">
                {favoritesOnly ? "ยังไม่มีรายการโปรด ลองเลือกเป็นทั้งหมด" : "ยังไม่มีข้อมูลในคลังภาษานี้"}
              </p>
            )}
          </div>
        )}

        {phase === "session" && card && (
          <div className="flex flex-col gap-4">
            {/* ความคืบหน้า */}
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold tabular-nums text-muted-foreground shrink-0">{index + 1}/{deck.length}</span>
              <div className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden">
                <div className="h-full rounded-full bg-(--lang-accent) transition-all" style={{ width: `${progress}%` }} />
              </div>
            </div>

            {/* การ์ด */}
            <div className="rounded-2xl border border-border/60 bg-muted/30 p-5 min-h-44 flex flex-col items-center justify-center text-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                {card.type === "sentence" ? "ประโยค" : "คำศัพท์"}
              </span>
              <p className="text-lg md:text-xl font-bold text-foreground">{card.cue}</p>
              {revealed ? (
                <div className="mt-2 flex flex-col items-center gap-1">
                  <p className="font-display text-lg md:text-xl font-semibold text-primary">{card.target}</p>
                  {card.reading && <p className="text-sm italic text-muted-foreground">{card.reading}</p>}
                  {card.hint && <span className="text-[10px] font-mono text-muted-foreground bg-muted px-2 py-0.5 rounded-md">{card.hint}</span>}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground/70 mt-1">ทายในใจแล้วกดเฉลย</p>
              )}
            </div>

            {/* เฉลย หรือ ปุ่มเสียงหลังเฉลย */}
            <div className="flex flex-col gap-2">
              {!revealed ? (
                <Button variant="secondary" className="w-full rounded-xl" onClick={() => setRevealed(true)}>
                  <Eye className="h-4 w-4" /> เฉลย
                </Button>
              ) : (
                <div className="flex gap-2 items-stretch">
                  <Button variant="outline" className="flex-1 rounded-xl" onClick={() => onSpeak(card.target)}>
                    <Volume2 className="h-4 w-4" /> ฟังเสียง
                  </Button>
                  <div className="flex items-center justify-center px-1">
                    <SpeakButton target={card.target} lang={tts} />
                  </div>
                </div>
              )}
            </div>

            {/* ก่อนหน้า / ถัดไป */}
            <div className="flex gap-2">
              <Button variant="ghost" className="rounded-xl" onClick={goPrev} disabled={index === 0}>
                <ChevronLeft className="h-4 w-4" /> ก่อนหน้า
              </Button>
              <Button className="flex-1 rounded-xl" onClick={goNext}>
                {index + 1 >= deck.length ? "เสร็จสิ้น" : "ถัดไป"} <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {phase === "done" && (
          <div className="flex flex-col items-center gap-4 text-center py-4">
            <div className="h-14 w-14 rounded-full bg-(--lang-accent)/15 flex items-center justify-center">
              <GraduationCap className="h-7 w-7 text-(--lang-accent)" />
            </div>
            <div>
              <h2 className="text-lg font-bold">ทบทวนครบแล้ว!</h2>
              <p className="text-sm text-muted-foreground">ทบทวนไป {deck.length} รายการในภาษา{langLabel}</p>
            </div>
            <Button variant="outline" className="w-full rounded-xl" onClick={reset}>
              <RotateCcw className="h-4 w-4" /> ทบทวนอีกครั้ง
            </Button>
          </div>
        )}

      </DialogContent>
    </Dialog>
  )
}
