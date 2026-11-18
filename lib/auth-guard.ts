// ตรวจสิทธิ์ในทุก Server Action (defense in depth — ตามคำแนะนำของ Next:
// "Always verify authentication and authorization inside each Server Function rather than relying on Proxy alone")
// แยกจาก lib/auth.ts เพราะ auth.ts ถูก import โดย proxy.ts (ซึ่งใช้ next/headers ไม่ได้)

import 'server-only'
import { cookies } from 'next/headers'
import { verifyToken, COOKIE_NAME } from './auth'

// ไม่ตั้ง APP_PASSWORD → ไม่ล็อก (แอปส่วนตัว)
// จะล็อกเมื่อไหร่: ตั้ง APP_PASSWORD ใน env ของ deployment ได้ทันที ไม่ต้องแก้โค้ด
export async function assertAuthed(): Promise<void> {
  const secret = process.env.APP_PASSWORD
  if (!secret) return
  const token = (await cookies()).get(COOKIE_NAME)?.value
  if (!(await verifyToken(token, secret))) {
    throw new Error('ยังไม่ได้เข้าสู่ระบบ หรือเซสชันหมดอายุ')
  }
}
