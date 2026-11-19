"use client"

// ช่องข้อความที่มีปุ่มไมค์ฝังขวา — พูดเพื่อเติมข้อความแทนการพิมพ์
// controlled: value/onChange เป็นของ parent เสมอ เสียงแค่เรียก onChange เหมือนพิมพ์ปกติ
// ใช้กับ "ภาษาเป้าหมาย" เท่านั้น (เช่น en-US) — ช่องคำแปล/โน้ตภาษาไทยควรใช้ Input/Textarea ธรรมดา
// เพราะ STT ภาษาไทยจับไม่แม่น พิมพ์เองเร็วกว่า
// รองรับ leadingIcon (ไอคอนซ้าย เช่น Search) เพื่อใช้ได้ทั้งในฟอร์มและช่องค้นหา

import * as React from 'react'
import { MicIcon, XIcon } from "@pongpakbn/icons"
import { IconButton } from "@pongpakbn/ui"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useI18n } from "@/components/shared/I18nProvider"
import { useSpeechRecognition } from "@/lib/use-speech-recognition"
import { cn } from "@/lib/utils"

type VoiceInputProps = {
  value: string
  onChange: (v: string) => void
  lang: string                   // BCP-47 ของภาษาที่จะฟัง เช่น "en-US", "ja-JP"
  multiline?: boolean            // true → Textarea, false → Input
  leadingIcon?: React.ReactNode  // ไอคอนด้านซ้าย (เช่น Search) — field จะเว้น padding ซ้ายให้
  onClear?: () => void           // ถ้าส่งมาและ value ไม่ว่าง → แสดงปุ่ม X ล้างค่าทางขวา
  placeholder?: string
  id?: string
  className?: string
  rows?: number                  // ใช้ตอน multiline เท่านั้น
  disabled?: boolean
  variant?: "default" | "onDark" // ส่งต่อให้ Input (single-line เท่านั้น — ยังไม่มี Textarea บนพื้นมืด)
  onFinalResult?: (text: string) => void // พูดจบประโยค (final) — เช่นหน้าแชท "พูดแล้วส่งเลย"
  onListenStart?: () => void // กดไมค์เริ่มฟัง — เช่นหยุดเสียงที่กำลังเล่น กันไมค์จับเสียงลำโพงตัวเอง
}

export function VoiceInput({
  value,
  onChange,
  lang,
  multiline = false,
  leadingIcon,
  onClear,
  placeholder,
  id,
  className,
  rows,
  disabled,
  variant,
  onFinalResult,
  onListenStart,
}: VoiceInputProps) {
  const { t } = useI18n()
  const { isListening, supported, start, stop } = useSpeechRecognition(lang, {
    // เขียนผลเสียง (รวม interim ระหว่างพูด) ตรงลง value ของช่อง
    onResult: (text, isFinal) => {
      onChange(text)
      if (isFinal && text) onFinalResult?.(text)
    },
  })

  // แสดงปุ่ม X เฉพาะตอนมีค่าจะล้าง
  const showClear = Boolean(onClear && value.length > 0)

  // เว้น padding ขวา "คงที่" เสมอ (ไม่ขึ้นกับว่ามีค่าหรือไม่) → พิมพ์ตัวแรกแล้วตัวอักษรไม่เด้งซ้าย
  // ไมค์ (ถ้ารองรับ) + X (ถ้า onClear) ต่างเป็น absolute อยู่แล้ว จึงแค่จองที่ไว้ล่วงหน้าให้พอดี
  const fieldClassName = cn(
    supported && (onClear ? "pr-[4.5rem]" : "pr-10"),
    !supported && onClear && "pr-10",
    leadingIcon && "pl-10",
    className,
  )

  return (
    <div className="relative">
      {leadingIcon && (
        <span className={cn(
          "absolute left-3.5 pointer-events-none flex items-center opacity-60",
          multiline ? "top-3" : "top-1/2 -translate-y-1/2",
        )}>
          {leadingIcon}
        </span>
      )}
      {multiline ? (
        <Textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} id={id} rows={rows} disabled={disabled} className={fieldClassName} />
      ) : (
        <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} id={id} disabled={disabled} variant={variant} className={fieldClassName} />
      )}
      {showClear && (
        <IconButton label={t("voice.clearAria")} size="sm" variant="ghost" icon={<XIcon size="sm"  />} type="button" onClick={onClear} className={cn(
            "absolute h-7 w-7 rounded-pill opacity-70 hover:opacity-100 hover:bg-text-primary/10",
            // มีปุ่มไมค์ → เลื่อน X ไปทางซ้ายให้พ้น; ไม่มี → ติดขอบขวา
            supported ? "right-10" : "right-2",
            multiline ? "top-2" : "top-1/2 -translate-y-1/2",
          )} />
      )}
      {supported && (
        <IconButton
          label={isListening ? t("voice.stopAria") : t("voice.speakAria")}
          size="sm"
          variant="ghost"
          pressed={isListening}
          onClick={() => {
            if (isListening) return stop()
            onListenStart?.()
            start()
          }}
          className={cn(
            "absolute right-2 opacity-70 hover:opacity-100",
            // Textarea สูง → วางปุ่มมุมขวาบน; Input → กึ่งกลางแนวตั้ง
            multiline ? "top-2" : "top-1/2 -translate-y-1/2",
          )}
          icon={
            isListening ? (
              <span className="relative flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full rounded-pill bg-feedback-danger-solid opacity-75 animate-ping" />
                <span className="relative inline-flex h-3 w-3 rounded-pill bg-feedback-danger-solid" />
              </span>
            ) : (
              <MicIcon size="sm" />
            )
          }
        />
      )}
    </div>
  )
}
