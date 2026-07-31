"use client"

// component "ปุ่มพูดตาม" — กดแล้วใช้ไมโครโฟนจับเสียง แล้วเทียบกับประโยคเป้าหมาย
// ใช้ scoreSpeech (edit-distance ระดับคำ) แทน word-overlap เดิม → จับคำพูดผิดได้ (substitution)
// แสดง word-diff (เขียว=ตรง, แดงขีด=พูดผิด/หาย, อำพัน=พูดเกิน) + ส่งคะแนนกลับผ่าน onScore

import { useEffect, useRef } from 'react'
import { Mic, Check } from 'lucide-react'
import { Button } from "@/components/ui/button"
import { useSpeechRecognition } from "@/lib/use-speech-recognition"
import { scoreSpeech } from "@/lib/levenshtein"
import { cn } from "@/lib/utils"

type SpeakButtonProps = {
  target: string // ประโยค/คำที่จะให้พูดตาม
  lang: string // รหัส BCP-47 เช่น "en-US"
  className?: string
  onScore?: (r: { score: number; transcript: string }) => void
}

export default function SpeakButton({ target, lang, className, onScore }: SpeakButtonProps) {
  const { isListening, transcript, error, supported, start, reset } = useSpeechRecognition(lang)

  // บันทึกคะแนน "รอบสุดท้าย" ครั้งเดียวเมื่อหยุดฟังแล้วมี transcript — กันเรียกซ้ำจาก interim
  // สำคัญ: hook ต้องอยู่ก่อน early return (!supported) ตามกฎ Rules of Hooks
  const scoredRef = useRef(false)
  useEffect(() => {
    if (isListening) {
      scoredRef.current = false // เริ่มรอบใหม่ → อนุญาตให้บันทึกอีกครั้ง
    } else if (transcript && !scoredRef.current) {
      scoredRef.current = true
      onScore?.({ score: scoreSpeech(target, transcript).score, transcript })
    }
  }, [isListening, transcript, target, onScore])

  // browser ไม่รองรับ (เช่น Firefox) → ซ่อนปุ่มเลย (หลังเรียก hook ครบแล้ว)
  if (!supported) return null

  const result = transcript ? scoreSpeech(target, transcript) : null
  const passed = result !== null && result.score >= 80

  const handleClick = () => {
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

      {/* ผลการเทียบ + word-diff */}
      {result && (
        <div className="text-right max-w-[16rem]">
          <span className={cn('inline-block text-xs font-semibold px-2 py-0.5 rounded-md', resultStyle)}>
            {resultText} ({result.score}%)
          </span>
          {/* diff ระดับคำ: เขียว=ตรง, แดงขีด=พูดผิด/หาย, อำพัน=พูดเกิน */}
          {result.score < 100 && (
            <p className="text-xs mt-1 leading-relaxed">
              {result.diff.map((t, i) => (
                <span
                  key={i}
                  className={cn(
                    t.type === 'ok' && 'text-foreground/70',
                    t.type === 'miss' && 'text-red-600 dark:text-red-400 line-through',
                    t.type === 'extra' && 'text-amber-600 dark:text-amber-400',
                  )}
                >
                  {t.value}{' '}
                </span>
              ))}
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
