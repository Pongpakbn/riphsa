// หน้า fallback ตอนออฟไลน์และไม่มี "/" ใน cache — SW precache ไว้ตอน install
// (เดิมเป็น static prerender — ตอนนี้ root layout อ่าน cookie ภาษา UI จึงเป็น dynamic ตามรอบ request
//  SW ยัง precache ได้ปกติเพราะดึงตอน install พร้อม credentials)
// เป็นทางสุดท้าย: ปกติ offline จะได้ "/" ที่เก็บไว้ (มีคลัง embed) ไม่ใช่หน้านี้

import { ErrorState } from "@pongpakbn/ui"
import { Button } from "@/components/ui/button"
import { getT } from "@/lib/i18n/server"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("offline.metaTitle") }
}

export default async function OfflinePage() {
  const { t } = await getT()
  return (
    <div className="min-h-screen bg-background-canvas text-text-primary flex items-center justify-center p-4">
      <ErrorState
        kind="offline"
        title={t("offlinePage.title")}
        description={t("offlinePage.desc")}
        secondaryAction={
          // จงใจใช้ <a> ไม่ใช่ Link: ต้องการ full document reload (ไม่ client-nav)
          // เพื่อให้ service worker ได้ลองดึง "/" จาก network ใหม่ — Link เวอร์ชันนี้ไม่มี reloadDocument แล้ว
          <Button asChild>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/">{t("common.retry")}</a>
          </Button>
        }
      />
    </div>
  )
}
