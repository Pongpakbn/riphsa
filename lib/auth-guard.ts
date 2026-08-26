// ตรวจสิทธิ์ในทุก Server Action (defense in depth — ตามคำแนะนำของ Next:
// "Always verify authentication and authorization inside each Server Function rather than relying on Proxy alone")
// แยกจาก lib/auth.ts เพราะ auth.ts ถูก import โดย proxy.ts (ซึ่งใช้ next/headers ไม่ได้)

import { cookies } from 'next/headers'
import { verifyToken, COOKIE_NAME } from './auth'

// ไม่ตั้ง APP_PASSWORD → dev ไม่ล็อก (สอดคล้องกับ proxy.ts)
// แต่ production ต้อง fail-closed — ปล่อยผ่านเงียบๆ เท่ากับเปิดทั้งแอปให้คนไม่รู้จัก
export async function assertAuthed(): Promise<void> {
  const secret = process.env.APP_PASSWORD
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('APP_PASSWORD ยังไม่ถูกตั้ง — ตั้งใน environment ของ deployment ก่อนใช้งานจริง')
    }
    return
  }
  const token = (await cookies()).get(COOKIE_NAME)?.value
  if (!(await verifyToken(token, secret))) {
    throw new Error('ยังไม่ได้เข้าสู่ระบบ หรือเซสชันหมดอายุ')
  }
}
