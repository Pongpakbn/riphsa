"use client"

import Flag from "@/components/Flag"
import { LANG_BY_CODE } from "@/lib/languages"

// รายการ "ล่าสุด" — ข้อความที่เพิ่งกดฟัง (บันทึกตอนกด speak) ไว้กดซ้ำได้ทันทีตอนคุยจริง
export type RecentPlayed = { text: string; langCode: string; ts: number }

// แถบ chip เลื่อนแนวนอน — แสดงเฉพาะตอนมีรายการ (parent เช็ค length เอง)
export default function RecentPlayedBar({ items, onSpeak, onClear }: {
  items: RecentPlayed[]
  onSpeak: (text: string, opts?: { rate?: number; lang?: string }) => void
  onClear: () => void
}) {
  // localStorage เสียรูป (valid JSON แต่ไม่ใช่ array / รายการผิด shape) → กรองเหลือของที่ใช้ได้ กัน render/กดแล้วพัง
  const list = (Array.isArray(items) ? items : []).filter((r) => typeof r?.text === 'string' && typeof r?.langCode === 'string')
  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/60 shrink-0">ล่าสุด</span>
      {list.map((r, i) => {
        const l = LANG_BY_CODE[r.langCode]
        return (
          <button
            key={`${r.langCode}-${r.text}-${i}`}
            type="button"
            onClick={() => onSpeak(r.text, { lang: r.langCode })}
            title={r.text}
            className="inline-flex items-center gap-1.5 shrink-0 text-xs font-medium px-2.5 py-1.5 rounded-full border border-border/60 bg-background hover:bg-muted text-foreground transition-colors"
          >
            {l && <Flag cc={l.cc} className="h-3 w-3" />}
            <span className="truncate max-w-28">{r.text}</span>
          </button>
        )
      })}
      <button
        type="button"
        onClick={onClear}
        aria-label="ล้างรายการล่าสุด"
        className="shrink-0 text-[10px] font-medium text-muted-foreground/60 hover:text-red-600 px-1.5"
      >
        ล้าง
      </button>
    </div>
  )
}
