"use client"

import { ChevronDown, Plus } from 'lucide-react'
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/I18nProvider"
import { cn } from "@/lib/utils"

// Quick Note / Scratchpad — ย่อได้ แปะโน้ตด่วนแล้วส่งไปเพิ่มเป็นประโยคได้
// controlled ทั้งหมด (state ความยื่อ/ค่าอยู่ที่ parent)
export default function ScratchpadCard({ open, onToggleOpen, value, onChange, onSend, onClear }: {
  open: boolean
  onToggleOpen: () => void
  value: string
  onChange: (v: string) => void
  onSend: () => void
  onClear: () => void
}) {
  const { t } = useI18n()
  return (
    <div className="bg-muted/30 p-3 sm:p-4 rounded-xl border border-border/60">
      <div className="flex items-center justify-between px-0.5">
        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={open}
          aria-controls="scratchpad-body"
          className="flex items-center gap-1.5 text-xs font-bold text-muted-foreground/90 uppercase tracking-wider hover:text-foreground transition-colors"
        >
          <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", !open && "-rotate-90")} />
          {t("scratchpad.title")}
          {value && !open && (
            <span className="rounded-full bg-primary/15 text-primary px-1.5 py-0.5 text-[11px] font-semibold normal-case tracking-normal">{t("scratchpad.hasNote")}</span>
          )}
        </button>
        {value && (
          <button
            type="button"
            onClick={onClear}
            className="text-[11px] font-medium text-muted-foreground hover:text-destructive"
          >
            {t("scratchpad.clear")}
          </button>
        )}
      </div>
      {open && (
        <div id="scratchpad-body" className="mt-2">
          <Textarea
            placeholder={t("scratchpad.placeholder")}
            className="resize-none min-h-40 bg-background border-border/40 focus-visible:ring-1 text-sm rounded-xl p-3"
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
          <Button
            type="button"
            variant="secondary"
            className="w-full mt-2 rounded-xl h-9 text-sm gap-1.5"
            onClick={onSend}
            disabled={!value.trim()}
          >
            <Plus className="h-4 w-4" /> {t("scratchpad.send")}
          </Button>
        </div>
      )}
    </div>
  )
}
