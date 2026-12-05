"use client"

import { getCatAvatarSrc, isCatAvatarId } from "@pongpakbn/cat-avatars"
import { UserIcon } from "@pongpakbn/icons"
import { cn } from "@/lib/utils"

/** The cat the person chose on the Workspace account page; the person icon when none is chosen. Decorative: the name sits next to it. */
export default function ProfileAvatar({ avatar, className }: { avatar?: string; className?: string }) {
  const src = avatar && isCatAvatarId(avatar) ? getCatAvatarSrc(avatar) : undefined
  return (
    <span aria-hidden className={cn("flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-pill bg-background-subtle text-text-secondary", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a 36px static WebP from public/; next/image adds nothing */}
      {src ? <img src={src} alt="" width={36} height={36} className="size-full object-cover" /> : <UserIcon size="sm" />}
    </span>
  )
}
