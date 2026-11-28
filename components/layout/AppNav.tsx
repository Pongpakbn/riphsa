"use client"

// การนำทางหลักของแอป (ตาม mockup คลังภาษา) — สองรูปจากข้อมูลชุดเดียว:
//   AppRail      desktop (lg+): Sidebar ของ design system (ตัวเดียวกับ vaultessed) — lg = แถบไอคอน / xl+ = เต็ม — คลัง / ทบทวน (ป้ายจำนวนที่รอ) / บทความ / คุย AI … จดด่วน / ตั้งค่า
//   MobileTabBar มือถือ: แถบเมนูล่าง 5 ช่อง — คลัง / ทบทวน / บทความ / คุย AI / ตั้งค่า
// ใช้ไอคอนและ token ของ design system เท่านั้น (สี accent ของแอป = --lang-accent จาก globals.css)
// ออฟไลน์: บทความ/คุย AI ใช้ไม่ได้ (ต้องมีเน็ต) → กัน navigation เหมือนเดิม; ทบทวนใช้ hard navigation ผ่าน onReview

import Link from "next/link"
import type { ComponentType, ReactNode } from "react"
import { ChevronLeftIcon, ChevronRightIcon, HomeIcon, MessageCircleIcon, NewspaperIcon, RotateCcwIcon, SettingsIcon, StickyNoteIcon } from "@pongpakbn/icons"
import type { IconProps } from "@pongpakbn/icons"
import { Badge as WdsBadge, IconButton, Sidebar, SidebarBrand, SidebarGroup, SidebarItem, useSidebarFrame, useWdsI18n } from "@pongpakbn/ui"
import { useI18n } from "@/components/shared/I18nProvider"
import Logo from "@/components/shared/Logo"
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

/** ปุ่มย่อ/ขยาย sidebar จากในตัว sidebar เอง (desktop) — ซ่อนใน drawer มือถือ เพราะตรงนั้นใช้ปุ่มเมนูบนส่วนหัวของแผงเปิด/ปิดแทน
 *  ชื่อปุ่มใช้ข้อความของ design system (ย่อแถบเมนู / ขยายแถบเมนู ตามภาษาที่ WdsProvider ตั้ง) */
function CollapseButton() {
  const { collapsed, inDrawer, toggle } = useSidebarFrame()
  const { t } = useWdsI18n()
  if (inDrawer) return null
  return (
    <IconButton
      label={collapsed ? t.expandSidebar : t.collapseSidebar}
      icon={collapsed ? <ChevronRightIcon /> : <ChevronLeftIcon />}
      variant="ghost"
      aria-expanded={!collapsed}
      onClick={toggle}
    />
  )
}

/** ส่วนหัวของ sidebar: โลโก้ + ชื่อ แล้วปุ่มย่อ/ขยายชิดขวา · ตอนย่อเป็นแถบไอคอน ปุ่มอยู่ใต้โลโก้ */
function BrandHeader() {
  const { collapsed } = useSidebarFrame()
  return (
    <div className={cn("flex w-full items-center gap-2", collapsed ? "flex-col" : "justify-between")}>
      <SidebarBrand logo={<Logo size={32} />} name="riphsa" />
      <CollapseButton />
    </div>
  )
}

/** แถบนำทางซ้าย — Sidebar ของ design system วางแบบเดียวกับหน้า Workspace และ vaultessed
 *  SidebarBrand แสดงโลโก้แมวขาวคาบการ์ดตัว R (วาดมือ ลงสี บนกล่องขาว rounded-md) แทนไอคอนบนกล่อง · สีตาม token ของ brand
 *  วางโดย SidebarFrame ของ AppShell (prop sidebar): frame วางเป็นคอลัมน์ sticky บน desktop และใน drawer บนมือถือ
 *  และคุมสถานะย่อ/ขยายเอง (Sidebar อ่านจาก frame) — ปุ่มย่อ/ขยายอยู่ใน sidebar ข้างโลโก้ (CollapseButton · ตอนย่ออยู่ใต้โลโก้)
 *  มือถือใช้ปุ่มเมนูบนส่วนหัวของแผงเปิด drawer เหมือนเดิม */
export function AppRail({ current = "library", activeCode, online, dueCount, hasNote, onReview, onScratchpad, onSettings }: NavProps) {
  const { t } = useI18n()
  return (
    <Sidebar
      linkAs={Link}
      label={t("nav.main")}
      header={<BrandHeader />}
    >
      <SidebarGroup>
        <SidebarItem label={t("nav.library")} icon={<HomeIcon />} href="/" current={current === "library"} />
        <SidebarItem
          label={t("nav.review")}
          icon={<RotateCcwIcon />}
          onClick={onReview}
          current={current === "review"}
          badge={dueCount > 0 ? <WdsBadge tone="brand" size="sm">{dueCount > 99 ? "99+" : dueCount}</WdsBadge> : undefined}
        />
        <SidebarItem label={t("nav.article")} icon={<NewspaperIcon />} href={`/article?lang=${activeCode}`} current={current === "article"} disabled={!online} title={online ? t("header.articleTitleOnline") : t("header.articleTitleOffline")} />
        <SidebarItem label={t("nav.chat")} icon={<MessageCircleIcon />} href={`/chat?lang=${activeCode}`} current={current === "chat"} disabled={!online} title={online ? t("header.chatTitleOnline") : t("header.chatTitleOffline")} />
      </SidebarGroup>
      {(onScratchpad || onSettings) && (
        <SidebarGroup className="mt-auto">
          {onScratchpad && <SidebarItem label={t("nav.note")} icon={<StickyNoteIcon />} onClick={onScratchpad} title={t("scratchpad.title")} badge={hasNote ? <span aria-hidden className="block size-2 rounded-pill bg-nav-indicator" /> : undefined} />}
          {onSettings && <SidebarItem label={t("nav.settings")} icon={<SettingsIcon />} onClick={onSettings} title={t("header.settingsAria")} />}
        </SidebarGroup>
      )}
    </Sidebar>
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
