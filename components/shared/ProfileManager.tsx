"use client"

import { ProfileDialog } from "@pongpakbn/auth"
import type { AuthUser } from "@pongpakbn/auth"
import { catAvatars, getCatAvatarSrc } from "@pongpakbn/cat-avatars"
import { useI18n } from "@/components/shared/I18nProvider"
import { HUB_ACCOUNT_URL, saveWorkspaceProfile } from "@/lib/use-workspace-user"

const avatars = catAvatars.map((cat) => ({ id: cat.id, name: cat.name, src: getCatAvatarSrc(cat.id), description: `${cat.descriptionTh} · ${cat.id}` }))

/** Manage the profile: name and picture are saved in the Workspace account (so they change in every project); the password is changed on the Workspace. */
export default function ProfileManager({ open, onOpenChange, user }: { open: boolean; onOpenChange: (open: boolean) => void; user: AuthUser }) {
  const { locale } = useI18n()
  return <ProfileDialog open={open} onOpenChange={onOpenChange} user={user} avatars={avatars} lang={locale === "th" ? "th" : "en"} onSave={saveWorkspaceProfile} accountHref={HUB_ACCOUNT_URL} />
}
