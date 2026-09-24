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
      size="icon"
      className="h-9 w-9 rounded-full text-zinc-300 hover:bg-white/10 hover:text-white"
      aria-label={t("langToggle.aria")}
      onClick={() => setLocale(locale === "th" ? "en" : "th")}
    >
      <span className="text-xs font-semibold">{locale === "th" ? "EN" : "ไทย"}</span>
    </Button>
  )
}
