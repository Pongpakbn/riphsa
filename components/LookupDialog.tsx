"use client"

// แผง "แปลออนไลน์" แบบ dialog — เป็นการกระทำหลัก (เปิดได้ตลอด ไม่ต้องรอค้นคลังไม่เจอ)
// พิมพ์คำ/ประโยคไทย → กดค้น → Gemini แปลเป็นภาษาเป้าหมาย + ประโยคตัวอย่าง → ฟังเสียง/บันทึกได้ทันที
// ตอบ core loop ของ reference tool: "คิดเป็นไทย → ได้ประโยคใช้จริงทันที"
// (ต่างจาก OnlineLookup ใน empty-state ตรงที่นี่มีช่อง input + โหมด คำ/ประโยค ของตัวเอง + autoFetch)

import { useState } from "react"
import { Sparkles, Search } from "lucide-react"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import OnlineLookup from "@/components/OnlineLookup"
import { cn } from "@/lib/utils"
import type { Sentence, Vocab } from "@/lib/types"

type Mode = "word" | "sentence"

type LookupDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  langCode: string
  langLabel: string
  initialQuery?: string
  onSpeak: (text: string, opts?: { rate?: number }) => void
  onSaveVocab: (item: Vocab) => void
  onSaveSentence: (item: Sentence) => void
}

export default function LookupDialog({ open, onOpenChange, langCode, langLabel, initialQuery = "", onSpeak, onSaveVocab, onSaveSentence }: LookupDialogProps) {
  const [text, setText] = useState(initialQuery)
  const [submitted, setSubmitted] = useState("")
  const [mode, setMode] = useState<Mode>("sentence")
  const [lastOpen, setLastOpen] = useState(open)

  // sync prefill ตอนเปิด/ปิด — ปรับ state ตอน render (รูปแบบ prevKey เดียวกับ RiPhSaApp) แทน effect
  // เปิด → เติมข้อความจากช่อง search ปัจจุบันแล้วค้นเลยถ้ามี; ปิด → เคลียร์ผล
  if (open !== lastOpen) {
    setLastOpen(open)
    if (open) {
      setText(initialQuery)
      setSubmitted(initialQuery.trim())
    } else {
      setSubmitted("")
    }
  }

  const submit = () => {
    const q = text.trim()
    if (!q) return
    setSubmitted(q)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg rounded-2xl max-w-[92vw]">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-(--lang-accent)" />
            <h2 className="text-lg font-bold">แปลออนไลน์</h2>
            <span className="text-xs text-muted-foreground">→ {langLabel}</span>
          </div>
          <p className="text-sm text-muted-foreground -mt-1">
            พิมพ์เป็นไทยแล้วกดค้น — Gemini แปลเป็นภาษา{langLabel}พร้อมประโยคตัวอย่าง แล้วฟังเสียง/บันทึกได้ทันที
          </p>

          {/* โหมด ประโยค/คำศัพท์ */}
          <div className="inline-flex rounded-md border border-border/60 p-0.5 bg-card w-fit">
            {([["sentence", "ประโยค"], ["word", "คำศัพท์"]] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                aria-pressed={mode === id}
                className={cn(
                  "h-8 rounded px-3 font-semibold text-xs transition-colors",
                  mode === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {/* ช่องพิมพ์ + ปุ่มค้น */}
          <div className="flex gap-2">
            <Input
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") submit() }}
              placeholder={mode === "sentence" ? "เช่น ขอเวลาคิดแป๊บนะ..." : "เช่น สะดวก"}
              className="flex-1 h-10"
            />
            <Button type="button" className="rounded-md gap-1.5" onClick={submit} disabled={!text.trim()}>
              <Search className="h-4 w-4" /> ค้น
            </Button>
          </div>

          {/* ผล lookup — key remount ตอน submitted/mode/langCode เปลี่ยน → reset state + autoFetch */}
          {submitted ? (
            <OnlineLookup
              key={`${mode}-${langCode}-${submitted}`}
              query={submitted}
              langCode={langCode}
              langLabel={langLabel}
              mode={mode}
              autoFetch
              onSpeak={onSpeak}
              onSaveVocab={onSaveVocab}
              onSaveSentence={onSaveSentence}
            />
          ) : (
            <p className="text-xs text-center text-muted-foreground/70 py-4">
              พิมพ์คำหรือประโยคที่อยากสื่อ แล้วกดค้น
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
