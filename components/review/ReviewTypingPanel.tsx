"use client"

// แผงฝึกพิมพ์ในโหมดทบทวน — พิมพ์ข้อความเป้าหมายจากความจำแล้วตรวจด้วย scoreTyping
// (retrieval practice: ผลิตข้อความเอง แรงกว่าการอ่านเฉลย — ช่องโหว่ #3 ของแอป)
// แยกเป็น leaf component ตามแผน (ReviewSession ห้ามโต) —
// state ท้องถิ่นมีแค่ข้อความที่พิมพ์; การเฉลย (revealed) และให้คะแนน (1–4) อยู่ที่ ReviewSession
//
// checked = ตรวจแล้ว: input กลายเป็น readOnly + blur คืนคีย์ลัด 1–4 ให้ window handler ของหน้าทบทวน

import { useRef, useState } from "react"
import { Button } from "@pongpakbn/ui"
import { Input } from "@/components/ui/input"
import { speakScoreMeta, SpeakDiff } from "@/components/speak/SpeakButton"
import { useI18n } from "@/components/shared/I18nProvider"
import { scoreTyping } from "@/lib/text-diff"
import { cn } from "@/lib/utils"

type ReviewTypingPanelProps = {
  target: string
  reading?: string
  checked: boolean
  onCheck: () => void
}

export default function ReviewTypingPanel({ target, reading, checked, onCheck }: ReviewTypingPanelProps) {
  const { t } = useI18n()
  const [input, setInput] = useState("")
  const inputRef = useRef<HTMLInputElement>(null)

  // คำนวณตอน checked เท่านั้น (ตอนพิมพ์ยังไม่มีผลให้เห็น กันเทียบไปพิมพ์ไป)
  const result = checked ? scoreTyping(input, target, reading) : null
  const meta = result ? speakScoreMeta(result.score, t) : null

  const check = () => {
    if (checked || !input.trim()) return
    onCheck()
    // ย้ายโฟกัสออกจาก input → คีย์ลัด 1–4 ของ dialog ทำงานได้ทันทีหลังตรวจ
    inputRef.current?.blur()
  }

  return (
    <div className="w-full flex flex-col gap-2 mt-1">
      <Input
        ref={inputRef}
        // เจตนา: โหมดฝึกเต็มจอ เฟกัสช่องพิมพ์ทันทีที่เข้าการ์ด (ส่วนหน้าตาเป็น Input มาตรฐานชุดเดียวกับแอป)
        autoFocus
        type="text"
        value={input}
        readOnly={checked}
        onChange={(e) => setInput(e.target.value.slice(0, 300))}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault()
            check()
          }
        }}
        placeholder={t("review.typePlaceholder")}
        aria-label={t("review.typePrompt")}
        // ช่องตอบใหญ่ขึ้นตาม mockup (กรอบหนา 2px) — ตรวจแล้วกรอบเปลี่ยนสีตามคะแนน: ≥80 เขียว · ≥50 เหลือง · ต่ำกว่านั้น แดง
        className={cn(
          "h-14 rounded-container-lg border-(length:--wds-border-width-strong) text-center text-heading-sm",
          checked && result && (result.score >= 80 ? "border-label-success-solid" : result.score >= 50 ? "border-label-warning-solid" : "border-label-danger-solid"),
        )}
      />

      {!checked ? (
        <Button variant="secondary"  onClick={check} disabled={!input.trim()}>
          {t("review.check")}
        </Button>
      ) : (
        result && meta && (
          <div className="flex flex-col gap-2 rounded-container-lg border border-border-subtle bg-surface-card p-4 text-center">
            <span className={cn("inline-block self-center text-caption font-semibold px-2 py-0.5 rounded-control-md", meta.className)}>
              {meta.text} ({result.score}%)
            </span>
            {/* diff ของสิ่งที่พิมพ์: เขียว=ตรง แดงขีด=ผิด/หาย อำพัน=เกิน — ชุดสีเดียวกับผลฝึกพูด */}
            <p className="text-caption leading-relaxed">
              <SpeakDiff diff={result.diff} />
            </p>
            {/* เฉลยจริง + คำอ่าน — diff เทียบคำอ่านจะโชว์คำอ่าน ไม่ใช่อักษรต้นฉบับ ต้องบอกทั้งคู่ */}
            <p className="font-display text-heading-lg font-normal leading-snug text-text-primary wrap-anywhere">{target}</p>
            {reading && <p className="text-caption italic text-text-secondary">{reading}</p>}
            {result.matchedAgainst === "reading" && (
              <p className="text-caption text-text-secondary">{t("review.matchedReading")}</p>
            )}
          </div>
        )
      )}
    </div>
  )
}
