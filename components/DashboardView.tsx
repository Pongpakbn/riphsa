"use client"

// มุมมอง "แดชบอร์ด" — สถิติการทบทวนจาก reviewHistory + การกระจาย maturity ของภาษาปัจจุบัน
// เรนเดอร์ด้วย CSS/SVG ล้วน (ไม่มี chart lib) — กราฟแท่งง่ายๆ จาก div

import { useMemo } from "react"
import { Flame, Target, TrendingUp, Layers } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import Flag from "@/components/Flag"
import { streak, reviewsPerDay, accuracy, maturityCounts } from "@/lib/stats"
import type { ReviewLog } from "@/lib/db/queries"
import type { Sentence, Vocab } from "@/lib/types"

type Props = {
  reviewHistory: ReviewLog[]
  sentences: Sentence[]
  vocab: Vocab[]
  langLabel?: string
  langCc?: string
}

function StatCard({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: string; hint?: string }) {
  return (
    <Card className="border-border/70 shadow-sm rounded-2xl bg-card/60">
      <CardContent className="p-4 flex flex-col gap-1">
        <div className="flex items-center gap-1.5 text-muted-foreground">
          {icon}
          <span className="text-xs font-medium">{label}</span>
        </div>
        <span className="text-2xl font-bold text-foreground tabular-nums">{value}</span>
        {hint && <span className="text-[11px] text-muted-foreground/80">{hint}</span>}
      </CardContent>
    </Card>
  )
}

export default function DashboardView({ reviewHistory, sentences, vocab, langLabel, langCc }: Props) {
  const stats = useMemo(() => {
    const s = streak(reviewHistory)
    const acc = accuracy(reviewHistory)
    const perDay = reviewsPerDay(reviewHistory, 14)
    const total = reviewHistory.length
    const today = perDay[perDay.length - 1]?.count ?? 0
    const maxDay = Math.max(1, ...perDay.map((d) => d.count))
    const mat = maturityCounts([...sentences, ...vocab])
    return { s, acc, perDay, total, today, maxDay, mat }
  }, [reviewHistory, sentences, vocab])

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard icon={<Flame className="w-4 h-4 text-orange-500" />} label="streak" value={`${stats.s}`} hint="วันติดต่อกัน" />
        <StatCard icon={<Target className="w-4 h-4 text-sky-500" />} label="วันนี้" value={`${stats.today}`} hint={`รวม ${stats.total} ครั้ง`} />
        <StatCard icon={<TrendingUp className="w-4 h-4 text-emerald-500" />} label="แม่นยำ" value={stats.acc === null ? "—" : `${Math.round(stats.acc * 100)}%`} hint="รอบที่ผ่าน" />
        <StatCard icon={<Layers className="w-4 h-4 text-violet-500" />} label="การ์ด" value={`${stats.mat.new + stats.mat.learning + stats.mat.mature}`} hint={`${stats.mat.mature} แก่กล้า`} />
      </div>

      {/* กราฟแท่ง: การทบทวน 14 วันล่าสุด */}
      <Card className="border-border/70 shadow-sm rounded-2xl bg-card/60">
        <CardContent className="p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">การทบทวน 14 วันล่าสุด</span>
            {langLabel && (
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                {langCc && <Flag cc={langCc} />} {langLabel}
              </span>
            )}
          </div>
          <div className="flex items-end gap-1 h-24">
            {stats.perDay.map((d) => (
              <div key={d.day} className="flex-1 flex flex-col items-center justify-end h-full gap-1" title={`${d.day}: ${d.count}`}>
                <div
                  className="w-full rounded-t bg-primary/70 min-h-1"
                  style={{ height: `${(d.count / stats.maxDay) * 100}%` }}
                />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* การกระจาย maturity (ภาษาปัจจุบัน) */}
      <Card className="border-border/70 shadow-sm rounded-2xl bg-card/60">
        <CardContent className="p-4 flex flex-col gap-3">
          <span className="text-xs font-semibold text-muted-foreground">ระดับการ์ด{langLabel ? ` ภาษา${langLabel}` : ""}</span>
          <div className="flex flex-col gap-2">
            {([
              { label: "ใหม่ (ยังไม่เรียน)", count: stats.mat.new, cls: "bg-muted" },
              { label: "กำลังเรียน", count: stats.mat.learning, cls: "bg-sky-500/70" },
              { label: "แก่กล้า", count: stats.mat.mature, cls: "bg-emerald-500/70" },
            ] as const).map((row) => {
              const total = stats.mat.new + stats.mat.learning + stats.mat.mature || 1
              return (
                <div key={row.label} className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground w-28 shrink-0">{row.label}</span>
                  <div className="flex-1 h-5 rounded bg-muted/40 overflow-hidden">
                    <div className={`h-full ${row.cls}`} style={{ width: `${(row.count / total) * 100}%` }} />
                  </div>
                  <span className="text-xs font-medium tabular-nums w-6 text-right">{row.count}</span>
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
