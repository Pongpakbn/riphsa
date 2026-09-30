"use client"

import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { speakScoreMeta, SpeakDiff, type SpeakResult } from "@/components/speak/SpeakButton"
import { useI18n } from "@/components/shared/I18nProvider"
import { cn } from "@/lib/utils"

// ผลฝึกพูดล่าสุด — แผงลอยล่างซ้ายจอทุกขนาด (สไตล์ wrapper คุมผ่าน className ที่ call site)
export default function SpeakResultPanel({ result, onDismiss, className }: {
  result: SpeakResult
  onDismiss: () => void
  className?: string
}) {
  const { t } = useI18n()
  const meta = speakScoreMeta(result.score, t)
  return (
    <div className={cn("rounded-md border border-foreground/25 dark:border-white/15 bg-muted/30 p-3", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{t("speak.resultTitle")}</span>
        <Button type="button" variant="ghost" size="icon-xs" onClick={onDismiss} aria-label={t("speak.closeResultAria")}>
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
      <p className="mt-1.5 text-sm text-foreground/85 leading-snug">{result.target}</p>
      <span className={cn('inline-block mt-2 text-xs font-semibold px-2 py-0.5 rounded-md', meta.className)}>
        {meta.text} ({result.score}%)
      </span>
      <p className="mt-1.5 text-[11px] text-muted-foreground">{t("speak.resultNote")}</p>
      {/* diff ระดับ unit: เขียว=ตรง, แดงขีด=พูดผิด/หาย, อำพัน=พูดเกิน */}
      {result.score < 100 && (
        <p className="text-xs mt-2 leading-relaxed">
          <SpeakDiff diff={result.diff} />
        </p>
      )}
    </div>
  )
}
