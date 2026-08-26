import type { NextConfig } from "next";

// security headers พื้นฐานสำหรับแอปสาธารณะ (Vercel)
// (CSP ยังไม่ใส่ — ต้องจัดการ inline theme script ใน app/layout.tsx ด้วย nonce/hash ก่อน จะทำรอบหน้า)
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
