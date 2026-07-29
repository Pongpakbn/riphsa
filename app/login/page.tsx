// หน้า login — Server Component (async เพราะ searchParams ใน Next 16 เป็น Promise)
// กรอกรหัสผ่าน → Server Action login (ใน actions.ts) ตั้ง cookie ถ้าถูก

import { login } from './actions'
import { Sparkles, Lock } from 'lucide-react'

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; from?: string }>
}) {
  const { error, from } = await searchParams

  return (
    <div className="relative overflow-hidden min-h-screen bg-background text-foreground flex items-center justify-center p-4">
      {/* glow พื้นหลังเหมือนหน้าหลัก */}
      <div aria-hidden className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute top-1/4 -right-40 h-96 w-96 rounded-full bg-primary/6 blur-3xl" />
      </div>

      <div className="relative z-10 w-full max-w-sm">
        <div className="flex items-center justify-center gap-1.5 mb-6">
          <Sparkles className="w-6 h-6 text-primary" />
          <h1 className="text-3xl font-bold tracking-tight bg-linear-to-r from-primary to-primary/60 bg-clip-text text-transparent">riphsa</h1>
        </div>

        <form action={login} className="bg-muted/40 p-6 rounded-2xl border border-border/60 backdrop-blur-sm flex flex-col gap-4">
          <input type="hidden" name="from" value={from ?? '/'} />

          <div className="flex flex-col gap-1.5">
            <label htmlFor="password" className="text-xs font-semibold text-muted-foreground flex items-center gap-1">
              <Lock className="w-3 h-3" /> รหัสผ่าน
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoFocus
              required
              placeholder="••••••••"
              className="h-11 rounded-xl bg-background border border-border/40 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          {error && (
            <p className="text-xs text-red-600 text-center">รหัสผ่านไม่ถูกต้อ</p>
          )}

          <button
            type="submit"
            className="h-11 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity"
          >
            เข้าสู่ระบบ
          </button>
        </form>
      </div>
    </div>
  )
}
