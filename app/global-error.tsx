'use client'
// error boundary ระดับ root — ดัก error ที่โผล่จาก layout หลักเอง (app/error.tsx ดักแค่ระดับ route)
// ต้องมี <html>/<body> ของตัวเอง เพราะ layout ที่พังถูกแทนที่ทั้งอัน — ใช้ inline style ไม่พึ่ง global css
// error.digest = รหัสอ้างอิงตอน debug (ข้อความจริงถูก redact กัน leak)

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  console.error(error) // ผลลัพธ์เห็นแค่ digest บนจอ — รายละเอียดจริงให้ดูที่ server log
  return (
    <html lang="th">
      <body style={{ margin: 0, fontFamily: 'system-ui, -apple-system, sans-serif' }}>
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ textAlign: 'center', maxWidth: '24rem' }}>
            <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>เกิดข้อผิดพลาด</p>
            <p style={{ margin: '6px 0 0', fontSize: 12, opacity: 0.7 }}>
              แอปมีปัญหาชั่วคราว — ลองโหลดใหม่อีกครั้ง
            </p>
            {error.digest && (
              <p style={{ margin: '4px 0 0', fontSize: 10, opacity: 0.5 }}>({error.digest})</p>
            )}
            <button
              type="button"
              onClick={() => reset()}
              style={{ marginTop: 16, background: 'none', border: 'none', padding: 0, fontSize: 14, color: '#3b82f6', cursor: 'pointer', textDecoration: 'underline' }}
            >
              ลองใหม่
            </button>
          </div>
        </div>
      </body>
    </html>
  )
}
