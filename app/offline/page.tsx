// หน้า fallback ตอนออฟไลน์และไม่มี "/" ใน cache — SW precache ไว้ตอน install
// static server component (ไม่ใช้ dynamic API) → prerender ตอน build + cache ได้
// เป็นทางสุดท้าย: ปกติ offline จะได้ "/" ที่เก็บไว้ (มีคลัง embed) ไม่ใช่หน้านี้

export const metadata = { title: "ออฟไลน์ — riphsa" }

export default function OfflinePage() {
  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
      <div className="text-center max-w-sm rounded-2xl border border-dashed border-foreground/20 px-6 py-10 space-y-2">
        <p className="text-sm font-semibold">ไม่มีอินเทอร์เน็ต</p>
        <p className="text-xs text-muted-foreground leading-relaxed">
          ยังไม่ได้เตรียมคลังไว้ใช้ตอนออฟไลน์ — ลองเปิดใหม่อีกครั้งเมื่อเชื่อมต่อกลับมา
        </p>
        {/* จงใจใช้ <a> ไม่ใช่ Link: ต้องการ full document reload (ไม่ client-nav)
            เพื่อให้ service worker ได้ลองดึง "/" จาก network ใหม่ — Link เวอร์ชันนี้ไม่มี reloadDocument แล้ว */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="inline-block pt-2 text-sm font-medium text-primary hover:underline">
          ลองใหม่
        </a>
      </div>
    </div>
  )
}
