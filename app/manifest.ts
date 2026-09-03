import type { MetadataRoute } from "next"

// Web App Manifest — ทำให้ติดตั้งเป็น PWA บนมือถือได้ (ตอบ identity "ใช้ตอนคุยจริง")
// Next 16 ฝัง <link rel="manifest"> ให้อัตโนมัติเมื่อมี app/manifest.ts
// ไอคอนใช้ SVG (สเกลได้ทุกขนาด) แยก any กับ maskable เพื่อโชว์สวยทั้งแบบปกติและถูก crop เป็นวงกลม/สี่เหลี่ยม
export default function manifest(): MetadataRoute.Manifest {
  return {
    // คำอธิบายเป็นอังกฤษเฉยๆ (ไม่ localize ตาม cookie) — OS ดึง manifest ใน context ที่ cookie ไม่รับประกัน
    // และถูก cache ไว้ตอนติดตั้ง แปลตามภาษาแล้วจะได้ผลลัพธ์ไม่สม่ำเสมอ
    name: "riphsa — vocabulary vault",
    short_name: "riphsa",
    description: "A sentence and vocabulary vault for real conversations, with pronunciation practice",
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
