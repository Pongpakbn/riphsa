"use client"

// การนำทางหลักของแอป (ตาม mockup คลังภาษา) — สองรูปจากข้อมูลชุดเดียว:
//   AppRail      desktop (lg+): แถบไอคอนซ้ายกว้าง 72px — คลัง / ทบทวน (ป้ายจำนวนที่รอ) / บทความ / คุย AI … จดด่วน / ตั้งค่า
//   MobileTabBar มือถือ: แถบเมนูล่าง 5 ช่อง — คลัง / ทบทวน / บทความ / คุย AI / ตั้งค่า
// ใช้ไอคอนและ token ของ design system เท่านั้น (สี accent ของแอป = --lang-accent จาก globals.css)
// ออฟไลน์: บทความ/คุย AI ใช้ไม่ได้ (ต้องมีเน็ต) → กัน navigation เหมือนเดิม; ทบทวนใช้ hard navigation ผ่าน onReview

import Link from "next/link"
import type { ComponentType, ReactNode } from "react"
import { HomeIcon, MessageCircleIcon, NewspaperIcon, RotateCcwIcon, SettingsIcon, StickyNoteIcon } from "@pongpakbn/icons"
import type { IconProps } from "@pongpakbn/icons"
import { useI18n } from "@/components/shared/I18nProvider"
import { cn } from "@/lib/utils"

type NavProps = {
  current?: "library" | "review" | "article" | "chat" // หน้าที่เปิดอยู่ (ไฮไลต์เมนู) — ค่าเริ่มต้น library
  activeCode: string
  online: boolean
  dueCount: number // ป้ายจำนวนบนเมนู "ทบทวน" (0 = ไม่แสดง)
  hasNote: boolean // มีโน้ตด่วนค้าง → จุดสีบนปุ่มจดด่วน
  onReview: () => void
  // จดด่วน/ตั้งค่าเป็น sheet ของหน้าคลัง — หน้าอื่น (เช่น /review) ไม่ส่ง = ไม่แสดงปุ่ม
  onScratchpad?: () => void
  onSettings?: () => void
}

const itemBase = "relative flex flex-col items-center gap-1 text-caption leading-none transition-colors"

function Badge({ n }: { n: number }) {
  if (n <= 0) return null
  return (
    <span
      aria-hidden
      className="absolute -top-1 -right-2 grid h-4 min-w-4 place-items-center rounded-pill bg-(--lang-accent-ink) px-1 text-[10px] font-semibold text-text-inverse"
    >
      {n > 99 ? "99+" : n}
    </span>
  )
}

function RailButton({ icon: Icon, label, active, onClick, children, disabled, title }: {
  icon: ComponentType<IconProps>
  label: string
  active?: boolean
  onClick?: () => void
  children?: ReactNode
  disabled?: boolean
  title?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-current={active ? "page" : undefined}
      className={cn(
        itemBase, "w-14 rounded-container-md py-2",
        active ? "bg-(--lang-accent)/12 text-(--lang-accent-ink)" : "text-text-secondary hover:bg-background-subtle hover:text-text-primary",
        disabled && "opacity-40 cursor-not-allowed hover:bg-transparent",
      )}
    >
      <span className="relative">
        <Icon size="md" aria-hidden />
        {children}
      </span>
      {label}
    </button>
  )
}

function RailLink({ href, icon: Icon, label, online, title, active }: { href: string; icon: ComponentType<IconProps>; label: string; online: boolean; title: string; active?: boolean }) {
  return (
    <Link
      href={href}
      onClick={(e) => { if (!online) e.preventDefault() }}
      aria-disabled={!online}
      tabIndex={online ? 0 : -1}
      title={title}
      aria-current={active ? "page" : undefined}
      className={cn(
        itemBase, "w-14 rounded-container-md py-2",
        active ? "bg-(--lang-accent)/12 text-(--lang-accent-ink)" : "text-text-secondary hover:bg-background-subtle hover:text-text-primary",
        !online && "opacity-40 cursor-not-allowed hover:bg-transparent",
      )}
    >
      <Icon size="md" aria-hidden />
      {label}
    </Link>
  )
}

function LibraryRailLink({ label }: { label: string }) {
  return (
    <Link href="/" className={cn(itemBase, "w-14 rounded-container-md py-2 text-text-secondary hover:bg-background-subtle hover:text-text-primary")}>
      <HomeIcon size="md" aria-hidden />
      {label}
    </Link>
  )
}

export function AppRail({ current = "library", activeCode, online, dueCount, hasNote, onReview, onScratchpad, onSettings }: NavProps) {
  const { t } = useI18n()
  return (
    <nav
      aria-label={t("nav.main")}
      className="fixed inset-y-0 left-0 z-40 hidden w-[72px] flex-col items-center gap-1.5 border-r border-border-subtle bg-surface-card py-4 lg:flex"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="riphsa" width={34} height={28} className="mb-3 h-7 w-auto" />
      {current === "library" ? <RailButton icon={HomeIcon} label={t("nav.library")} active /> : <LibraryRailLink label={t("nav.library")} />}
      <RailButton icon={RotateCcwIcon} label={t("nav.review")} active={current === "review"} onClick={onReview}>
        <Badge n={dueCount} />
      </RailButton>
      <RailLink href={`/article?lang=${activeCode}`} icon={NewspaperIcon} label={t("nav.article")} online={online} active={current === "article"} title={online ? t("header.articleTitleOnline") : t("header.articleTitleOffline")} />
      <RailLink href={`/chat?lang=${activeCode}`} icon={MessageCircleIcon} label={t("nav.chat")} online={online} active={current === "chat"} title={online ? t("header.chatTitleOnline") : t("header.chatTitleOffline")} />
      <span className="flex-1" />
      {onScratchpad && (
        <RailButton icon={StickyNoteIcon} label={t("nav.note")} onClick={onScratchpad} title={t("scratchpad.title")}>
          {hasNote && <span aria-hidden className="absolute -top-0.5 -right-1 h-2.5 w-2.5 rounded-pill bg-(--lang-accent-ink) ring-2 ring-surface-card" />}
        </RailButton>
      )}
      {onSettings && <RailButton icon={SettingsIcon} label={t("nav.settings")} onClick={onSettings} title={t("header.settingsAria")} />}
    </nav>
  )
}

function Tab({ icon: Icon, label, active, onClick, children }: { icon: ComponentType<IconProps>; label: string; active?: boolean; onClick?: () => void; children?: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(itemBase, "py-2", active ? "text-(--lang-accent-ink)" : "text-text-secondary")}
    >
      <span className="relative">
        <Icon size="md" aria-hidden />
        {children}
      </span>
      {label}
    </button>
  )
}

export function MobileTabBar({ current = "library", activeCode, online, dueCount, onReview, onSettings }: NavProps) {
  const { t } = useI18n()
  const linkTab = (href: string, icon: ComponentType<IconProps>, label: string, always = false) => {
    const Icon = icon
    return (
      <Link
        href={href}
        onClick={(e) => { if (!online && !always) e.preventDefault() }}
        aria-disabled={!online && !always}
        tabIndex={online || always ? 0 : -1}
        className={cn(itemBase, "py-2 text-text-secondary", !online && !always && "opacity-40")}
      >
        <Icon size="md" aria-hidden />
        {label}
      </Link>
    )
  }
  return (
    <nav
      aria-label={t("nav.main")}
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border-subtle bg-surface-card/95 px-1.5 pb-[env(safe-area-inset-bottom)] pt-1 backdrop-blur lg:hidden"
    >
      {current === "library" ? <Tab icon={HomeIcon} label={t("nav.library")} active /> : linkTab("/", HomeIcon, t("nav.library"), true)}
      <Tab icon={RotateCcwIcon} label={t("nav.review")} active={current === "review"} onClick={onReview}>
        <Badge n={dueCount} />
      </Tab>
      {linkTab(`/article?lang=${activeCode}`, NewspaperIcon, t("nav.article"), current === "article")}
      {linkTab(`/chat?lang=${activeCode}`, MessageCircleIcon, t("nav.chat"), current === "chat")}
      {onSettings ? <Tab icon={SettingsIcon} label={t("nav.settings")} onClick={onSettings} /> : <span />}
    </nav>
  )
}
