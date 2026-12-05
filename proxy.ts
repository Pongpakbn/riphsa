// Proxy (Next 16 renamed middleware) — checks the Workspace session on every request and adds the CSP
// Not signed in -> redirect to /auth/login (which sends the person to the Workspace sign-in page).
// WDS_AUTH_* not set: development stays open, production answers 503 (fail closed).
// CSP: a fresh nonce per request (lib/csp.ts) — sent in the request header (Next puts it on its own framework scripts and
// the layout reads x-nonce for the inline theme script) and in the response header (the browser enforces it).
// Prefetch is not skipped on purpose: this proxy checks access too, so skipping it would let prefetches bypass the check.

import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { applyAuthCookies, authProxy, proxyPolicy } from '@pongpakbn/auth/next'
import type { ProjectAuthConfig } from '@pongpakbn/auth/config'
import { buildCsp, makeNonce } from './lib/csp'
import { getAuthConfig } from './lib/workspace-auth'

export async function proxy(request: NextRequest) {
  const nonce = makeNonce()
  const csp = buildCsp(nonce, process.env.NODE_ENV === 'development')
  const withCsp = (res: NextResponse) => {
    res.headers.set('Content-Security-Policy', csp)
    return res
  }
  const pass = () => {
    const requestHeaders = new Headers(request.headers)
    requestHeaders.set('x-nonce', nonce)
    requestHeaders.set('Content-Security-Policy', csp)
    return withCsp(NextResponse.next({ request: { headers: requestHeaders } }))
  }
  const unavailable = (status: 503) => withCsp(new NextResponse('Sign-in is unavailable. Try again in a moment.', { status, headers: { 'Cache-Control': 'no-store' } }))

  let config: ProjectAuthConfig | null = null
  try {
    config = getAuthConfig()
  } catch {
    return unavailable(503) // set but invalid: never fall back to open
  }

  const mode = proxyPolicy(config, process.env.NODE_ENV)
  if (mode === 'open') return pass()
  if (mode === 'misconfigured' || !config) return unavailable(503)

  const result = await authProxy(request, config)
  switch (result.type) {
    case 'next':
      return applyAuthCookies(pass(), result.cookies) as NextResponse
    case 'redirect':
      return applyAuthCookies(withCsp(NextResponse.redirect(result.location!)), result.cookies) as NextResponse
    case 'deny':
      return applyAuthCookies(withCsp(new NextResponse('This account does not have access to RiPhSa.', { status: 403, headers: { 'Cache-Control': 'no-store' } })), result.cookies) as NextResponse
    default:
      return unavailable(503)
  }
}

// ไม่รัน proxy บน static assets — ทั้งของ Next และไฟล์ใน public/ (โลโก้/ไอคอน/ธง/manifest/sw.js)
// wds-workspace.json = manifest ที่ workspace registry ของ design system อ่าน (ชื่อ เวอร์ชัน ไม่มีข้อมูลผู้ใช้) ต้องเปิดได้โดยไม่ล็อกอิน
// ไฟล์ใน public/ ต้องข้ามด้วย: ไม่งั้นตอนยังไม่ล็อกอิน /logo.png โดน redirect ไป /login
// → หน้า login ได้ HTML แทนรูป = โลโก้แตก (ไฟล์พวกนี้เป็นของสาธารณะอยู่แล้ว ไม่มีข้อมูลผู้ใช้)
export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|logo.png|icon.png|maskable-icon.png|apple-icon.png|manifest.webmanifest|wds-workspace.json|sw.js|flags/|cat-avatars/).*)',
  ],
}
