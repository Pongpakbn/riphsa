// E2E smoke (Playwright) — รันกับ production build จริง (`next build && next start`) เพื่อให้ CSP เป็นแบบ production
// ตั้งใจรันได้โดยไม่มี DB/Gemini: ทดสอบสิ่งที่ไม่ต้องพึ่งข้อมูล — ล็อกอิน/redirect, CSP + inline script ที่มี nonce,
// และหน้าตาตอน DB ล่ม (ปุ่ม "Try again") — flow ที่ต้องมีคลังจริง (ค้นหา/ทบทวน/ให้คะแนน) ยังต้องมี DB ทดสอบแยก
// รัน: npm run test:e2e   (ครั้งแรก: npx playwright install chromium)

import { defineConfig, devices } from '@playwright/test'

const PORT = 3100
// Origin of the project in the test: a production build only accepts https, so this is a fixed fake origin. Nothing calls it —
// the tests only read the redirect target the proxy builds from it.
export const E2E_APP_URL = 'https://riphsa.e2e.test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'en-US',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npm run build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/auth/error`,
    timeout: 240_000,
    reuseExistingServer: false,
    env: {
      WDS_AUTH_APP_URL: E2E_APP_URL,
      WDS_AUTH_HUB_URL: 'https://hub.e2e.test',
      WDS_AUTH_ISSUER_URL: 'https://issuer.e2e.test',
      WDS_AUTH_CLIENT_ID: 'e2e-client',
      WDS_AUTH_CLIENT_SECRET: 'e2e-only-not-a-secret',
      // DATABASE_URL / GEMINI_API_KEY are left empty on purpose: nothing real gets called
      DATABASE_URL: '',
      GEMINI_API_KEY: '',
    },
  },
})
