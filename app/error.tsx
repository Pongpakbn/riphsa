'use client'
// error boundary ระดับ route — ดัก error ที่โผล่จาก render / async transition ที่ไม่ถูก catch ไว้
// (ตาม docs ของ Next 16.2: ปุ่มลองใหม่ใช้ unstable_retry — re-fetch + re-render ลูกของ boundary ให้)
// error.digest = รหัสอ้างอิงตอน debug (ข้อความจริงถูก redact ฝั่ง server กัน leak)

export default function ErrorPage({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string }
  unstable_retry: () => void
}) {
  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
      <div className="text-center max-w-sm rounded-2xl border border-dashed border-destructive/40 px-6 py-10">
        <p className="text-sm font-semibold">เกิดข้อผิดพลาด</p>
        <p className="mt-1.5 text-xs text-muted-foreground">
          มีบางอย่างผิดพลาดในหน้านี้ ลองอีกครั้งได้เลย
          {error.digest && <span className="block mt-1 text-[10px] text-muted-foreground/60">({error.digest})</span>}
        </p>
        <button type="button" onClick={() => unstable_retry()} className="mt-4 text-sm font-medium text-primary hover:underline">
          ลองใหม่
        </button>
      </div>
    </div>
  )
}
