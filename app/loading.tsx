// skeleton ตอนหน้าแรกกำลัง stream เข้ามา — หน้านี้ force-dynamic (รอ DB ทุก request)
// เลียนโครงหน้าจริงไว้ละสุด (header เดิม + 2 คอลัมน์) กัน flash ตอนสลับมาหน้าจริง
// server component ล้วน ไม่มี client JS — ยืนยัน convention จาก docs ของ Next 16.2 (default export ไม่รับ props)

import { Skeleton } from "@pongpakbn/ui"

export default function Loading() {
  return (
    <div className="min-h-screen bg-background-canvas text-text-primary">
      {/* header ปลอมตัวเหมือนของจริง (พื้นขาว, h-14) */}
      <header className="bg-background-canvas border-b border-border-subtle">
        <div className="w-full px-4 md:px-8 lg:px-12 flex items-center gap-3 h-14">
          <span className="font-display text-heading-sm font-semibold tracking-tight text-text-primary">riphsa</span>
          <Skeleton shape="rect" className="h-9 rounded-control-md sm:flex-1 sm:max-w-md" />
          <div className="hidden sm:block sm:flex-1" />
          <Skeleton shape="rect" className="h-9 w-32 sm:w-44 rounded-control-md" />
        </div>
      </header>

      {/* เนื้อหา 2 คอลัมน์เหมือนหน้าจริง: การ์ดซ้าย / aside ขวา */}
      <main className="w-full px-4 md:px-8 lg:px-12 py-4 md:py-6 flex flex-col gap-4 min-h-[60vh]">
        <Skeleton shape="rect" className="h-8 w-40 rounded-control-md" />
        <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
          {/* กริดการ์ด skeleton */}
          <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-3">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="animate-pulse h-40 rounded-container-lg bg-background-subtle border border-border-subtle" />
            ))}
          </div>
          {/* aside skeleton */}
          <div className="flex flex-col gap-4 order-2 lg:order-0">
            <Skeleton shape="rect" className="h-12 rounded-control-md border border-border-subtle" />
            <Skeleton shape="rect" className="h-44 rounded-control-md border border-border-subtle" />
            <Skeleton shape="rect" className="h-9 rounded-control-md border border-border-subtle" />
          </div>
        </div>
      </main>
    </div>
  )
}
