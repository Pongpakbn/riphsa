"use client"

// I18nProvider — บริบทภาษา UI (ไทย/English) สำหรับ component ฝั่ง client ทั้งแอป
// initial locale มาจาก cookie ที่ root layout อ่านตอน SSR → ข้อความตรงกันทั้งสองฝั่งตอน hydrate
// setLocale: สลับทันทีในหน้า (ไม่ reload) + เขียน cookie + แก้ <html lang> — รอบถัดไป server ก็ render ภาษานี้
// ข้อจำกัด (ระดับเดียวกับ cookie pref ทั่วไป): แท็บอื่นที่เปิดค้างไม่ sync สด จะเปลี่ยนตอน reload ครั้งถัดไป

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { createTranslator, parseLocale, UI_LANG_COOKIE, type Locale, type TFunction } from "@/lib/i18n"

type I18nContextValue = {
  locale: Locale
  setLocale: (next: Locale) => void
  t: TFunction
}

const I18nContext = createContext<I18nContextValue | null>(null)

// อ่าน cookie ภาษา UI จากเบราว์เซอร์ — ใช้ตอน reconcile หลัง mount เท่านั้น (SSR ใช้ prop จาก server)
function readLocaleCookie(): Locale {
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${UI_LANG_COOKIE}=([^;]*)`))
  return parseLocale(m?.[1])
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error("useI18n ต้องใช้ภายใน <I18nProvider>")
  return ctx
}

export default function I18nProvider({ locale: initialLocale, children }: {
  locale: Locale
  children: ReactNode
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale)
  const t = useMemo(() => createTranslator(locale), [locale])

  // service worker เสิร์ฟหน้าจาก cache ได้ (offline) → RSC payload ที่ฝังมาอาจเป็นภาษาตอน render ครั้งก่อน
  // ตรวจครั้งเดียวตอน mount: cookie ปัจจุบันต่างจากที่ SSR ส่งมา → ตาม cookie (เป็น update หลัง hydrate จึงไม่ mismatch)
  // (setState ใน effect เพราะอ่าน document.cookie ตอน render ไม่ได้ — SSR จะพัง)
  useEffect(() => {
    const fromCookie = readLocaleCookie()
    if (fromCookie !== initialLocale) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLocaleState(fromCookie)
      document.documentElement.lang = fromCookie
    }
  }, [initialLocale])

  const setLocale = (next: Locale) => {
    setLocaleState(next)
    document.documentElement.lang = next
    document.cookie = `${UI_LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
  }

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, t])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}
