"use client"

// สลับธีมสว่าง/มืด — เก็บ preference ใน localStorage('riphsa:theme')
// อ่านสถานะจาก class .dark บน <html> ผ่าน useSyncExternalStore
// (ไม่กะพริบ: class ถูกตั้งก่อน paint โดย inline script ใน layout.tsx;
//  ใช้ getServerSnapshot='light' ตอน hydrate เพื่อไม่ให้ mismatch กับ HTML ฝั่งเซิร์ฟเวอร์)

import { useSyncExternalStore } from "react"
import { MoonIcon, SunIcon } from "@pongpakbn/icons"
import { IconButton } from "@pongpakbn/ui"
import { useI18n } from "@/components/shared/I18nProvider"

const STORAGE_KEY = "riphsa:theme"
const EVENT = "riphsa:theme-change"

type Theme = "light" | "dark"

function getTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light"
}
function getServerTheme(): Theme {
  return "light"
}
function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange)
  window.addEventListener("storage", onChange)
  return () => {
    window.removeEventListener(EVENT, onChange)
    window.removeEventListener("storage", onChange)
  }
}

// ธีมปัจจุบัน + ตัวตั้งค่า — ใช้ร่วมกับแผงตั้งค่า (SettingsSheet)
export function useTheme(): [Theme, (next: Theme) => void] {
  const theme = useSyncExternalStore(subscribe, getTheme, getServerTheme)
  const setTheme = (next: Theme) => {
    document.documentElement.classList.toggle("dark", next === "dark")
    document.documentElement.setAttribute("data-theme", next === "dark" ? "dark" : "light")
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      /* ignore — localStorage อาจถูกบล็อก */
    }
    // แจ้ง useSyncExternalStore ให้ re-render (storage event ไม่เกิดในแท็บเดียวกัน)
    window.dispatchEvent(new Event(EVENT))
  }
  return [theme, setTheme]
}

export default function ThemeToggle() {
  const [theme, setTheme] = useTheme()
  const { t } = useI18n()
  const toggle = () => setTheme(theme === "dark" ? "light" : "dark")

  return (
    <IconButton
      label={t("themeToggle.aria")}
      size="md"
      variant="ghost"
      icon={theme === "dark" ? <SunIcon size="sm" /> : <MoonIcon size="sm" />}
      onClick={toggle}
    />
  )
}
