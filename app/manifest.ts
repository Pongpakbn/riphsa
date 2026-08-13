import type { MetadataRoute } from "next"

// Web App Manifest — ทำให้ติดตั้งเป็น PWA บนมือถือได้ (ตอบ identity "ใช้ตอนคุยจริง")
// Next 16 ฝัง <link rel="manifest"> ให้อัตโนมัติเมื่อมี app/manifest.ts
// ไอคอนใช้ SVG (สเกลได้ทุกขนาด) แยก any กับ maskable เพื่อโชว์สวยทั้งแบบปกติและถูก crop เป็นวงกลม/สี่เหลี่ยม
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "riphsa — คลังคำศัพท์",
    short_name: "riphsa",
    description: "คลังคำและประโยคไว้หาคำตอบตอนคุยจริง + ฝึกออกเสียง",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fafaf9",
    theme_color: "#18181b",
    categories: ["education", "productivity"],
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/maskable-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  }
}
