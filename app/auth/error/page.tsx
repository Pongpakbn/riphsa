import type { Metadata } from 'next'
import { AuthLayout, AuthStatus } from '@pongpakbn/auth'
import { AlertTriangleIcon } from '@pongpakbn/icons'

export const metadata: Metadata = { robots: { index: false, follow: false } }

// Where the auth routes send someone when the sign-in could not finish (expired or reused link, lost transaction).
export default function AuthErrorPage() {
  return (
    <AuthLayout lang="en">
      <AuthStatus
        icon={<AlertTriangleIcon size="lg" />}
        tone="warning"
        title="This sign-in link no longer works"
        body="The link expired or was already used. Sign in again to continue."
        hint="Open the link in the same browser you started in."
        // eslint-disable-next-line @next/next/no-html-link-for-pages -- /auth/login is a route handler that redirects off-site: it needs a full navigation, not <Link>
        actions={<a className="wds-focus-ring inline-flex h-control-lg items-center justify-center rounded-control-md bg-action-primary-default px-inline-lg text-label-md text-action-primary-foreground" href="/auth/login">Sign in again</a>}
      />
    </AuthLayout>
  )
}
