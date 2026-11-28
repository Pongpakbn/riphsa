import { test, expect, type Page } from '@playwright/test'
import { E2E_PASSWORD } from '../playwright.config'

async function submitPassword(page: Page, password: string) {
  await page.locator('input[name="password"]').fill(password)
  await page.locator('button[type="submit"]').click()
}

async function login(page: Page, from = '/') {
  await page.goto(`/login?from=${encodeURIComponent(from)}`)
  await submitPassword(page, E2E_PASSWORD)
  await page.waitForURL((url) => url.pathname === from)
}

// เก็บ console error ที่เป็น CSP violation — ถ้า nonce/นโยบายผิด script ของ Next จะโดนบล็อกและโผล่ตรงนี้
function trackCspViolations(page: Page): string[] {
  const violations: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error' && /Content Security Policy/i.test(msg.text())) violations.push(msg.text())
  })
  return violations
}

test.describe('auth', () => {
  test('ยังไม่ล็อกอิน → redirect ไป /login พร้อม from (รวม query) แล้วล็อกอินกลับมาหน้าเดิมครบ', async ({ page }) => {
    await page.goto('/review?lang=ja')
    await expect(page).toHaveURL(/\/login\?from=%2Freview%3Flang%3Dja$/)
    await submitPassword(page, E2E_PASSWORD)
    await expect(page).toHaveURL(/\/review\?lang=ja$/)
  })

  test('หน้า login (ยังไม่ล็อกอิน) โหลดโลโก้ได้ — ไฟล์ใน public/ ไม่โดน redirect ไป /login', async ({ page }) => {
    await page.goto('/login')
    const logo = page.locator('img[src="/logo.png"]')
    await expect(logo).toBeVisible()
    await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true)
    for (const path of ['/logo.png', '/logo-dark.png', '/icon.png', '/flags/us.svg', '/manifest.webmanifest']) {
      const res = await page.request.get(path, { maxRedirects: 0 })
      expect(res.status(), path).toBe(200)
    }
  })

  test('รหัสผิด → อยู่หน้า login พร้อมข้อความ error', async ({ page }) => {
    await page.goto('/login')
    await submitPassword(page, 'wrong-password')
    await expect(page).toHaveURL(/error=1/)
    await expect(page.getByText('Incorrect password')).toBeVisible()
  })

  test('รหัสถูก → กลับไปหน้าที่ขอไว้', async ({ page }) => {
    await login(page, '/offline')
    await expect(page).toHaveURL(/\/offline$/)
  })
})

test.describe('หลังล็อกอิน (ไม่มี DB)', () => {
  test('หน้าคลัง: CSP มี nonce + strict-dynamic, ไม่มี violation, และ inline theme script ทำงาน', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    const violations = trackCspViolations(page)
    await login(page, '/')
    const res = await page.goto('/')
    const csp = res?.headers()['content-security-policy'] ?? ''
    expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/)
    expect(csp).not.toContain('unsafe-eval')
    // theme script (inline + nonce) ใส่ class dark ตาม prefers-color-scheme — ถ้าโดน CSP บล็อกจะไม่มี class นี้
    await expect(page.locator('html')).toHaveClass(/\bdark\b/)
    // ไม่มี DB → หน้าคลังโชว์ error เต็มจอพร้อมปุ่มลองใหม่ (หลักฐานว่า JS ฝั่ง client รันได้จริงอยู่ที่เทสต์หน้าบทความ)
    await expect(page.getByText('Couldn’t load your vault')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
    expect(violations).toEqual([])
  })

  test('หน้าทบทวน: DB ล่ม → การ์ด error พร้อมปุ่มลองใหม่ (ไม่ใช่หน้า setup ว่าง)', async ({ page }) => {
    const violations = trackCspViolations(page)
    await login(page, '/review')
    await page.goto('/review?lang=ja')
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
    expect(violations).toEqual([])
  })

  test('หน้าบทความ: server action ตอบ error → โชว์ปุ่มลองใหม่ (เรียก action ผ่าน CSP ได้)', async ({ page }) => {
    const violations = trackCspViolations(page)
    await login(page, '/article')
    await page.goto('/article?lang=en')
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible({ timeout: 15_000 })
    expect(violations).toEqual([])
  })
})
