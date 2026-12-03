"use client"

// การนำทางหลักของแอป (ตาม mockup คลังภาษา) — สองรูปจากข้อมูลชุดเดียว:
//   AppRail      desktop (lg+) และ drawer มือถือ: Sidebar ของ design system วางแบบ vaultessed — ภาษาที่เรียน / คลัง / ทบทวน / บทความ / คุย AI … จดด่วน / ตั้งค่า / โปรไฟล์ + ธีม + ออกจากระบบ
//   MobileTabBar มือถือ: แถบเมนูล่าง 5 ช่อง — คลัง / ทบทวน / บทความ / คุย AI / ตั้งค่า
// ใช้ไอคอนและ token ของ design system เท่านั้น (สีเน้น = text-brand ของแบรนด์ mono)
// ออฟไลน์: บทความ/คุย AI ใช้ไม่ได้ (ต้องมีเน็ต) → กัน navigation เหมือนเดิม; ทบทวนใช้ hard navigation ผ่าน onReview

import Link from "next/link"
import type { ComponentType, ReactNode } from "react"
import { ChevronLeftIcon, ChevronRightIcon, HomeIcon, LogOutIcon, MessageCircleIcon, NewspaperIcon, RotateCcwIcon, SettingsIcon, StickyNoteIcon, UserIcon } from "@pongpakbn/icons"
import type { IconProps } from "@pongpakbn/icons"
import { Badge as WdsBadge, IconButton, Sidebar, SidebarBrand, SidebarGroup, SidebarItem, Spinner, useSidebarFrame, useWdsI18n } from "@pongpakbn/ui"
import { useI18n } from "@/components/shared/I18nProvider"
import Flag from "@/components/shared/Flag"
import Logo from "@/components/shared/Logo"
import ThemeToggle from "@/components/shared/ThemeToggle"
import LanguageSelect from "@/components/vault/LanguageSelect"
import { LANG_BY_CODE } from "@/lib/languages"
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

// เฉพาะ sidebar (AppRail): ภาษาที่เรียน + ออกจากระบบ
type RailProps = NavProps & {
  onLangChange: (code: string) => void
  langPending: boolean
  onLogout: () => void
}

const itemBase = "relative flex flex-col items-center gap-1 text-caption leading-none transition-colors"

function Badge({ n }: { n: number }) {
  if (n <= 0) return null
  return (
    <span
      aria-hidden
      className="absolute -top-1 -right-2 grid h-4 min-w-4 place-items-center rounded-pill bg-action-primary-default px-1 text-caption font-semibold text-action-primary-foreground"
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

/** ภาษาที่เรียน — ตัวเลือกใต้โลโก้ (slot action ของ Sidebar ซ่อนเองตอนเป็นแถบไอคอน)
 *  ตอนย่อแสดงธงของภาษาเป็นรายการแรกแทน: กด = ขยาย sidebar ให้เลือกภาษาได้ */
function StudyLang({ activeCode, onLangChange, langPending }: Pick<RailProps, "activeCode" | "onLangChange" | "langPending">) {
  const { t } = useI18n()
  return (
    <div className="flex w-full flex-col gap-1">
      <span className="flex items-center gap-1.5 px-1 text-caption text-text-secondary">
        {t("nav.studyLang")}
        {langPending && <Spinner />}
      </span>
      <span role="status" className="sr-only">{langPending ? t("header.langSwitching") : ""}</span>
      <LanguageSelect value={activeCode} onChange={onLangChange} disabled={langPending} />
    </div>
  )
}

function CollapsedLang({ activeCode }: { activeCode: string }) {
  const { collapsed, inDrawer, toggle } = useSidebarFrame()
  const { t } = useI18n()
  if (!collapsed || inDrawer) return null
  const lang = LANG_BY_CODE[activeCode]
  return (
    <SidebarItem
      label={`${t("nav.studyLang")}: ${lang?.label ?? activeCode}`}
      icon={lang ? <Flag cc={lang.cc} /> : undefined}
      onClick={toggle}
    />
  )
}

/** ท้าย sidebar แบบเดียวกับ vaultessed: ปุ่มโปรไฟล์ (เปิดตั้งค่า) · ธีม · ออกจากระบบ (ยืนยันก่อน) — ตอนย่อเรียงแนวตั้ง */
function ProfileFooter({ onSettings, onLogout }: Pick<RailProps, "onSettings" | "onLogout">) {
  const { collapsed, closeDrawer } = useSidebarFrame()
  const { t } = useI18n()
  // ใน drawer มือถือ: ปิด drawer ก่อนเปิดแผง/กล่องยืนยัน (เหมือนที่ SidebarItem ทำเอง) กันสอง modal ซ้อน
  const run = (fn?: () => void) => () => { closeDrawer(); fn?.() }
  return (
    <div className={cn("flex items-center gap-1 border-t border-border-subtle pt-2", collapsed && "flex-col")}>
      <button
        type="button"
        onClick={run(onSettings)}
        aria-label={collapsed ? `${t("nav.profileName")} · ${t("nav.profileHint")}` : undefined}
        className={cn(
          "flex min-w-0 flex-1 items-center gap-3 rounded-control-md p-2 text-left transition-colors hover:bg-interactive-hover",
          collapsed && "justify-center px-0",
        )}
      >
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-pill bg-background-subtle text-text-secondary">
          <UserIcon size="sm" />
        </span>
        {!collapsed && (
          <span className="min-w-0">
            <span className="block truncate text-body-sm font-medium">{t("nav.profileName")}</span>
            <span className="block truncate text-caption text-text-secondary">{t("nav.profileHint")}</span>
          </span>
        )}
      </button>
      <ThemeToggle />
      <IconButton label={t("header.logoutAria")} icon={<LogOutIcon />} variant="ghost" onClick={run(onLogout)} />
    </div>
  )
}

/** แถบนำทางซ้าย — Sidebar ของ design system วางแบบเดียวกับ vaultessed:
 *  โลโก้ + ปุ่มย่อ/ขยาย · ภาษาที่เรียน · เมนูหลัก · จดด่วน/ตั้งค่าชิดล่าง · ท้ายเป็นโปรไฟล์ + ธีม + ออกจากระบบ
 *  วางโดย SidebarFrame ของ AppShell (prop sidebar): คอลัมน์ sticky บน desktop และ drawer บนมือถือ */
export function AppRail({ current = "library", activeCode, online, dueCount, hasNote, onReview, onScratchpad, onSettings, onLangChange, langPending, onLogout }: RailProps) {
  const { t } = useI18n()
  return (
    <Sidebar
      linkAs={Link}
      label={t("nav.main")}
      header={<BrandHeader />}
      action={<StudyLang activeCode={activeCode} onLangChange={onLangChange} langPending={langPending} />}
      footer={<ProfileFooter onSettings={onSettings} onLogout={onLogout} />}
    >
      <SidebarGroup>
        <CollapsedLang activeCode={activeCode} />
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
      className={cn(itemBase, "py-2", active ? "text-text-brand" : "text-text-secondary")}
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
        className={cn(itemBase, "py-2 text-text-secondary", !online && !always && "text-text-disabled")}
      >
        <Icon size="md" aria-hidden />
        {label}
      </Link>
    )
  }
  return (
    <nav
      aria-label={t("nav.main")}
      className="fixed inset-x-0 bottom-0 z-sticky grid grid-cols-5 border-t border-border-subtle bg-surface-card/95 px-1.5 pb-safe-area pt-1 backdrop-blur lg:hidden"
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
