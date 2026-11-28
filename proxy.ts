// Proxy (Next 16 เปลี่ยนชื่อจาก middleware) — ตรวจสิทธิ์ทุก request ก่อถึง page + ใส่ CSP
// ถ้ายังไม่ login → redirect ไป /login
// ถ้ายังไม่ตั้ง APP_PASSWORD → ข้ามล็อก (ใช้ใน dev ได้โดยไม่ต้องตั้งรหัส)
// CSP: nonce ใหม่ทุก request (lib/csp.ts) — ส่งทั้งใน request header (Next อ่านไปใส่ nonce ให้ script
// ของ framework เอง + layout อ่าน x-nonce ไปใส่ inline theme script) และ response header (browser บังคับใช้)
// ไม่ข้าม prefetch ตามตัวอย่างใน docs โดยตั้งใจ — proxy นี้ตรวจสิทธิ์ด้วย ข้ามแล้ว prefetch จะหลุดการตรวจ

import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { verifyToken, COOKIE_NAME } from './lib/auth'
import { buildCsp, makeNonce } from './lib/csp'

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  const nonce = makeNonce()
  const csp = buildCsp(nonce, process.env.NODE_ENV === 'development')
  const pass = () => {
    const requestHeaders = new Headers(request.headers)
    requestHeaders.set('x-nonce', nonce)
    requestHeaders.set('Content-Security-Policy', csp)
    const res = NextResponse.next({ request: { headers: requestHeaders } })
    res.headers.set('Content-Security-Policy', csp)
    return res
  }

  // หน้า login และ static ไม่ต้องเช็คสิทธิ์ (แต่ยังได้ CSP)
  if (pathname === '/login' || pathname.startsWith('/_next/') || pathname === '/favicon.ico') {
    return pass()
  }

  const secret = process.env.APP_PASSWORD
  if (!secret) return pass() // ไม่ตั้งรหัส → ไม่ล็อก (จะล็อกเมื่อไหร่ตั้ง APP_PASSWORD ใน env ได้ทันที ไม่ต้องแก้โค้ด)

  const token = request.cookies.get(COOKIE_NAME)?.value
  if (await verifyToken(token, secret)) {
    return pass()
  }

  // ยังไม่ login → ไปหน้า login (ส่ง path + query เดิมกลับไปด้วย เช่น /review?lang=ja — ไม่งั้นกลับมาแล้วภาษาหาย)
  // ล้าง query เดิมออกจาก URL ของหน้า login เหลือแค่ from (login action กรอง from ด้วย safeFrom อีกชั้น)
  const url = request.nextUrl.clone()
  url.pathname = '/login'
  url.search = ''
  url.searchParams.set('from', pathname + request.nextUrl.search)
  return NextResponse.redirect(url)
}

// ไม่รัน proxy บน static assets — ทั้งของ Next และไฟล์ใน public/ (โลโก้/ไอคอน/ธง/manifest/sw.js)
// wds-workspace.json = manifest ที่ workspace registry ของ design system อ่าน (ชื่อ เวอร์ชัน ไม่มีข้อมูลผู้ใช้) ต้องเปิดได้โดยไม่ล็อกอิน
// ไฟล์ใน public/ ต้องข้ามด้วย: ไม่งั้นตอนยังไม่ล็อกอิน /logo.png โดน redirect ไป /login
// → หน้า login ได้ HTML แทนรูป = โลโก้แตก (ไฟล์พวกนี้เป็นของสาธารณะอยู่แล้ว ไม่มีข้อมูลผู้ใช้)
export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|logo.png|logo-dark.png|icon.png|maskable-icon.png|apple-icon.png|manifest.webmanifest|wds-workspace.json|sw.js|flags/).*)',
  ],
}
