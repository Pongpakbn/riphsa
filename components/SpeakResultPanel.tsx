"use client"

import { speakScoreMeta, SpeakDiff, type SpeakResult } from "@/components/SpeakButton"
import { cn } from "@/lib/utils"

// ผลฝึกพูดล่าสุด — โผล่ใน aside แทน overlay ติดปุ่ม (กดปุ่มไมค์ในการ์ดแล้วผลจะมาแสดงตรงนี้)
export default function SpeakResultPanel({ result, onDismiss }: {
  result: SpeakResult
  onDismiss: () => void
}) {
  const meta = speakScoreMeta(result.score)
  return (
    <div className="rounded-md border border-border/60 bg-muted/30 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">ผลฝึกพูด</span>
        <button type="button" onClick={onDismiss} aria-label="ปิดผลฝึกพูด" className="text-muted-foreground hover:text-foreground leading-none">✕</button>
      </div>
      <p className="mt-1.5 text-sm text-foreground/85 leading-snug">{result.target}</p>
      <span className={cn('inline-block mt-2 text-xs font-semibold px-2 py-0.5 rounded-md', meta.className)}>
        {meta.text} ({result.score}%)
      </span>
      <p className="mt-1.5 text-[10px] text-muted-foreground/60">วัดความถูกต้องของคำที่พูด ไม่ใช่คุณภาพการออกเสียง</p>
      {/* diff ระดับ unit: เขียว=ตรง, แดงขีด=พูดผิด/หาย, อำพัน=พูดเกิน */}
      {result.score < 100 && (
        <p className="text-xs mt-2 leading-relaxed">
          <SpeakDiff diff={result.diff} />
        </p>
      )}
    </div>
  )
}
