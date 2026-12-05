"use client"

// The signed-in Workspace account (name and chosen cat avatar), read from this app's own /auth/token route.
// Profile data lives in the Workspace; riphsa only shows it. One token cache for the whole tab.

import { useEffect, useState } from "react"
import { createTokenCache } from "@pongpakbn/auth/browser"
import type { AuthUser } from "@pongpakbn/auth"

export const HUB_ACCOUNT_URL = "https://wds-workspace.vercel.app/account"

let cache: ReturnType<typeof createTokenCache> | null = null
const tokenCache = () => (cache ??= createTokenCache())

/** null while loading, when signed out, and in development without WDS_AUTH_* (the route answers 4xx/5xx). */
export function useWorkspaceUser(): AuthUser | null {
  const [user, setUser] = useState<AuthUser | null>(null)

  useEffect(() => {
    let active = true
    const load = () => {
      tokenCache().clear()
      void tokenCache().getUser().then((next) => { if (active) setUser(next) })
    }
    load()
    // A name or cat changed on the Workspace shows up when this tab is focused again.
    window.addEventListener("focus", load)
    return () => { active = false; window.removeEventListener("focus", load) }
  }, [])

  return user
}
