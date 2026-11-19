"use client"

// ตัวสลับภาษาของคลัง (ตาม mockup) — แถบธง+รหัสภาษา (เฉพาะภาษาที่ enabled ใน lib/languages.ts)
// ใช้ SegmentedControl ของ design system แบบ `scrollable` (6+ ตัวเลือกสั้นๆ เลื่อนข้างได้แทนล้นจอ)
// desktop: ในแถบบน · มือถือ: ใต้แถบบน — ใช้ตัวเดียวกัน ต่างแค่ className

import { SegmentedControl } from "@pongpakbn/ui"
import Flag from "@/components/shared/Flag"
import { useI18n } from "@/components/shared/I18nProvider"
import { LANGUAGES } from "@/lib/languages"

export default function LanguageSwitcher({ value, onChange, className }: { value: string; onChange: (code: string) => void; className?: string }) {
  const { t } = useI18n()
  const options = LANGUAGES.filter((l) => l.enabled).map((l) => ({
    value: l.code,
    icon: <Flag cc={l.cc} />,
    label: <span className="font-mono uppercase tracking-wide" title={l.label}>{l.code}</span>,
  }))
  return (
    <SegmentedControl
      aria-label={t("side.langAria")}
      size="sm"
      scrollable
      options={options}
      value={value}
      onValueChange={onChange}
      className={className}
    />
  )
}
