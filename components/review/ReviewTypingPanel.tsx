"use client"

// แผงฝึกพิมพ์ในโหมดทบทวน — พิมพ์ข้อความเป้าหมายจากความจำแล้วตรวจด้วย scoreTyping
// (retrieval practice: ผลิตข้อความเอง แรงกว่าการอ่านเฉลย — ช่องโหว่ #3 ของแอป)
// แยกเป็น leaf component ตามแผน (ReviewSession ห้ามโต) —
// state ท้องถิ่นมีแค่ข้อความที่พิมพ์; การเฉลย (revealed) และให้คะแนน (1–4) อยู่ที่ ReviewSession
//
// checked = ตรวจแล้ว: input กลายเป็น readOnly + blur คืนคีย์ลัด 1–4 ให้ window handler ของหน้าทบทวน

import { useRef, useState } from "react"
import { Button } from "@/components/ui/button"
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
      <input
        ref={inputRef}
        // เจตนา: โหมดฝึกเต็มจอ เฟกัสช่องพิมพ์ทันทีที่เข้าการ์ด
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
        className={cn(
          "w-full rounded-xl border bg-card px-3 py-2.5 text-base text-center outline-none transition-colors",
          "border-foreground/25 dark:border-white/15 focus-visible:border-(--lang-accent-ink)/50 focus-visible:ring-2 focus-visible:ring-(--lang-accent)/25",
          checked && "opacity-70",
        )}
      />

      {!checked ? (
        <Button variant="secondary" className="rounded-xl" onClick={check} disabled={!input.trim()}>
          {t("review.check")}
        </Button>
      ) : (
        result && meta && (
          <div className="flex flex-col gap-1.5 rounded-xl border border-foreground/25 dark:border-white/15 bg-background/60 p-3 text-center">
            <span className={cn("inline-block self-center text-xs font-semibold px-2 py-0.5 rounded-md", meta.className)}>
              {meta.text} ({result.score}%)
            </span>
            {/* diff ของสิ่งที่พิมพ์: เขียว=ตรง แดงขีด=ผิด/หาย อำพัน=เกิน — ชุดสีเดียวกับผลฝึกพูด */}
            <p className="text-xs leading-relaxed">
              <SpeakDiff diff={result.diff} />
            </p>
            {/* เฉลยจริง + คำอ่าน — diff เทียบคำอ่านจะโชว์คำอ่าน ไม่ใช่อักษรต้นฉบับ ต้องบอกทั้งคู่ */}
            <p className="text-sm font-semibold text-foreground wrap-anywhere">{target}</p>
            {reading && <p className="text-xs italic text-muted-foreground">{reading}</p>}
            {result.matchedAgainst === "reading" && (
              <p className="text-[11px] text-muted-foreground">{t("review.matchedReading")}</p>
            )}
          </div>
        )
      )}
    </div>
  )
}
