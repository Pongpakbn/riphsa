import type { NextConfig } from "next";

// security headers พื้นฐานสำหรับแอปสาธารณะ (Vercel)
// (CSP อยู่ที่ proxy.ts + lib/csp.ts — ต้องใช้ nonce ใหม่ทุก request จึงตั้งเป็นค่าคงที่ที่นี่ไม่ได้)
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        // หัวของ service worker ตาม docs (progressive-web-apps.md):
        // no-store บังคับให้ browser revalidate ไฟล์ทุก navigation — เปลี่ยน logic ใน sw.js
        // (พร้อม bump VERSION) แล้วทุก client ได้ตัวใหม่ทันที ไม่ติดกับ SW เก่าในแคช
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;
