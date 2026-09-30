'use client'
// error boundary ระดับ route — ดัก error ที่โผล่จาก render / async transition ที่ไม่ถูก catch ไว้
// (ตาม docs ของ Next 16.2: ปุ่มลองใหม่ใช้ unstable_retry — re-fetch + re-render ลูกของ boundary ให้)
// error.digest = รหัสอ้างอิงตอน debug (ข้อความจริงถูก redact ฝั่ง server กัน leak)

import { useI18n } from "@/components/shared/I18nProvider"
import { Button } from "@/components/ui/button"

export default function ErrorPage({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string }
  unstable_retry: () => void
}) {
  const { t } = useI18n()
  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
      <div className="text-center max-w-sm rounded-2xl border border-dashed border-destructive/40 px-6 py-10">
        <p className="text-sm font-semibold">{t("error.title")}</p>
        <p className="mt-1.5 text-xs text-muted-foreground">
          {t("error.desc")}
          {error.digest && <span className="block mt-1 text-[11px] text-muted-foreground">({error.digest})</span>}
        </p>
        <Button type="button" variant="link" className="mt-4 h-auto p-0" onClick={() => unstable_retry()}>
          {t("common.retry")}
        </Button>
      </div>
    </div>
  )
}
