// skeleton ตอนหน้าในกลุ่ม (main) กำลัง stream (ทุกหน้า force-dynamic รอ DB)
// อยู่ใต้ layout ของกลุ่ม → แถบเมนูซ้ายยังอยู่ ครอบเฉพาะพื้นที่เนื้อหา (เว้นซ้ายเท่าแถบเมนู)
// ใช้ร่วมทุกหน้า จึงเป็นโครงกลางๆ: แถบบน + หัวข้อ + บล็อกเนื้อหา ไม่เลียนหน้าใดหน้าหนึ่ง
// server component ล้วน (default export ไม่รับ props ตาม convention ของ Next 16)

import { Skeleton } from "@pongpakbn/ui"

export default function Loading() {
  return (
    <div className="min-h-screen lg:min-h-[calc(var(--wds-sidebar-inset-height)-var(--wds-sidebar-inset-header-height))] bg-background-canvas" aria-busy="true">
      <div className="flex h-14 items-center gap-3 border-b border-border-subtle bg-surface-card px-4 md:px-6 lg:h-16">
        <Skeleton shape="rect" className="h-9 flex-1 rounded-control-md sm:max-w-md" />
        <span className="hidden flex-1 sm:block" />
        <Skeleton shape="rect" className="h-9 w-24 rounded-control-md" />
      </div>
      <div className="flex flex-col gap-4 px-4 py-5 md:px-6 lg:px-7">
        <Skeleton shape="rect" className="h-8 w-48 rounded-control-md" />
        <Skeleton shape="rect" className="h-5 w-72 max-w-full rounded-control-md" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} shape="rect" className="h-36 rounded-container-lg" />
          ))}
        </div>
      </div>
    </div>
  )
}
