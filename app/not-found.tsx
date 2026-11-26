// หน้า 404 — Next แสดงเมื่อไม่มี route ตรง หรือเมื่อเรียก notFound()
// ภาพประกอบใช้ได้เพราะเป็น state ระดับหน้า (ไม่ใช่ state เล็กในการ์ด)

import Link from "next/link"
import { NotFoundIllustration } from "@pongpakbn/illustrations"
import { ErrorState } from "@pongpakbn/ui"
import { Button } from "@/components/ui/button"
import { getT } from "@/lib/i18n/server"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("notFound.metaTitle") }
}

export default async function NotFound() {
  const { t } = await getT()
  return (
    <div className="flex min-h-screen items-center justify-center bg-background-canvas p-4 text-text-primary">
      <ErrorState
        kind="not-found"
        title={t("notFound.title")}
        description={t("notFound.desc")}
        illustration={<NotFoundIllustration />}
        secondaryAction={
          <Button asChild variant="secondary">
            <Link href="/">{t("notFound.home")}</Link>
          </Button>
        }
      />
    </div>
  )
}
