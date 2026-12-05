// /auth/login, /auth/callback, /auth/logout, /auth/token — the Workspace sign-in routes from @pongpakbn/auth.
import { createAuthRoutes } from '@pongpakbn/auth/next'
import { getAuthConfig } from '@/lib/workspace-auth'

const ACTIONS = ['login', 'callback', 'logout', 'token'] as const
type Action = (typeof ACTIONS)[number]

async function handle(request: Request, { params }: { params: Promise<{ action: string }> }): Promise<Response> {
  const { action } = await params
  if (!(ACTIONS as readonly string[]).includes(action)) return new Response('Not found', { status: 404 })
  let config
  try {
    config = getAuthConfig()
  } catch {
    config = null
  }
  if (!config) return new Response('Sign-in is not configured', { status: 503 })
  return createAuthRoutes(config)[action as Action](request)
}

export { handle as GET, handle as POST }
