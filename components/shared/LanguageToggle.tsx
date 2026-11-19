"use client"

// สลับภาษา UI ไทย ↔ English — สไตล์เดียวกับ ThemeToggle (วางข้างกันใน header)
// ปุ่มแสดงป้ายของ "ภาษาที่จะสลับไป" (ตอน en → 'ไทย', ตอน th → 'EN') บอกผลลัพธ์ของการกด

import { Button } from "@/components/ui/button"
import { useI18n } from "@/components/shared/I18nProvider"

export default function LanguageToggle() {
  const { locale, setLocale, t } = useI18n()

  return (
    <Button
      variant="ghost"
      size="sm"
      className="text-text-secondary"
      aria-label={t("langToggle.aria")}
      onClick={() => setLocale(locale === "th" ? "en" : "th")}
>
      <span className="text-caption font-semibold">{locale === "th" ? "EN" : "ไทย"}</span>
    </Button>
  )
}
