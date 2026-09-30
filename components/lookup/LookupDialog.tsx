"use client"

// Dialog "หาคำแปล" แบบ translate — พิมพ์ภาษาไทยเลย หยุดพิมพ์ ~0.9 วิ (คำสั้น) หรือกด Enter แปลให้ทันที
// ไม่มีปุ่มแปล — โหมด คำ/ประโยค เดาจากคำค้น (ไทยไม่มีช่องว่าง → ใช้ความยาวเป็นสัญญาณหลัก)
// auto เฉพาะข้อความสั้นระดับ "คำ" เท่านั้น: ประโยคยาวต้องกด Enter — พิมพ์ประโยคทีละนิดหยุดคิดเกิน debounce
// จะยิงแปล "ครึ่งประโยค" เผาโควต้า AI โดยผู้ใช้ไม่รู้ตัว (คำสั้นพิมพ์เสร็จไว ความเสี่ยงต่ำ)
// สลับโหมดเองได้ด้วย chip ข้างหัวเมื่อเดาไม่ตรงใจ
// ผลแสดงคำแปลหลักก่อน (hero) ส่วนความหมายอื่น/ประโยคตัวอย่างย่อไว้ — ดู components/OnlineLookup.tsx
// OnlineLookup mount ครั้งเดียวต่อภาษา (key=langCode) → แปลคำใหม่ระหว่างทาง ผลเก่ายังแสดง (dimmed) ไม่กระพริบ

import { useState } from "react"
import { Languages } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import OnlineLookup from "@/components/lookup/OnlineLookup"
import RecentLookupChips from "@/components/lookup/RecentLookupChips"
import { useI18n } from "@/components/shared/I18nProvider"
import { useDebounced } from "@/lib/use-debounced"
import type { Sentence, Vocab } from "@/lib/types"
import type { ThaiRegister } from "@/lib/thai-register"

type Mode = "word" | "sentence"

// เดาโหมดจากคำค้น — เอนไปทาง "คำ" ให้มากขึ้น: เดา word ผิดก็แค่ได้ senses เยอะ (ยังใช้ได้)
// แต่เดา sentence ผิด = sense เดียวเปล่าๆ; ไทยไม่มีช่องว่าง ("สวัสดีครับ" 11 ตัวก็ยังเป็นคำ)
// → ใช้จำนวนคำแบบมีช่องว่าง (≥ 3 คำ) หรือความยาวรวม > 25 เป็นสัญญาณ "ประโยค"
function guessMode(query: string): Mode {
  const words = query.trim().split(/\s+/).filter(Boolean).length
  return words >= 3 || query.length > 25 ? "sentence" : "word"
}

type LookupDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  langCode: string
  langLabel: string
  initialQuery?: string
  register: ThaiRegister // รูปผู้พูดของคำแปลไทย — ส่งต่อให้ OnlineLookup แปลงตอนแสดงผล
  onSpeak: (text: string, opts?: { rate?: number }) => void
  onSaveVocab: (item: Vocab) => Promise<boolean>
  onSaveSentence: (item: Sentence) => Promise<boolean>
}

export default function LookupDialog({ open, onOpenChange, langCode, langLabel, initialQuery = "", register, onSpeak, onSaveVocab, onSaveSentence }: LookupDialogProps) {
  const { t } = useI18n()
  const [text, setText] = useState(initialQuery)
  const [submitted, setSubmitted] = useState("")
  const [manualMode, setManualMode] = useState<Mode | null>(null) // null = เดาตามคำค้น, กด chip เพื่อ override
  const [lastOpen, setLastOpen] = useState(open)

  // sync prefill ตอนเปิด/ปิด — ปรับ state ตอน render (รูปแบบ prevKey เดียวกับ RiPhSaApp) แทน effect
  // เปิด → เติมข้อความจากช่อง search ปัจจุบันแล้วแปลเลยถ้ามี + ล้าง override โหมด; ปิด → เคลียร์ผล
  if (open !== lastOpen) {
    setLastOpen(open)
    if (open) {
      setText(initialQuery)
      setSubmitted(initialQuery.trim())
      setManualMode(null)
    } else {
      setSubmitted("")
    }
  }

  // auto-translate: หยุดพิมพ์ 0.9 วิ → submit เอง "เฉพาะคำสั้น" (useDebounced เดียวกับช่อง search แต่หนักกว่าเพราะเสีย quota)
  // ประโยคยาวรอ Enter — ระหว่างรอ ผลเก่ายังแสดงตามดีไซน์ dimmed ปกติ
  const debouncedText = useDebounced(text, 900)
  const [lastDebounced, setLastDebounced] = useState("")
  if (debouncedText !== lastDebounced) {
    setLastDebounced(debouncedText)
    if (guessMode(debouncedText) === "word") setSubmitted(debouncedText.trim())
  }

  const mode: Mode = manualMode ?? guessMode(submitted)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl rounded-2xl max-w-[92vw]">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2 pr-12">
            <Languages className="h-5 w-5 text-(--lang-accent)" />
            <DialogTitle className="text-lg font-bold">{t("lookup.title")}</DialogTitle>
            <span className="text-xs text-muted-foreground">{t("lookup.direction", { lang: langLabel })}</span>
            {/* chip โหมด — โชว์ว่ากำลังแปลเป็นคำหรือประโยค กดสลับได้เมื่อเดาไม่ตรงใจ (outline xs ชุดเดียวกับ chip อื่น) */}
            {submitted && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setManualMode(mode === "word" ? "sentence" : "word")}
                aria-pressed={manualMode !== null}
                title={t("lookup.modeToggleTitle")}
                aria-label={mode === "word" ? t("lookup.modeAriaWord") : t("lookup.modeAriaSentence")}
                className="ml-auto bg-muted/40 text-[11px] font-semibold text-muted-foreground hover:text-foreground"
              >
                {mode === "word" ? t("lookup.modeWord") : t("lookup.modeSentence")}
              </Button>
            )}
          </div>

          {/* ช่องพิมพ์แบบ translate — textarea สูงตามเนื้อความ, ไม่มีปุ่มแปล */}
          <Textarea
            autoFocus
            aria-label={t("lookup.inputAria")}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              // Enter = แปลทันที, Shift+Enter = ขึ้นบรรทัดใหม่
              // ยกเว้นตอน IME กำลังเรียงคำ (Enter คือการยืนยันคำ ไม่ใช่ส่ง)
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                setSubmitted(text.trim())
              }
            }}
            placeholder={t("lookup.placeholder")}
            rows={3}
            className="rounded-md text-base min-h-24 py-2.5"
          />
          <DialogDescription className="text-xs -mt-2">
            {t("lookup.hint")}
          </DialogDescription>

          {/* ผลแปล — mount ครั้งเดียวต่อภาษา: แปลคำใหม่ระหว่างโหลด ผลเก่ายังแสดงแบบจางๆ */}
          {submitted ? (
            <OnlineLookup
              key={langCode}
              query={submitted}
              langCode={langCode}
              langLabel={langLabel}
              mode={mode}
              autoFetch
              register={register}
              onSpeak={onSpeak}
              onSaveVocab={onSaveVocab}
              onSaveSentence={onSaveSentence}
            />
          ) : (
            <div className="flex flex-col items-center gap-3 py-2">
              <p className="text-xs text-center text-muted-foreground">
                {t("lookup.emptyHint")}
              </p>
              {/* คำที่เคยแปล — กดแล้วเติมคำเก่า + โหมดเดิมที่เคยแปลไว้ (กัน cache miss/เผา quota ซ้ำ) */}
              <RecentLookupChips langCode={langCode} onPick={(q, mode) => { setText(q); setSubmitted(q); setManualMode(mode) }} />
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
