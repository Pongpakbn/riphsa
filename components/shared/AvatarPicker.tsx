"use client"

import { AvatarPickerDialog } from "@pongpakbn/auth"
import { catAvatars, getCatAvatarSrc } from "@pongpakbn/cat-avatars"
import { useI18n } from "@/components/shared/I18nProvider"
import { saveWorkspaceAvatar } from "@/lib/use-workspace-user"

const avatars = catAvatars.map((cat) => ({ id: cat.id, name: cat.name, src: getCatAvatarSrc(cat.id) }))

/** Choose the profile picture. It is saved in the Workspace account, so it changes in every project. */
export default function AvatarPicker({ open, onOpenChange, current }: { open: boolean; onOpenChange: (open: boolean) => void; current?: string }) {
  const { locale } = useI18n()
  return <AvatarPickerDialog open={open} onOpenChange={onOpenChange} avatars={avatars} current={current} lang={locale === "th" ? "th" : "en"} onSave={saveWorkspaceAvatar} />
}
