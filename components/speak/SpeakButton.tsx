"use client"

// component "ปุ่มพูดตาม" — กดแล้วใช้ไมโครโฟนจับเสียง แล้วเทียบกับประโยคเป้าหมาย
// ใช้ scoreSpeech (edit-distance ระดับคำ) แทน word-overlap เดิม → จับคำพูดผิดได้ (substitution)
// แสดง word-diff (เขียว=ตรง, แดงขีด=พูดผิด/หาย, อำพัน=พูดเกิน)
//
// หมายเหตุ: คะแนนคือ "ความถูกต้องของคำที่พูด" (word accuracy) ไม่ใช่คะแนนการออกเสียง
// เพราะ STT แปลงเสียง→ตัวอักษร และมักทนต่อการออกเสียงผิดเล็กน้อย — ฉลากจึงเขียนให้ตรงนั้น
// คิดจาก final transcript เท่านั้น (ไม่ใช่ interim) เพื่อไม่ให้คะแนนเด้งขณะพูด
//
// ถ้าหุ้มด้วย SpeakResultContext (เช่นในหน้าหลัก) → ส่งผลขึ้นไปแสดงใน column ขวา แทนโชว์ overlay เอง
// ถ้าไม่มี context (ใช้เดี่ยวๆ นอกหน้าหลัก/หน้าทบทวน) → โชว์ overlay ลอยข้างปุ่มตามเดิม

import { createContext, useContext, useEffect } from 'react'
import { Mic, Check } from 'lucide-react'
import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/shared/I18nProvider"
import type { TFunction } from "@/lib/i18n"
import { useSpeechRecognition } from "@/lib/use-speech-recognition"
import { scoreSpeech, type DiffToken } from "@/lib/levenshtein"
import { cn } from "@/lib/utils"
import { toast } from "@/lib/toast"

// ผลฝึกพูดที่ส่งขึ้นไปแสดงใน column ขวา — target = ข้อความที่ฝึก, score/diff = ผลการเทียบ
export type SpeakResult = {
  target: string
  score: number
  diff: DiffToken[]
}

// context: ค่า = ฟังก์ชันส่งผลขึ้น (null = เคลียร์) — ถ้ามี แปลว่าอยู่ในที่ที่อยากรับผลไปแสดงข้างนอก
export const SpeakResultContext = createContext<((r: SpeakResult | null) => void) | null>(null)

// แปลงคะแนน → ข้อความ + class สี (ใช้ร่วมระหว่าง overlay และกล่องใน column ขวา)
// รับ t จากผู้เรียก (ฟังก์ชันเปล่าไม่ใช่ component — ใช้ hook ไม่ได้)
export function speakScoreMeta(score: number, t: TFunction): { text: string; className: string } {
  if (score >= 80) return { text: t('speak.scoreGreat'), className: 'bg-green-500/15 text-green-700 dark:text-green-400' }
  if (score >= 50) return { text: t('speak.scoreClose'), className: 'bg-amber-500/15 text-amber-700 dark:text-amber-400' }
  return { text: t('speak.scoreRetry'), className: 'bg-red-500/15 text-red-700 dark:text-red-400' }
}

// แสดง diff ระดับ unit (คำ หรือ ตัวอักษรกรณีภาษาไร้ช่องว่าง)
// เขียว=ตรง, แดงขีด=พูดผิด/หาย, อำพัน=พูดเกิน
// ใช้ร่วมระหว่าง overlay ของปุ่ม และกล่องผลใน column ขวา — เคยซ้ำกันถึง 2 ที่จนดึงมารวม
// charMode (CJK): token เป็นตัวอักษรเดี่ยว → ไม่เติมช่องว่างระหว่างตัว ไม่งั้น "你好吗" จะกลายเป็น "你 好 吓"
export function SpeakDiff({ diff }: { diff: DiffToken[] }) {
  const charMode = diff.length > 0 && diff.every((t) => t.value.length <= 1)
  return (
    <>
      {diff.map((t, i) => (
        <span
          key={i}
          className={cn(
            t.type === 'ok' && 'text-foreground',
            t.type === 'miss' && 'text-red-600 dark:text-red-400 line-through',
            t.type === 'extra' && 'text-amber-600 dark:text-amber-400',
          )}
        >
          {t.value}{charMode ? '' : ' '}
        </span>
      ))}
    </>
  )
}

type SpeakButtonProps = {
  target: string // ประโยค/คำที่จะให้พูดตาม
  lang: string // รหัส BCP-47 เช่น "en-US"
  className?: string
  buttonClassName?: string // ลงที่ปุ่มเอง (className ลงที่ wrapper) — ใช้ขยาย touch target ใน context ที่ปุ่มโดด เช่น การ์ดทบทวน (40px)
}

export default function SpeakButton({ target, lang, className, buttonClassName }: SpeakButtonProps) {
  const { t } = useI18n()
  const { isListening, finalTranscript, error, supported, start, reset } = useSpeechRecognition(lang)
  const publish = useContext(SpeakResultContext)

  const result = finalTranscript ? scoreSpeech(target, finalTranscript) : null

  // ส่งผลขึ้น context (ถ้ามี provider หุ้ม) → ไปแสดงใน column ขวา; ยังไม่จบประโยค → ส่ง null เคลียร์
  useEffect(() => {
    if (!publish) return
    const r = finalTranscript ? scoreSpeech(target, finalTranscript) : null
    publish(r ? { target, score: r.score, diff: r.diff } : null)
  }, [publish, finalTranscript, target])

  // browser ไม่รองรับ (เช่น Firefox) → โชว์ปุ่มโปร่งแสงแจ้งแทน จะได้ไม่หายไปโดยไม่รู้สาเหตุ
  if (!supported) {
    return (
      <Button
        type="button"
        size="icon"
        variant="ghost"
        title={t("speak.unsupportedTitle")}
        aria-label={t("speak.unsupportedAria")}
        className={cn("h-8 w-8 rounded-full shrink-0 opacity-40 cursor-not-allowed", buttonClassName, className)}
        onClick={() => toast(t("speak.unsupportedToast"), { tone: "error" })}
      >
        <Mic className="h-4 w-4 text-muted-foreground" />
      </Button>
    )
  }

  const passed = result !== null && result.score >= 80

  const handleClick = () => {
    if (finalTranscript) reset()
    start()
  }

  const meta = result ? speakScoreMeta(result.score, t) : null

  return (
    // root เป็น relative ขนาดพอดีปุ่ม → ผล/ข้อผิดพลาดโผล่เป็น overlay absolute ใต้ปุ่ม (กึ่งกลาง) ไม่ดันเนื้อหาการ์ด (UI ไม่เคลื่อน)
    // ตกลงใต้ปุ่มแทนที่จะยื่นข้าง (left-full) เพราะใน dialog จอแคบของขวาไม่พอ → เคยถูก clip ที่ขอบ
    <div className={cn("relative", className)}>
      <Button
        type="button"
        size="icon"
        variant={isListening || passed ? 'default' : 'ghost'}
        title={isListening ? t('speak.listening') : t('speak.startTitle')}
        aria-label={isListening ? t('speak.listening') : t('speak.speakAria', { text: target })}
        className={cn(
          'h-8 w-8 rounded-full shrink-0',
          buttonClassName,
          isListening && 'animate-pulse',
          // วงแหวนบางๆ ตลอดเวลา → แยกจากปุ่ม "อ่านเสียง" (ลำโพงเปล่า) ให้เห็นชัดว่าอันนี้คือ "พูดตาม/ไมค์"
          !isListening && !passed && 'ring-1 ring-border',
        )}
        onClick={handleClick}
      >
        {passed ? <Check className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
      </Button>

      {/* overlay ใต้ปุ่ม — โชว์เฉพาะตอนไม่ได้หุ้มด้วย context (fallback)
          ตอนอยู่ในหน้าหลัก/หน้าทบทวน ผลจะถูกส่งขึ้นไปแสดงผ่าน context แทน */}
      {result && !publish && meta && (
        <div className="pointer-events-none absolute top-full mt-1 left-1/2 -translate-x-1/2 z-20 max-w-64 rounded-lg border border-foreground/25 dark:border-white/15 bg-background/95 p-2 text-center shadow-sm backdrop-blur">
          <span className={cn('inline-block text-xs font-semibold px-2 py-0.5 rounded-md', meta.className)}>
            {meta.text} ({result.score}%)
          </span>
          {/* diff ระดับ unit: เขียว=ตรง, แดงขีด=พูดผิด/หาย, อำพัน=พูดเกิน */}
          {result.score < 100 && (
            <p className="text-xs mt-1 leading-relaxed">
              <SpeakDiff diff={result.diff} />
            </p>
          )}
        </div>
      )}

      {error === 'not-allowed' && (
        <p className="pointer-events-none absolute top-full mt-1 left-1/2 -translate-x-1/2 z-20 max-w-48 text-center text-xs text-red-600 dark:text-red-400">{t('speak.micDenied')}</p>
      )}
      {error && error !== 'not-allowed' && error !== 'no-speech' && error !== 'aborted' && (
        <p className="pointer-events-none absolute top-full mt-1 left-1/2 -translate-x-1/2 z-20 text-center text-xs text-red-600 dark:text-red-400">{t('speak.micError', { error })}</p>
      )}
    </div>
  )
}
