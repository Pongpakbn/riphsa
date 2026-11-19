// E2E smoke (Playwright) — รันกับ production build จริง (`next build && next start`) เพื่อให้ CSP เป็นแบบ production
// ตั้งใจรันได้โดยไม่มี DB/Gemini: ทดสอบสิ่งที่ไม่ต้องพึ่งข้อมูล — ล็อกอิน/redirect, CSP + inline script ที่มี nonce,
// และหน้าตาตอน DB ล่ม (ปุ่ม "Try again") — flow ที่ต้องมีคลังจริง (ค้นหา/ทบทวน/ให้คะแนน) ยังต้องมี DB ทดสอบแยก
// รัน: npm run test:e2e   (ครั้งแรก: npx playwright install chromium)

import { defineConfig, devices } from '@playwright/test'

const PORT = 3100
// รหัสผ่านสำหรับ E2E เท่านั้น — server ทดสอบรันในเครื่องด้วยค่านี้ ไม่เกี่ยวกับ APP_PASSWORD ของ production
export const E2E_PASSWORD = 'e2e-only-riphsa-7f3a'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false, // login limiter เป็น in-memory ต่อ server — รันเรียงกันให้ผลคงที่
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
    url: `http://localhost:${PORT}/login`,
    timeout: 240_000,
    reuseExistingServer: false,
    env: {
      APP_PASSWORD: E2E_PASSWORD,
      // ไม่ส่ง DATABASE_URL / GEMINI_API_KEY โดยตั้งใจ — ทดสอบเส้นทาง "DB ล่ม" + กันยิงของจริง
      DATABASE_URL: '',
      GEMINI_API_KEY: '',
    },
  },
})
