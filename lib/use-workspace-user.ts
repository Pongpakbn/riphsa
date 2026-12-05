"use client"

// The signed-in Workspace account (name and chosen cat avatar), read from this app's own /auth/token route.
// Profile data lives in the Workspace; riphsa shows it, and changes the name and avatar by asking the Workspace to save it.
// One token cache for the whole tab.

import { useEffect, useState } from "react"
import { createTokenCache, saveProfile } from "@pongpakbn/auth/browser"
import type { AuthUser } from "@pongpakbn/auth"

export const HUB_URL = "https://wds-workspace.vercel.app"
export const HUB_ACCOUNT_URL = `${HUB_URL}/account`

const CHANGED = "wds-profile-changed"

let cache: ReturnType<typeof createTokenCache> | null = null
const tokenCache = () => (cache ??= createTokenCache())

/** Saves the name and/or avatar (null = initials) in the Workspace, then tells every useWorkspaceUser to reload. */
export async function saveWorkspaceProfile(changes: { displayName?: string; avatar?: string | null }): Promise<boolean> {
  const ok = await saveProfile(changes, { cache: tokenCache(), hubUrl: HUB_URL })
  if (ok) window.dispatchEvent(new Event(CHANGED))
  return ok
}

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
    // A name or cat changed on the Workspace shows up when this tab is focused again; one changed here, at once.
    window.addEventListener("focus", load)
    window.addEventListener(CHANGED, load)
    return () => { active = false; window.removeEventListener("focus", load); window.removeEventListener(CHANGED, load) }
  }, [])

  return user
}
