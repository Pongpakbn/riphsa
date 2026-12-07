import type { MetadataRoute } from "next"

// Web App Manifest — ทำให้ติดตั้งเป็น PWA บนมือถือได้ (ตอบ identity "ใช้ตอนคุยจริง")
// Next 16 ฝัง <link rel="manifest"> ให้อัตโนมัติเมื่อมี app/manifest.ts
// ไอคอน PNG = โลโก้แมวบนพื้นขาวทึบ (มาตรฐานเดียวกับ workspace/clovork/vaultessed) — แยก any (เต็มเฟรม)
// กับ maskable (ย่อ ~80% เข้า safe zone กัน launcher crop เป็นวงกลมแล้วโดนการ์ด)
export default function manifest(): MetadataRoute.Manifest {
  return {
    // คำอธิบายเป็นอังกฤษเฉยๆ (ไม่ localize ตาม cookie) — OS ดึง manifest ใน context ที่ cookie ไม่รับประกัน
    // และถูก cache ไว้ตอนติดตั้ง แปลตามภาษาแล้วจะได้ผลลัพธ์ไม่สม่ำเสมอ
    name: "riphsa — speaking practice",
    short_name: "riphsa",
    description: "Daily speaking practice: review out loud, chat with AI, and keep the sentences you need",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fafaf9",
    theme_color: "#18181b",
    categories: ["education", "productivity"],
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/maskable-icon.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }
}
