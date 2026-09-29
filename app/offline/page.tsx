// หน้า fallback ตอนออฟไลน์และไม่มี "/" ใน cache — SW precache ไว้ตอน install
// (เดิมเป็น static prerender — ตอนนี้ root layout อ่าน cookie ภาษา UI จึงเป็น dynamic ตามรอบ request
//  SW ยัง precache ได้ปกติเพราะดึงตอน install พร้อม credentials)
// เป็นทางสุดท้าย: ปกติ offline จะได้ "/" ที่เก็บไว้ (มีคลัง embed) ไม่ใช่หน้านี้

import { getT } from "@/lib/i18n/server"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("offline.metaTitle") }
}

export default async function OfflinePage() {
  const { t } = await getT()
  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
      <div className="text-center max-w-sm rounded-2xl border border-dashed border-foreground/25 dark:border-white/15 bg-card/60 px-6 py-10 space-y-2">
        <p className="text-sm font-semibold">{t("offlinePage.title")}</p>
        <p className="text-xs text-muted-foreground leading-relaxed">
          {t("offlinePage.desc")}
        </p>
        {/* จงใจใช้ <a> ไม่ใช่ Link: ต้องการ full document reload (ไม่ client-nav)
            เพื่อให้ service worker ได้ลองดึง "/" จาก network ใหม่ — Link เวอร์ชันนี้ไม่มี reloadDocument แล้ว */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="inline-block pt-2 text-sm font-medium text-primary hover:underline">
          {t("common.retry")}
        </a>
      </div>
    </div>
  )
}
