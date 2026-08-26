// Password lock helpers — sign/verify cookie token ด้วย HMAC
// ใช้ Web Crypto (crypto.subtle) จึงทำงานได้ทั้งใน proxy (edge) และ server action (node)
//
// flow: ผู้ใช้กรอกรหัส → login action เช็คกับ APP_PASSWORD → ถ้าถูก set cookie ค่า = HMAC('riphsa-v1', APP_PASSWORD)
//       proxy ทุก request จะ verify cookie นี้ → ถ้าไม่ตรง redirect ไป /login
// ค่า cookie เป็น HMAC ของ fixed payload (ไม่ใช่รหัสผ่านตรงๆ) → กันอ่าน/ปลอมง่าย
//
// tradeoff ที่รู้และยอมรับ (single-user app): token ไม่มีวันหมดอายุและไม่มี per-session identity —
// login กี่ครั้งก็ได้ token เดิม ยกเลิกทุก session ทางเดียวคือเปลี่ยน APP_PASSWORD (HMAC key เปลี่ยน = token เก่าตายทั้งหมด)

export const COOKIE_NAME = 'riphsa-auth'
const PAYLOAD = 'riphsa-v1'

// ArrayBuffer → base64url (ไม่พึ่ง Buffer เพราะ edge อาจไม่มี)
function toB64url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function hmac(message: string, secret: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message))
  return toB64url(sig)
}

// สร้าง token ตอน login สำเร็จ
export async function makeToken(secret: string): Promise<string> {
  return hmac(PAYLOAD, secret)
}

// เทียบสตริงแบบ constant-time — hash ทั้งสองค่าด้วย SHA-256 ให้ยาวเท่ากันก่อน
// แล้วเทียบ byte ทีละตัว (กัน timing attack จากการเทียบด้วย === ตรงๆ)
// ใช้ได้ทั้ง edge (proxy) และ node เพราะใช้ crypto.subtle เท่านั้น
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder()
  const [da, db] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ])
  const xa = new Uint8Array(da)
  const xb = new Uint8Array(db)
  let diff = 0
  for (let i = 0; i < xa.length; i++) diff |= xa[i] ^ xb[i]
  return diff === 0
}

// ตรวจ token ใน cookie — คืน true ถ้าผู้ใช้ login แล้ว (รหัสถูก)
export async function verifyToken(token: string | undefined, secret: string): Promise<boolean> {
  if (!token) return false // ไม่มี token เลย = ไม่ใช่ความลับ ตัดได้เร็ว
  const expected = await hmac(PAYLOAD, secret)
  return safeEqual(token, expected)
}
