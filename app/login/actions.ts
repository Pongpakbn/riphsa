// Server Actions สำหรับ login/logout — 'use server' ทั้งไฟล์
// login: เช็ครหัสกับ APP_PASSWORD (แบบ constant-time) → ถ้าถูกตั้ง cookie → redirect กลับหน้าเดิม (หรือ /)
// logout: ลบ cookie → redirect /login

'use server'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { makeToken, safeEqual, COOKIE_NAME } from '@/lib/auth'

// rate limit อย่างง่าย (in-memory): พลาดติดกัน 5 ครั้ง → โคลดาวน์ 30 วินาที
// ข้อจำกัด: state อยู่ใน process เดียว — บน serverless ที่ spawn หลาย instance ไม่ได้แชร์กัน (ป้องกันเบื้องต้นเท่านั้น)
const LOGIN_MAX_FAILS = 5
const LOGIN_COOLDOWN_MS = 30_000
let failStreak = 0
let lockedUntil = 0

// `from` ต้องเป็น path ภายในเท่านั้น — กัน open redirect (redirect() ของ Next ตาม absolute URL ภายนอกได้)
// เช่น from=https://evil.com หรือ //evil.com (protocol-relative) → ตัดกลับเป็น '/'
function safeFrom(raw: string): string {
  const f = raw || '/'
  return f.startsWith('/') && !f.startsWith('//') && !f.includes('\\') ? f : '/'
}

export async function login(formData: FormData) {
  const pw = String(formData.get('password') ?? '')
  const dest = safeFrom(String(formData.get('from') ?? '/'))
  const secret = process.env.APP_PASSWORD

  // ติดโคลดาวน์อยู่ → ไม่เช็ครหัสเลย ส่งกลับหน้า login พร้อมข้อความรอ
  if (Date.now() < lockedUntil) {
    redirect('/login?error=cooldown')
  }

  // safeEqual = constant-time (hash แล้วเทียบ) กัน timing attack บนรหัสผ่าน
  if (!secret || !(await safeEqual(pw, secret))) {
    failStreak++
    if (failStreak >= LOGIN_MAX_FAILS) {
      lockedUntil = Date.now() + LOGIN_COOLDOWN_MS
      failStreak = 0
    }
    redirect('/login?error=1')
  }

  failStreak = 0
  lockedUntil = 0
  const token = await makeToken(secret)
  const c = await cookies()
  c.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30, // 30 วัน
    path: '/',
  })
  redirect(dest)
}

export async function logout() {
  const c = await cookies()
  c.delete(COOKIE_NAME)
  redirect('/login')
}
