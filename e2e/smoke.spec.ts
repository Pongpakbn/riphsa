import { test, expect } from '@playwright/test'
import { E2E_APP_URL } from '../playwright.config'

// Sign-in is the Workspace's (OAuth at the hub), so these tests cover what needs no session: the proxy sends signed-out
// requests to /auth/login with the page they asked for, public files stay reachable, and the CSP is on every response.
// Pages behind sign-in need a Workspace session, which a local test server cannot issue: check those on a Vercel preview.

test.describe('auth', () => {
  test('signed out -> redirect to /auth/login with returnTo (path and query kept)', async ({ request }) => {
    const res = await request.get('/review?lang=ja', { maxRedirects: 0 })
    expect(res.status()).toBe(307)
    const location = new URL(res.headers()['location'])
    expect(location.origin).toBe(E2E_APP_URL)
    expect(location.pathname).toBe('/auth/login')
    expect(location.searchParams.get('returnTo')).toBe('/review?lang=ja')
  })

  test('the redirect still carries a CSP with a nonce', async ({ request }) => {
    const res = await request.get('/', { maxRedirects: 0 })
    expect(res.headers()['content-security-policy']).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/)
  })

  test('the old /login URL is not protected (it redirects to /auth/login)', async ({ request }) => {
    const res = await request.get('/login', { maxRedirects: 0 })
    expect([307, 308]).toContain(res.status())
    expect(res.headers()['location']).toMatch(/\/auth\/login$/)
  })

  test('public files in public/ are not redirected', async ({ request }) => {
    for (const path of ['/logo.png', '/icon.png', '/flags/us.svg', '/manifest.webmanifest', '/wds-workspace.json']) {
      const res = await request.get(path, { maxRedirects: 0 })
      expect(res.status(), path).toBe(200)
    }
  })

  test('/auth/error shows a page with a way back to sign-in', async ({ page }) => {
    await page.goto('/auth/error?reason=session')
    await expect(page.getByRole('link', { name: 'Sign in again' })).toBeVisible()
  })
})
