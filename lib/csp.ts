// Content-Security-Policy ของทั้งแอป — proxy.ts สร้าง nonce ใหม่ทุก request แล้วเรียก buildCsp
// (pure ล้วน ไม่มี next/* — เทสต์ได้; แนวทางตาม node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md)
//
// script: nonce + 'strict-dynamic' — Next ใส่ nonce ให้ script ของ framework/bundle เองจาก header นี้
//         ส่วน inline theme script ใน app/layout.tsx อ่าน x-nonce แล้วใส่เอง
// style:  'unsafe-inline' โดยตั้งใจ — แอป render style attribute ฝั่ง server (เช่นแถบ progress)
//         ซึ่ง nonce ใช้กับ attribute ไม่ได้; ความเสี่ยงของ style injection ต่ำกว่า script มาก
// worker: ระบุ 'self' ตรงๆ — ไม่งั้น fallback ไป script-src ที่มี 'strict-dynamic' (ซึ่งเมิน 'self')
//         แล้วการลงทะเบียน service worker (/sw.js) จะโดนบล็อก
// ไม่ใส่ upgrade-insecure-requests: มี HSTS อยู่แล้ว และมันทำให้ `next start` บน http://localhost พัง
export function buildCsp(nonce: string, isDev: boolean): string {
  return [
    "default-src 'self'",
    // dev: React ใช้ eval สร้าง stack ของ error ฝั่ง server (production ไม่ใช้)
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    // media: เสียง AI สมจริง (Gemini TTS) เล่นผ่าน blob: URL ที่สร้างจาก WAV ที่ server action คืนมา
    "media-src 'self' blob:",
    // + Workspace: เปลี่ยนรูปโปรไฟล์ = ส่ง token ไปให้ Workspace บันทึก (POST /api/profile/)
    "connect-src 'self' https://wds-workspace.vercel.app",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ')
}

// nonce ใหม่ทุก request — UUID สุ่ม (122 bit) → base64 ตามตัวอย่างใน docs (btoa แทน Buffer ให้รันได้ทุก runtime)
export function makeNonce(): string {
  return btoa(crypto.randomUUID())
}
