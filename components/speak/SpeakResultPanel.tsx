"use client"

import { XIcon } from "@pongpakbn/icons"
import { IconButton } from "@pongpakbn/ui"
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
    <div className={cn("rounded-control-md border border-border-subtle bg-background-subtle/30 p-3", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-caption font-bold uppercase tracking-wider text-text-secondary">{t("speak.resultTitle")}</span>
        <IconButton label={t("speak.closeResultAria")} size="sm" variant="ghost" icon={<XIcon size="sm"  />} type="button" onClick={onDismiss} />
      </div>
      <p className="mt-1.5 text-body-sm text-text-primary/85 leading-snug">{result.target}</p>
      <span className={cn('inline-block mt-2 text-caption font-semibold px-2 py-0.5 rounded-control-md', meta.className)}>
        {meta.text} ({result.score}%)
      </span>
      <p className="mt-1.5 text-caption text-text-secondary">{t("speak.resultNote")}</p>
      {/* diff ระดับ unit: เขียว=ตรง, แดงขีด=พูดผิด/หาย, อำพัน=พูดเกิน */}
      {result.score < 100 && (
        <p className="text-caption mt-2 leading-relaxed">
          <SpeakDiff diff={result.diff} />
        </p>
      )}
    </div>
  )
}
