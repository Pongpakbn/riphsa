// Checks the session inside every Server Action (defense in depth — Next's advice:
// "Always verify authentication and authorization inside each Server Function rather than relying on Proxy alone").
// Kept apart from proxy.ts because it uses next/headers, which a proxy cannot.

import 'server-only'
import { cookies } from 'next/headers'
import { getSession, proxyPolicy } from '@pongpakbn/auth/next'
import { getAuthConfig } from './workspace-auth'

export async function assertAuthed(): Promise<void> {
  const config = getAuthConfig()
  const mode = proxyPolicy(config, process.env.NODE_ENV)
  if (mode === 'open') return // development without WDS_AUTH_*: no lock
  if (!config) throw new Error('Sign-in is not configured')
  const jar = await cookies()
  const session = await getSession(new Request(`${config.appUrl}/`, { headers: { cookie: jar.toString() } }), config)
  if (!session) throw new Error('Not signed in, or the session has expired')
}
