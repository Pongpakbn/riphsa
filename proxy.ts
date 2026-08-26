// Proxy (Next 16 เปลี่ยนชื่อจาก middleware) — ตรวจสิทธิ์ทุก request ก่อถึง page
// ถ้ายังไม่ login → redirect ไป /login
// ถ้ายังไม่ตั้ง APP_PASSWORD → ข้ามล็อก (ใช้ใน dev ได้โดยไม่ต้องตั้งรหัส)

import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { verifyToken, COOKIE_NAME } from './lib/auth'

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // หน้า login และ static ไม่ต้องเช็ค
  if (pathname === '/login' || pathname.startsWith('/_next/') || pathname === '/favicon.ico') {
    return NextResponse.next()
  }

  const secret = process.env.APP_PASSWORD
  if (!secret) {
    // dev ไม่ตั้งรหัส → ไม่ล็อก; production ไม่ตั้ง → fail-closed (503) กันเปิดทั้งแอปโดยไม่ตั้งใจ
    if (process.env.NODE_ENV === 'production') {
      return new NextResponse('APP_PASSWORD not set — deployment is locked', { status: 503 })
    }
    return NextResponse.next()
  }

  const token = request.cookies.get(COOKIE_NAME)?.value
  if (await verifyToken(token, secret)) {
    return NextResponse.next()
  }

  // ยังไม่ login → ไปหน้า login (ส่ง path เดิมกลับไปด้วย)
  const url = request.nextUrl.clone()
  url.pathname = '/login'
  url.searchParams.set('from', pathname)
  return NextResponse.redirect(url)
}

// ไม่รัน proxy บน static assets (ประหยัด)
export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
