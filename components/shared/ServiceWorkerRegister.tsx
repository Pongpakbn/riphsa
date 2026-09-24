"use client"

// ลงทะเบียน service worker (public/sw.js) — ตาม pattern ใน docs (progressive-web-apps.md):
// register('/sw.js', { scope: '/', updateViaCache: 'none' })
// รอ window load ก่อน — ไม่แย่ง bandwidth/CPU กับ startup ของแอป
//
// ไม่มี update toast / auto-reload ตอนมี SW เวอร์ชันใหม่:
// reload กลางบทสนทนาคือ worst case ของแอปนี้ — SW ตัวใหม่จะ activate เองตอน navigation ถัดไป

import { useEffect } from "react"

export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return
    const register = () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
        /* ลงทะเบียนไม่ได้ (เบราว์เซอร์เก่า/บาง context) — แอปใช้ online ได้ปกติ ไม่ต้องร้อง */
      })
    }
    if (document.readyState === "complete") register()
    else window.addEventListener("load", register, { once: true })
  }, [])
  return null
}
