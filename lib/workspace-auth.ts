// Workspace sign-in (SSO): one account for every project, see @pongpakbn/auth.
// The config comes from env (WDS_AUTH_*); proxy.ts and lib/auth-guard.ts both read it here, so the two checks agree.
// No env in development = open (like the old APP_PASSWORD lock); no env in production = fail closed (503).

import { defineProjectAuth, readProjectAuthEnv, type ProjectAuthConfig } from '@pongpakbn/auth/config'

export const PROJECT_ID = 'riphsa'

// Reachable without a session: the auth routes themselves, the offline page, and the old /login URL (redirects).
export const PUBLIC_PATHS = ['/auth', '/login', '/offline'] as const

/** null when WDS_AUTH_* is not set (or incomplete). Throws AuthConfigError when it is set but invalid. */
export function getAuthConfig(): ProjectAuthConfig | null {
  const options = readProjectAuthEnv(process.env, PROJECT_ID)
  if (!options) return null
  return defineProjectAuth({ ...options, publicPaths: PUBLIC_PATHS })
}
