"use client"

import { useState } from 'react'
import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/shared/I18nProvider"

// หน้าที่จะแสดงใน pager: รวมหน้าแรก/หน้าสุดท้าย และ current ± span — ใส่ … ตรงช่องว่างระหว่างหน้าที่ตัดออก
function pageWindow(current: number, total: number, span = 2): (number | '…')[] {
  const set = new Set<number>([1, total])
  for (let p = current - span; p <= current + span; p++) {
    if (p >= 1 && p <= total) set.add(p)
  }
  const sorted = [...set].sort((a, b) => a - b)
  const out: (number | '…')[] = []
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) out.push('…')
    out.push(sorted[i])
  }
  return out
}

// ตัวควบคุม pagination — ปุ่มเลขหน้าเรียงกัน โดยหน้าปัจจุบันเป็นช่องใส่เลข (พิมพ์แล้วกด Enter/blur เพื่อกระโดด)
export default function Pagination({ current, pageCount, onPageChange }: {
  current: number
  pageCount: number
  onPageChange: (p: number) => void
}) {
  const { t } = useI18n()
  const [draft, setDraft] = useState(String(current))
  // sync เลขในช่องเมื่อหน้าเปลี่ยนจากข้างนอก (เช่น reset ตอนกรอง หรือ กดปุ่มเลขอื่น)
  // ปรับตอน render (เทียบค่า current กับรอบก่อนหน้า) แทน effect — หลีก setState-in-effect/cascading render
  const [lastCurrent, setLastCurrent] = useState(current)
  if (current !== lastCurrent) {
    setLastCurrent(current)
    setDraft(String(current))
  }

  if (pageCount <= 1) return null

  const go = (p: number) => onPageChange(Math.max(1, Math.min(pageCount, p)))
  const commit = () => {
    const n = parseInt(draft, 10)
    if (Number.isFinite(n)) go(n)
    else setDraft(String(current))
  }

  // ปุ่มเลขหน้า = outline มาตรฐาน (ได้ focus ring ตามชุดปุ่มทั้งแอป) — บีบเป็นสี่เหลี่ยมเล็กให้พอดีเลข
  const numBtn = "h-8 min-w-8 px-1 rounded-control-md text-caption text-text-secondary hover:text-text-primary tabular-nums"

  return (
    // pr เว้นโซน FAB ล่างขวาบนจอ sm–md (หน้ายัง scroll ตามธรรมชาติ + FAB ยังแสดง)
    // lg ขึ้นไป FAB ถูกแทนด้วยปุ่ม "เพิ่ม" ในแถวแท็บแล้ว → ไม่ต้องเว้น
    <div className="flex items-center justify-center sm:justify-end sm:pr-18 lg:pr-0 gap-1 mt-5 flex-wrap">
      {pageWindow(current, pageCount).map((p, i) =>
        p === '…' ? (
          <span key={`gap-${i}`} className="px-0.5 text-caption text-text-secondary">…</span>
        ) : p === current ? (
          <input
            key="current"
            type="text"
            inputMode="numeric"
            value={draft}
            onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ''))}
            onBlur={commit}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
            aria-label={t("pagination.inputAria")}
            className="h-8 w-9 text-center rounded-control-md border border-action-primary-default bg-action-primary-default text-caption font-semibold text-action-primary-foreground tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring/60"
          />
        ) : (
          <Button key={p} type="button" variant="secondary" size="sm" onClick={() => go(p)} className={numBtn}>
            {p}
          </Button>
        ),
      )}
    </div>
  )
}
