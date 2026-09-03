'use client'
// error boundary ระดับ root — ดัก error ที่โผล่จาก layout หลักเอง (app/error.tsx ดักแค่ระดับ route)
// ต้องมี <html>/<body> ของตัวเอง เพราะ layout ที่พังถูกแทนที่ทั้งอัน — ใช้ inline style ไม่พึ่ง global css
// error.digest = รหัสอ้างอิงตอน debug (ข้อความจริงถูก redact กัน leak)

import { createTranslator, parseLocale, UI_LANG_COOKIE, type Locale } from '@/lib/i18n'

// อยู่นอก I18nProvider (แทนที่ root layout ทั้งอัน) → อ่าน cookie ภาษาเองจากเบราว์เซอร์แล้วสร้าง translator เฉพาะที่
function readLocale(): Locale {
  const m = typeof document !== 'undefined'
    ? document.cookie.match(new RegExp(`(?:^|;\\s*)${UI_LANG_COOKIE}=([^;]*)`))
    : null
  return parseLocale(m?.[1])
}

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const locale = readLocale()
  const t = createTranslator(locale)
  console.error(error) // ผลลัพธ์เห็นแค่ digest บนจอ — รายละเอียดจริงให้ดูที่ server log
  return (
    <html lang={locale}>
      <body style={{ margin: 0, fontFamily: 'system-ui, -apple-system, sans-serif' }}>
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ textAlign: 'center', maxWidth: '24rem' }}>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{t('error.title')}</p>
            <p style={{ margin: '6px 0 0', fontSize: 12, opacity: 0.7 }}>
              {t('error.globalDesc')}
            </p>
            {error.digest && (
              <p style={{ margin: '4px 0 0', fontSize: 10, opacity: 0.5 }}>({error.digest})</p>
            )}
            <button
              type="button"
              onClick={() => reset()}
              style={{ marginTop: 16, background: 'none', border: 'none', padding: 0, fontSize: 14, color: '#3b82f6', cursor: 'pointer', textDecoration: 'underline' }}
            >
              {t('common.retry')}
            </button>
          </div>
        </div>
      </body>
    </html>
  )
}
