"use client"

// toggle คลัง ประโยค/คำศัพท์ (พร้อมจำนวน) — แยกเป็น component เพื่อ render สองที่:
// ใน aside (desktop) และแถวเหนือการ์ด (มือถือ) — สลับคลังเป็น action ที่ถี่ที่สุด
// ไม่ควรต้องเลื่อนผ่านการ์ด 8 ใบ + pagination ก่อนถึงปุ่ม (เดิม aside เป็น order-2 บนมือถือ)

import { Card } from "@/components/ui/card"
import { useI18n } from "@/components/I18nProvider"
import { getDict } from "@/lib/i18n"
import { cn } from "@/lib/utils"

export default function LibraryToggle({ active, sentences, vocab, onPick, className }: {
  active: 'sentences' | 'vocab'
  sentences: number
  vocab: number
  onPick: (id: 'sentences' | 'vocab') => void
  className?: string
}) {
  const { locale, t } = useI18n()
  return (
    <Card className={cn("w-full rounded-full p-1", className)}>
      <div className="grid grid-cols-2 gap-1">
        {([
          { id: 'sentences', key: 'common.nounSentences' },
          { id: 'vocab', key: 'common.nounVocab' },
        ] as const).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onPick(opt.id)}
            aria-pressed={active === opt.id}
            className={cn(
              "h-9 rounded-full px-3 font-semibold text-xs sm:text-sm transition-all flex items-center justify-center gap-1.5",
              active === opt.id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {t(opt.key)}
            {/* ป้ายรอง = อีกภาษาหนึ่ง (คงดีไซน์สองภาษาเดิม — สลับตามภาษา UI ที่เลือก) */}
            <span className={cn("hidden md:inline font-normal", active === opt.id ? "text-primary-foreground/70" : "text-muted-foreground")}>{getDict(locale === 'th' ? 'en' : 'th')[opt.key]}</span>
            <span className={cn("hidden sm:inline tabular-nums text-[11px]", active === opt.id ? "text-primary-foreground/80" : "text-muted-foreground")}>
              {opt.id === 'sentences' ? sentences : vocab}
            </span>
          </button>
        ))}
      </div>
    </Card>
  )
}
