"use client"

// component "ปุ่มพูดตาม" — กดแล้วใช้ไมโครโฟนจับเสียง แล้วเทียบกับประโยคเป้าหมาย
// (บทเรียน: แยก component + รับค่าเข้าทาง props + ใช้ hook เป็น state ของตัวเอง)

import { Mic, Check, X } from 'lucide-react'
import { Button } from "@/components/ui/button"
import { useSpeechRecognition } from "@/lib/use-speech-recognition"
import { cn } from "@/lib/utils"

// ทำความสะอาดข้อความก่อนเปรียบเทียบ: lowercase + เก็บเฉพาะตัวอักษร/ตัวเลข/ช่องว่าง
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '') // ลบเครื่องหมายวรรณยุกต์/วรรคตอน (รองรับหลายภาษาด้วย \p{L})
    .replace(/\s+/g, ' ')
    .trim()

// เปรียบเทียบ "ประโยคที่พูด" กับ "ประโยคเป้าหมาย" → คะแนน 0-100
function compareSpeech(target: string, spoken: string) {
  const t = normalize(target)
  const s = normalize(spoken)
  if (!s) return { score: 0, exact: false }
  if (t === s) return { score: 100, exact: true }
  // นับคำที่ตรงกัน (word overlap) / จำนวนคำทั้งหมดของประโยคที่ยาวกว่า
  const targetWords = new Set(t.split(' '))
  const spokenWords = s.split(' ')
  const hits = spokenWords.filter((w) => targetWords.has(w)).length
  const score = Math.round((hits / Math.max(targetWords.size, spokenWords.length)) * 100)
  return { score, exact: false }
}

type SpeakButtonProps = {
  target: string // ประโยค/คำที่จะให้พูดตาม
  lang: string // รหัส BCP-47 เช่น "en-US"
  className?: string
}

export default function SpeakButton({ target, lang, className }: SpeakButtonProps) {
  const { isListening, transcript, error, supported, start, reset } = useSpeechRecognition(lang)

  // browser ไม่รองรับ (เช่น Firefox) → ซ่อนปุ่มเลย
  if (!supported) return null

  const result = transcript ? compareSpeech(target, transcript) : null
  const passed = result !== null && result.score >= 80

  const handleClick = () => {
    // ถ้ามีผลเดิมอยู่ → เคลียร์ก่อนเริ่มรอบใหม่
    if (transcript) reset()
    start()
  }

  // กำหนดสี/ข้อความผลตามคะแนน
  const resultStyle =
    result === null
      ? ''
      : result.score >= 80
        ? 'bg-green-500/15 text-green-700 dark:text-green-400'
        : result.score >= 50
          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
          : 'bg-red-500/15 text-red-700 dark:text-red-400'
  const resultText =
    result === null
      ? ''
      : result.score >= 80
        ? '✓ เก่งมาก'
        : result.score >= 50
          ? 'ใกล้เคียง'
          : 'ลองอีกครั้ง'

  return (
    <div className={cn("flex flex-col items-end gap-1", className)}>
      <Button
        type="button"
        size="icon"
        variant={isListening || passed ? 'default' : 'ghost'}
        aria-label={isListening ? 'กำลังฟัง...' : `พูดตามประโยค: ${target}`}
        className={cn(
          'h-8 w-8 rounded-full shrink-0',
          isListening && 'animate-pulse',
        )}
        onClick={handleClick}
      >
        {passed ? <Check className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
      </Button>

      {/* ผลการเทียบ + ข้อความที่จับได้ */}
      {result && (
        <div className="text-right">
          <span className={cn('inline-block text-xs font-semibold px-2 py-0.5 rounded-md', resultStyle)}>
            {resultText} ({result.score}%)
          </span>
          {result.score < 100 && (
            <p className="text-xs text-muted-foreground/80 mt-1 max-w-[14rem]">
              <span className="inline-flex items-center gap-0.5">
                <X className="h-3 w-3" /> ได้ยิน: {transcript}
              </span>
            </p>
          )}
        </div>
      )}

      {error === 'not-allowed' && (
        <p className="text-xs text-red-600 max-w-[12rem]">อนุญาตใช้ไมโครโฟนในเบราว์เซอร์ด้วย</p>
      )}
      {error && error !== 'not-allowed' && error !== 'no-speech' && error !== 'aborted' && (
        <p className="text-xs text-red-600">เกิดข้อผิดพลาด ({error})</p>
      )}
    </div>
  )
}
