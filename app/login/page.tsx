// หน้า login — Server Component (async เพราะ searchParams ใน Next 16 เป็น Promise)
// กรอกรหัสผ่าน → Server Action login (ใน actions.ts) ตั้ง cookie ถ้าถูก
// ดีไซน์: "title page" ของหนังสือ — wordmark font-display + เส้นขีดบาง + พื้นกระดาษอุ่น

import { login } from './actions'
import { Lock } from 'lucide-react'
import { getT } from '@/lib/i18n/server'

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; from?: string }>
}) {
  const { error, from } = await searchParams
  const { t } = await getT()

  return (
    <div className="relative overflow-hidden min-h-screen bg-background text-foreground flex items-center justify-center p-4">
      {/* พื้นหลังกริดกราฟจางๆ (grid pattern โทนหมึก) — เดียวกับหน้าอื่น */}
      <div aria-hidden className="grid-paper pointer-events-none absolute inset-0 z-0" />

      <div className="relative z-10 w-full max-w-sm flex flex-col items-center">
        {/* wordmark — โลโก้การ์ด 3 ใบ + font-display + เส้นขีดบางแยกจากแท็กไลน์ */}
        <div className="animate-rise flex flex-col items-center gap-3 mb-8">
          {/* asset เล็ก same-origin (เดียวกับธงใน Flag) — next/image ไม่คุ้ม */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={79} height={64} className="h-16 w-auto" />
          <h1 className="font-display text-4xl font-bold tracking-tight text-foreground leading-none">riphsa</h1>
          <div aria-hidden className="h-px w-10 bg-foreground/25" />
          <p className="text-[11px] uppercase tracking-[0.26em] text-muted-foreground/70">{t('login.tagline')}</p>
        </div>

        <form
          action={login}
          className="animate-rise w-full bg-card p-6 rounded-md border border-foreground/25 dark:border-white/15 flex flex-col gap-4"
          style={{ animationDelay: '90ms' }}
        >
          <input type="hidden" name="from" value={from ?? '/'} />

          <div className="flex flex-col gap-1.5">
            <label htmlFor="password" className="text-xs font-semibold text-muted-foreground flex items-center gap-1">
              <Lock className="w-3 h-3" /> {t('login.password')}
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoFocus
              required
              placeholder="••••••••"
              className="h-11 rounded-xl bg-background border border-foreground/25 dark:border-white/15 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring/50 focus:border-ring transition-colors"
            />
          </div>

          {error === 'cooldown' ? (
            <p className="text-xs text-destructive text-center">{t('login.errorCooldown')}</p>
          ) : error ? (
            <p className="text-xs text-destructive text-center">{t('login.errorInvalid')}</p>
          ) : null}

          <button
            type="submit"
            className="h-11 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity"
          >
            {t('login.submit')}
          </button>
        </form>
      </div>
    </div>
  )
}
