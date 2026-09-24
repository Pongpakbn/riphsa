"use client"

// สลับธีมสว่าง/มืด — เก็บ preference ใน localStorage('riphsa:theme')
// อ่านสถานะจาก class .dark บน <html> ผ่าน useSyncExternalStore
// (ไม่กะพริบ: class ถูกตั้งก่อน paint โดย inline script ใน layout.tsx;
//  ใช้ getServerSnapshot='light' ตอน hydrate เพื่อไม่ให้ mismatch กับ HTML ฝั่งเซิร์ฟเวอร์)

import { useSyncExternalStore } from "react"
import { Moon, Sun } from "lucide-react"
import { Button } from "@/components/ui/button"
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

export default function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getTheme, getServerTheme)
  const { t } = useI18n()

  const toggle = () => {
    const next: Theme = theme === "dark" ? "light" : "dark"
    document.documentElement.classList.toggle("dark", next === "dark")
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      /* ignore — localStorage อาจถูกบล็อก */
    }
    // แจ้ง useSyncExternalStore ให้ re-render (storage event ไม่เกิดในแท็บเดียวกัน)
    window.dispatchEvent(new Event(EVENT))
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      className="h-9 w-9 rounded-full text-zinc-300 hover:bg-white/10 hover:text-white"
      aria-label={t("themeToggle.aria")}
      onClick={toggle}
    >
      {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  )
}
