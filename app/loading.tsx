// skeleton ตอนหน้าแรกกำลัง stream เข้ามา — หน้านี้ force-dynamic (รอ DB ทุก request)
// เลียนโครงหน้าจริงไว้ละสุด (header เดิม + 2 คอลัมน์) กัน flash ตอนสลับมาหน้าจริง
// server component ล้วน ไม่มี client JS — ยืนยัน convention จาก docs ของ Next 16.2 (default export ไม่รับ props)

export default function Loading() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* header ปลอมตัวเหมือนของจริง (zinc-900, h-14) */}
      <header className="bg-zinc-900 border-b border-black/40">
        <div className="w-full px-4 md:px-8 lg:px-12 flex items-center gap-3 h-14">
          <span className="font-display text-lg font-bold tracking-tight text-white">riphsa</span>
          <div className="animate-pulse h-9 rounded-md bg-white/10 sm:flex-1 sm:max-w-md" />
          <div className="hidden sm:block sm:flex-1" />
          <div className="animate-pulse h-9 w-32 sm:w-44 rounded-md bg-white/10" />
        </div>
      </header>

      {/* เนื้อหา 2 คอลัมน์เหมือนหน้าจริง: การ์ดซ้าย / aside ขวา */}
      <main className="w-full px-4 md:px-8 lg:px-12 py-4 md:py-6 flex flex-col gap-4 min-h-[60vh]">
        <div className="animate-pulse h-8 w-40 rounded-md bg-muted" />
        <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
          {/* กริดการ์ด skeleton */}
          <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-3">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="animate-pulse h-40 rounded-2xl bg-muted border border-foreground/25 dark:border-white/15" />
            ))}
          </div>
          {/* aside skeleton */}
          <div className="flex flex-col gap-4 order-2 lg:order-0">
            <div className="animate-pulse h-12 rounded-md bg-muted border border-foreground/25 dark:border-white/15" />
            <div className="animate-pulse h-44 rounded-md bg-muted border border-foreground/25 dark:border-white/15" />
            <div className="animate-pulse h-9 rounded-md bg-muted border border-foreground/25 dark:border-white/15" />
          </div>
        </div>
      </main>
    </div>
  )
}
