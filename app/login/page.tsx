// หน้า login — Server Component (async เพราะ searchParams ใน Next 16 เป็น Promise)
// กรอกรหัสผ่าน → Server Action login (ใน actions.ts) ตั้ง cookie ถ้าถูก
// ดีไซน์: "title page" ของหนังสือ — wordmark font-display + เส้นขีดบาง + พื้นกระดาษอุ่น

import { login } from './actions'
import { LockIcon } from "@pongpakbn/icons"
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { getT } from '@/lib/i18n/server'

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; from?: string }>
}) {
  const { error, from } = await searchParams
  const { t } = await getT()

  return (
    <div className="relative overflow-hidden min-h-screen bg-background-canvas text-text-primary flex items-center justify-center p-4">
      <div className="relative z-10 w-full max-w-sm flex flex-col items-center">
        {/* wordmark — โลโก้การ์ด 3 ใบ + font-display + เส้นขีดบางแยกจากแท็กไลน์ */}
        <div className="animate-rise flex flex-col items-center gap-3 mb-8">
          {/* asset เล็ก same-origin (เดียวกับธงใน Flag) — next/image ไม่คุ้ม */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={79} height={64} className="h-16 w-auto" />
          <h1 className="font-display text-display-md font-bold tracking-tight text-text-primary leading-none">riphsa</h1>
          <div aria-hidden className="h-px w-10 bg-text-primary/25" />
          <p className="text-caption uppercase tracking-[0.26em] text-text-secondary/70">{t('login.tagline')}</p>
        </div>

        <form
          action={login}
          className="animate-rise w-full bg-surface-card p-6 rounded-control-md border border-border-subtle flex flex-col gap-4"
          style={{ animationDelay: '90ms' }}
        >
          <input type="hidden" name="from" value={from ?? '/'} />

          <div className="flex flex-col gap-1.5">
            <label htmlFor="password" className="text-caption font-semibold text-text-secondary flex items-center gap-1">
              <LockIcon size="sm"  /> {t('login.password')}
            </label>
            <Input
              id="password"
              name="password"
              type="password"
              autoFocus
              required
              placeholder="••••••••"
              className="h-11"
            />
          </div>

          {error === 'cooldown' ? (
            <p className="text-caption text-feedback-danger-foreground text-center">{t('login.errorCooldown')}</p>
          ) : error ? (
            <p className="text-caption text-feedback-danger-foreground text-center">{t('login.errorInvalid')}</p>
          ) : null}

          <Button
            type="submit"
            size="lg"
            className="h-11 w-full font-semibold"
          >
            {t('login.submit')}
          </Button>
        </form>
      </div>
    </div>
  )
}
