// Skeleton ระหว่างรอ Server Component อ่านคลัง seed จาก DB (app/page.tsx → getSeedCorpus)
// ใช้ตอน first paint ก่อน query เสร็จ — กันหน้าว่างๆ

import { Sparkles } from 'lucide-react'

export default function Loading() {
  return (
    <div className="relative overflow-hidden min-h-screen bg-background text-foreground flex justify-center p-4 md:p-12 lg:p-16">
      <div aria-hidden className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute top-1/4 -right-40 h-96 w-96 rounded-full bg-primary/6 blur-3xl" />
      </div>
      <div className="relative z-10 w-full max-w-6xl">
        <header className="flex items-center gap-1.5 pt-2 animate-pulse">
          <Sparkles className="w-5 h-5 text-primary shrink-0" />
          <h1 className="text-2xl font-bold tracking-tight">riphsa</h1>
        </header>
        <div className="mt-8 grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-5 lg:col-span-4 flex flex-col gap-6">
            <div className="h-11 rounded-xl bg-muted animate-pulse" />
            <div className="h-35 rounded-2xl bg-muted/40 animate-pulse" />
            <div className="h-11 rounded-xl bg-muted animate-pulse" />
          </div>
          <div className="md:col-span-7 lg:col-span-8 flex flex-col gap-4">
            <div className="h-11 rounded-lg bg-muted animate-pulse" />
            <div className="h-11 rounded-xl bg-muted animate-pulse" />
            <div className="h-24 rounded-2xl bg-muted/40 animate-pulse" />
            <div className="h-24 rounded-2xl bg-muted/40 animate-pulse" />
          </div>
        </div>
      </div>
    </div>
  )
}
