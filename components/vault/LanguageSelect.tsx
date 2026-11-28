"use client"

// ตัวเลือกภาษา (คลังที่กำลังดู) — แยกออกจาก RiPhSaApp: กลุ่มภาษาตามภูมิภาค + ธง
// รายการภาษา/สถานะ enabled อยู่ที่ lib/languages.ts (ใช้ร่วมกับการ์ด โหมดทบทวน และบทความ)

import { Select, SelectGroup, SelectItem } from "@pongpakbn/ui"
import Flag from "@/components/shared/Flag"
import { useI18n } from "@/components/shared/I18nProvider"
import type { TKey } from "@/lib/i18n"
import { LANG_BY_CODE } from "@/lib/languages"
import { cn } from "@/lib/utils"

// จัดกลุ่มภาษาตามภูมิภาคสำหรับ dropdown (แบบ SelectScrollable ของ shadcn — กลุ่ม + scroll)
// ชื่อกลุ่มเก็บเป็น dictionary key — แปลตามภาษา UI ตอน render
const LANG_GROUPS: { labelKey: TKey; codes: string[] }[] = [
  { labelKey: 'header.langGroupAsia', codes: ['ja', 'ko', 'zh', 'id'] },
  { labelKey: 'header.langGroupEurope', codes: ['en', 'de', 'fr', 'es', 'it', 'pt', 'ru'] },
]

// กลุ่มภาษาที่ "เปิดใช้" เท่านั้นที่จะโผล่ใน dropdown (enabled ที่ lib/languages.ts)
// ซ่อน stub ที่ยังไม่มีเนื้อหาจริงออกจาก dropdown กันรก — ข้ามกลุ่มที่ว่างไปด้วย
const VISIBLE_LANG_GROUPS = LANG_GROUPS
  .map((g) => ({ ...g, codes: g.codes.filter((c) => LANG_BY_CODE[c]?.enabled) }))
  .filter((g) => g.codes.length > 0)

export default function LanguageSelect({ value, onChange, className, disabled }: { value: string; onChange: (code: string) => void; className?: string; disabled?: boolean }) {
  const { t } = useI18n()
  return (
    <Select
      size="sm"
      className={cn("w-full", className)}
      value={value}
      onValueChange={onChange}
      disabled={disabled}
      placeholder={t('header.langSelectPlaceholder')}
      aria-label={t('header.langSelectPlaceholder')}
    >
      {VISIBLE_LANG_GROUPS.map((g) => (
        <SelectGroup key={g.labelKey} label={t(g.labelKey)}>
          {g.codes.map((code) => {
            const l = LANG_BY_CODE[code]
            if (!l) return null
            return (
              <SelectItem key={code} value={code}>
                <Flag cc={l.cc} /> {l.label}
              </SelectItem>
            )
          })}
        </SelectGroup>
      ))}
    </Select>
  )
}
