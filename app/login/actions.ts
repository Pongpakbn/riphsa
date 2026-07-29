// Server Actions สำหรับ login/logout — 'use server' ทั้งไฟล์
// login: เช็ครหัสกับ APP_PASSWORD → ถ้าถูกตั้ง cookie → redirect กลับหน้าเดิม (หรือ /)
// logout: ลบ cookie → redirect /login

'use server'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { makeToken, COOKIE_NAME } from '@/lib/auth'

export async function login(formData: FormData) {
  const pw = String(formData.get('password') ?? '')
  const from = String(formData.get('from') ?? '/') || '/'
  const secret = process.env.APP_PASSWORD

  if (!secret || pw !== secret) {
    redirect('/login?error=1')
  }

  const token = await makeToken(secret)
  const c = await cookies()
  c.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30, // 30 วัน
    path: '/',
  })
  redirect(from)
}

export async function logout() {
  const c = await cookies()
  c.delete(COOKIE_NAME)
  redirect('/login')
}
