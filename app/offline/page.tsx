// หน้า fallback ตอนออฟไลน์และไม่มี "/" ใน cache — SW precache ไว้ตอน install
// (เดิมเป็น static prerender — ตอนนี้ root layout อ่าน cookie ภาษา UI จึงเป็น dynamic ตามรอบ request
//  SW ยัง precache ได้ปกติเพราะดึงตอน install พร้อม credentials)
// เป็นทางสุดท้าย: ปกติ offline จะได้ "/" ที่เก็บไว้ (มีคลัง embed) ไม่ใช่หน้านี้
// หน้าตาตาม mockup "ออฟไลน์": ไอคอนกลม + ชื่อ + คำอธิบาย + รายการ "ใช้ได้/ใช้ไม่ได้" + ปุ่มลองใหม่
// (เป็น server component ที่ SW cache ไว้ — ไม่รู้ว่า snapshot ในเครื่องมีอะไร จึงบอกแค่ความสามารถทั่วไป)

import { CheckIcon, WifiOffIcon, XIcon } from "@pongpakbn/icons"
import { Button } from "@/components/ui/button"
import { getT } from "@/lib/i18n/server"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("offline.metaTitle") }
}

export default async function OfflinePage() {
  const { t } = await getT()
  const can = [t("offlinePage.canBrowse"), t("offlinePage.canReview"), t("offlinePage.canArticle")]
  return (
    <div className="flex min-h-screen items-center justify-center bg-background-canvas p-4 text-text-primary">
      <div className="flex w-full max-w-sm flex-col items-center gap-4 text-center">
        <span className="grid h-20 w-20 place-items-center rounded-pill bg-label-warning-background text-label-warning-foreground">
          <WifiOffIcon size="lg" aria-hidden className="h-9 w-9" />
        </span>
        <h1 className="text-heading-lg font-bold">{t("offlinePage.title")}</h1>
        <p className="leading-relaxed text-text-secondary">{t("offlinePage.desc")}</p>

        <p className="-mb-2 w-full text-left text-caption text-text-secondary">{t("offlinePage.canIntro")}</p>
        <ul className="w-full rounded-container-lg border border-border-subtle bg-surface-card p-1.5 text-left">
          {can.map((label) => (
            <li key={label} className="flex items-center gap-3 border-b border-border-subtle px-3 py-3 text-body-sm last:border-b-0">
              <CheckIcon size="sm" aria-hidden className="shrink-0 text-label-success-foreground" />
              {label}
            </li>
          ))}
          <li className="flex items-center gap-3 px-3 py-3 text-body-sm text-text-secondary">
            <XIcon size="sm" aria-hidden className="shrink-0" />
            {t("offlinePage.needOnline")}
          </li>
        </ul>

        {/* จงใจใช้ <a> ไม่ใช่ Link: ต้องการ full document reload (ไม่ client-nav)
            เพื่อให้ service worker ได้ลองดึง "/" จาก network ใหม่ — Link เวอร์ชันนี้ไม่มี reloadDocument แล้ว */}
        <Button asChild className="h-12 w-full">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/">{t("common.retry")}</a>
        </Button>
      </div>
    </div>
  )
}
