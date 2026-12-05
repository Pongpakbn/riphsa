import { describe, it, expect } from 'vitest'
import { buildCsp, makeNonce } from '@/lib/csp'

describe('buildCsp', () => {
  it('script-src ใช้ nonce + strict-dynamic และไม่มี unsafe-inline / unsafe-eval ใน production', () => {
    const csp = buildCsp('abc123', false)
    const script = csp.split('; ').find((d) => d.startsWith('script-src'))
    expect(script).toBe("script-src 'self' 'nonce-abc123' 'strict-dynamic'")
  })

  it('dev เพิ่ม unsafe-eval เฉพาะ script-src', () => {
    expect(buildCsp('n', true)).toContain("'strict-dynamic' 'unsafe-eval'")
  })

  it('ปิดช่องหลัก: object/frame-ancestors none, base-uri/form-action self, worker-src self (service worker)', () => {
    const csp = buildCsp('n', false)
    for (const d of ["object-src 'none'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "worker-src 'self'"]) {
      expect(csp).toContain(d)
    }
  })
})

describe('media-src', () => {
  it('อนุญาต blob: ให้เล่นเสียง AI (Gemini TTS) ได้ แต่ไม่เปิด data:/ภายนอก', () => {
    const media = buildCsp('n', false).split('; ').find((d) => d.startsWith('media-src'))
    expect(media).toBe("media-src 'self' blob:")
  })
})

describe('connect-src', () => {
  it('allows only this app and the Workspace (changing the profile picture posts there)', () => {
    const connect = buildCsp('n', false).split('; ').find((d) => d.startsWith('connect-src'))
    expect(connect).toBe("connect-src 'self' https://wds-workspace.vercel.app")
  })
})

describe('makeNonce', () => {
  it('ไม่ซ้ำกันและเป็น base64', () => {
    const a = makeNonce()
    const b = makeNonce()
    expect(a).not.toBe(b)
    expect(a).toMatch(/^[A-Za-z0-9+/]+=*$/)
  })
})
