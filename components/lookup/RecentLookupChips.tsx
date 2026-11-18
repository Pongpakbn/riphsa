"use client"

// chip "แปลล่าสุด" — คำที่เคยแปล (เขียนโดย OnlineLookup ลง riphsa:lookup-recent) มาโชว์ใน LookupDialog
// ตอนยังไม่ได้พิมพ์อะไร กดแล้วเติมคำเก่าให้แปลทันที — เหมาะกับการใช้คำเดิมซ้ำตอนคุยจริง

import { HistoryIcon } from "@pongpakbn/icons"
import { Button } from "@/components/ui/button"
import { useLocalStorage } from "@/lib/use-local-storage"
import { LANG_BY_CODE } from "@/lib/languages"
import Flag from "@/components/shared/Flag"
import { useI18n } from "@/components/shared/I18nProvider"

type RecentItem = { q: string; langCode: string; mode: "word" | "sentence"; ts: number }

const RECENT_KEY = "riphsa:lookup-recent"

export default function RecentLookupChips({
  langCode,
  onPick,
}: {
  langCode: string // โชว์เฉพาะของภาษาที่เปิดอยู่ — กดแล้วแปลในภาษาเดียวกับที่เคยแปลไว้
  onPick: (q: string, mode: "word" | "sentence") => void
}) {
  const { t } = useI18n()
  const [recent] = useLocalStorage<RecentItem[]>(RECENT_KEY, [])
  // localStorage ถูกแก้เป็น valid-JSON-but-wrong-shape ได้ — guard container + กรองรายการที่ใช้ได้จริง
  const items = (Array.isArray(recent) ? recent : []).filter(
    (r) => typeof r?.q === "string" && r.q.length > 0 && r.langCode === langCode,
  )

  if (items.length === 0) return null

  return (
    <div className="w-full">
      <p className="text-caption font-semibold uppercase tracking-wider text-text-secondary flex items-center gap-1 mb-1.5 justify-center">
        <HistoryIcon size="sm"  /> {t("lookup.recentTitle")}
      </p>
      <div className="flex flex-wrap gap-1 justify-center">
        {items.slice(0, 6).map((r, i) => {
          const l = LANG_BY_CODE[r.langCode]
          return (
            <Button
              key={`${r.q}-${r.langCode}-${i}`}
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onPick(r.q, r.mode === "word" ? "word" : "sentence")}
            >
              {l && <Flag cc={l.cc} className="h-2.5 w-2.5" />}
              <span className="truncate max-w-24">{r.q}</span>
            </Button>
          )
        })}
      </div>
    </div>
  )
}
