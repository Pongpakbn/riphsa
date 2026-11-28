'use client'
// error boundary ระดับ route — ดัก error ที่โผล่จาก render / async transition ที่ไม่ถูก catch ไว้
// (ตาม docs ของ Next 16.2: ปุ่มลองใหม่ใช้ unstable_retry — re-fetch + re-render ลูกของ boundary ให้)
// error.digest = รหัสอ้างอิงตอน debug (ข้อความจริงถูก redact ฝั่ง server กัน leak)

import { ErrorIllustration } from "@pongpakbn/illustrations"
import { ErrorState } from "@pongpakbn/ui"
import { useI18n } from "@/components/shared/I18nProvider"

export default function ErrorPage({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string }
  unstable_retry: () => void
}) {
  const { t } = useI18n()
  return (
    <div className="min-h-screen bg-background-canvas text-text-primary flex items-center justify-center p-4">
      <ErrorState
        autoFocus
        title={t("error.title")}
        description={t("error.desc")}
        errorId={error.digest}
        illustration={<ErrorIllustration />}
        onRetry={() => unstable_retry()}
        retryLabel={t("common.retry")}
      />
    </div>
  )
}
