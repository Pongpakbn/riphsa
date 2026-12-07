"use client"

// โครงแอปที่ใช้ร่วมกันของหน้าหลัก (app/(main)/layout.tsx) — sidebar + แถบบน (top bar) mount ครั้งเดียว
// แล้วอยู่ค้างตลอดการเปลี่ยนหน้า: ทุกหน้ามีโครงเดียวกัน ไม่ใช่แต่ละหน้าวาด header ของตัวเอง
//
//   แถบบน (ทุกหน้าเหมือนกัน): [ปุ่มเมนู] ชื่อหน้า ........ [ภาษาที่เรียน] [ไทย/EN] (ปุ่มธีมอยู่ท้าย sidebar ข้างอวตาร)
//     ปุ่มเมนู (SidebarTrigger ของ design system): มือถือเท่านั้น = เปิด sidebar เป็น drawer · desktop (lg+) ซ่อน
//     เพราะปุ่มย่อ/ขยายย้ายไปอยู่ใน sidebar ข้างโลโก้แล้ว (AppNav · CollapseButton)
//   โครง sidebar/แผง/drawer/สถานะย่อ-ขยาย เป็นของ SidebarFrame (design system) — ที่นี่ส่งแค่เนื้อหา
//   ของเฉพาะหน้า (ค้นหา/หาคำแปล/เพิ่ม ของหน้าคลัง, ปุ่มควบคุมของคุย AI) อยู่ในเนื้อหาของหน้านั้นเอง
//
// ค่าที่ขึ้นกับหน้า (ภาษา, ป้ายจำนวนทบทวน, จุดโน้ต, ปุ่มที่หน้าคลังเท่านั้นมี) หน้าส่งขึ้นมาผ่าน
// useNavConfig() — ค่าแสดงผลเก็บเป็น state (เทียบก่อน set กัน render วน) ส่วน handler เก็บใน ref

import { SidebarFrame, SidebarInset, SidebarInsetHeader, Spinner } from "@pongpakbn/ui"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react"
import type { ReactNode } from "react"
import { AppRail, MobileTabBar } from "@/components/layout/AppNav"
import { useI18n } from "@/components/shared/I18nProvider"
import LanguageToggle from "@/components/shared/LanguageToggle"
import LanguageSelect from "@/components/vault/LanguageSelect"
import ConfirmDialog from "@/components/shared/ConfirmDialog"
import ManageDataDialog from "@/components/settings/ManageDataDialog"
import ScratchpadSheet from "@/components/settings/ScratchpadSheet"
import SettingsSheet from "@/components/settings/SettingsSheet"
import { signOut } from "@pongpakbn/auth/browser"
import { clearLocalCorpus } from "@/lib/clear-local-data"
import { toast } from "@/lib/toast"
import { LANGUAGES } from "@/lib/languages"
import { useActiveLang } from "@/lib/use-lang-corpus"
import { homeUrl, homeViewFrom, type HomeView } from "@/lib/home-view"
import { libraryPanelUrl, SCRATCHPAD_KEY, SCRATCHPAD_MAX } from "@/lib/scratchpad"
import { useLocalStorage } from "@/lib/use-local-storage"
import { useOnlineStatus } from "@/lib/use-online-status"

type NavValues = {
  activeCode: string
  dueCount: number
  hasNote: boolean
  // มี handler ไหม — ใช้ตัดสินว่าจะแสดงปุ่ม (ตัว handler อยู่ใน ref)
  hasScratchpad: boolean
  hasSettings: boolean
}

type NavHandlers = {
  onReview?: () => void
  // หน้าคลัง: "ส่งโน้ตเข้าคลัง" เปิดฟอร์มเพิ่มประโยคของหน้านี้ / นำเข้าข้อมูลเสร็จ → โหลดคลังใหม่
  onSendNote?: (text: string) => void
  onDataChanged?: () => void
  // หน้าคลังเปลี่ยนภาษาเอง (โหลดคลังภาษาใหม่ + ล้างคำค้น) — หน้าอื่นไม่ส่ง = shell เปลี่ยน ?lang= ให้
  onLangChange?: (code: string) => void
}

export type PageNavConfig = Partial<Pick<NavValues, "activeCode" | "dueCount" | "hasNote">> & NavHandlers

const DEFAULT_VALUES: NavValues = { activeCode: "en", dueCount: 0, hasNote: false, hasScratchpad: false, hasSettings: false }

type Ctx = {
  setValues: (v: NavValues) => void
  setHandlers: (h: NavHandlers) => void
  openNote: () => void
}

const NavContext = createContext<Ctx | null>(null)

function sameValues(a: NavValues, b: NavValues) {
  return a.activeCode === b.activeCode && a.dueCount === b.dueCount && a.hasNote === b.hasNote
    && a.hasScratchpad === b.hasScratchpad && a.hasSettings === b.hasSettings
}

/** หน้าในกลุ่ม (main) เรียกเพื่อบอกเมนู/แถบบนว่าตอนนี้ใช้ภาษาอะไร มีกี่ใบรอทบทวน และปุ่มไหนใช้ได้ */
export function useNavConfig(cfg: PageNavConfig) {
  const ctx = useContext(NavContext)
  if (!ctx) throw new Error("useNavConfig ต้องอยู่ใต้ AppShell (app/(main)/layout.tsx)")
  const { setValues, setHandlers } = ctx

  // handler ล่าสุดทุก render — layout effect ให้พร้อมก่อนผู้ใช้คลิกได้
  useLayoutEffect(() => {
    setHandlers({ onReview: cfg.onReview, onSendNote: cfg.onSendNote, onDataChanged: cfg.onDataChanged, onLangChange: cfg.onLangChange })
  })

  const { activeCode = DEFAULT_VALUES.activeCode, dueCount = 0, hasNote = false } = cfg
  const hasScratchpad = false, hasSettings = false
  useLayoutEffect(() => {
    setValues({ activeCode, dueCount, hasNote, hasScratchpad, hasSettings })
  }, [setValues, activeCode, dueCount, hasNote, hasScratchpad, hasSettings])

  // ออกจากหน้า → ล้างปุ่ม/ป้ายเฉพาะหน้า แต่คงภาษาล่าสุดไว้ (ลิงก์บทความ/คุย AI ระหว่างโหลดหน้าถัดไปยังถูกภาษา)
  // ต้องเป็น layout effect: cleanup ของหน้าที่ถูกถอดรันก่อน layout effect ของหน้าใหม่ใน commit เดียวกัน
  const codeRef = useRef(activeCode)
  useLayoutEffect(() => { codeRef.current = activeCode }, [activeCode])
  useLayoutEffect(() => () => {
    setHandlers({})
    setValues({ ...DEFAULT_VALUES, activeCode: codeRef.current })
  }, [setValues, setHandlers])
}

/** เปิดแผงของ shell จากในหน้า (เช่นการ์ดโน้ตด่วนบนแผง "วันนี้") — แผงเดียวกับเมนู "จดด่วน" */
export function useShellPanels() {
  const ctx = useContext(NavContext)
  if (!ctx) throw new Error("useShellPanels ต้องอยู่ใต้ AppShell")
  return { openNote: ctx.openNote }
}

function currentFromPath(pathname: string, homeView: HomeView): "practice" | "library" | "review" | "article" | "chat" {
  if (pathname.startsWith("/review")) return "review"
  if (pathname.startsWith("/article")) return "article"
  if (pathname.startsWith("/chat")) return "chat"
  return homeView
}

const COLLAPSED_KEY = "riphsa:sidebar-collapsed"

export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useI18n()
  const pathname = usePathname()
  const router = useRouter()
  const online = useOnlineStatus()
  const searchParams = useSearchParams()
  const current = currentFromPath(pathname, homeViewFrom(searchParams.get("view"), searchParams.get("panel")))

  const [values, setValuesState] = useState<NavValues>(DEFAULT_VALUES)
  const setValues = useCallback((v: NavValues) => setValuesState((prev) => (sameValues(prev, v) ? prev : v)), [])
  const handlers = useRef<NavHandlers>({})
  const setHandlers = useCallback((h: NavHandlers) => { handlers.current = h }, [])

  // ---- ภาษาที่เรียน (แถบบน) ----
  // หน้าคลังจัดการเอง (onLangChange) / หน้าอื่นอ่านภาษาจาก ?lang= → จำเป็นภาษาล่าสุด แล้วเปลี่ยน URL
  // transition: ระหว่างรอ server ตอบหน้าภาษาใหม่ ตัวเลือกจะ disabled + มี spinner (เดิมหน้าเก่าค้างเงียบๆ)
  const [, setLastLang] = useActiveLang("en")
  const [langPending, startLangTransition] = useTransition()
  const onLangChange = (code: string) => {
    if (handlers.current.onLangChange) return handlers.current.onLangChange(code)
    setLastLang(code)
    const url = `${pathname}?lang=${code}`
    if (online) startLangTransition(() => router.push(url))
    else window.location.assign(url)
  }

  // ทบทวน: client navigation เมื่อออนไลน์ (เมนูไม่ถูกสร้างใหม่) / ออฟไลน์ใช้ hard navigation
  // ให้ service worker เสิร์ฟ /review?lang= ที่เก็บไว้ (router ฝั่ง client ดึง RSC ใหม่ตอนเน็ตตายไม่ได้)
  const onReview = useCallback(() => {
    if (handlers.current.onReview) return handlers.current.onReview()
    if (current === "review") return
    const url = `/review?lang=${values.activeCode}`
    if (online) router.push(url)
    else window.location.assign(url)
  }, [current, online, router, values.activeCode])

  // ฝึก/คลัง อยู่หน้า "/" เดียวกัน: อยู่หน้านั้นแล้ว = สลับด้วย history (ไม่ขอ server ใช้ออฟไลน์ได้)
  // มาจากหน้าอื่น = client navigation / ออฟไลน์ใช้ hard navigation ให้ SW เสิร์ฟ "/" ที่เก็บไว้
  const onHome = useCallback((view: HomeView) => {
    const url = homeUrl(view)
    if (pathname === "/") window.history.pushState(null, "", url)
    else if (online) router.push(url)
    else window.location.assign(url)
  }, [pathname, online, router])

  // ---- แผงที่ใช้ได้ทุกหน้า: จดด่วน · ตั้งค่า (→ จัดการข้อมูล / ออกจากระบบ) ----
  // เปิดตรงหน้าที่อยู่เลย ไม่พาไปหน้าคลัง (เดิมพาไป /?panel= แล้วรอหน้าคลังโหลดคลังจาก DB — ดูเหมือนรีโหลดทั้งหน้า)
  const [noteOpen, setNoteOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [manageDataOpen, setManageDataOpen] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)
  // โน้ตด่วนใน localStorage — จุด "มีโน้ตค้าง" บนเมนูอ่านจากตรงนี้ จึงถูกทุกหน้า
  const [note, setNote] = useLocalStorage<string>(SCRATCHPAD_KEY, "")
  // กดเมนูใน drawer มือถือ → SidebarFrame ปิด drawer ให้เอง ก่อนเปิดแผง
  const onScratchpad = useCallback(() => setNoteOpen(true), [])
  const onSettings = useCallback(() => setSettingsOpen(true), [])
  // ส่งโน้ตเข้าคลัง = เปิดฟอร์มเพิ่มประโยค (อยู่ในหน้าคลัง) — อยู่หน้าคลังก็เปิดเลย / หน้าอื่นพาไปหน้าคลังแล้วเปิดฟอร์ม
  const sendNote = () => {
    const text = note.trim()
    if (!text) return
    setNoteOpen(false)
    if (handlers.current.onSendNote) return handlers.current.onSendNote(text)
    const url = libraryPanelUrl("compose")
    if (online) router.push(url)
    else window.location.assign(url)
  }
  const onImported = () => {
    if (handlers.current.onDataChanged) return handlers.current.onDataChanged()
    router.refresh()
  }
  const ctx = useMemo<Ctx>(() => ({ setValues, setHandlers, openNote: () => setNoteOpen(true) }), [setValues, setHandlers])

  // ภาษาที่เรียน → <html data-target-lang> ให้ globals.css เลือกฟอนต์ CJK ที่ตรงภาษา (ครอบ dialog ที่ portal ด้วย)
  useEffect(() => {
    document.documentElement.dataset.targetLang = values.activeCode
  }, [values.activeCode])

  const navProps = {
    current,
    activeCode: values.activeCode,
    online,
    dueCount: values.dueCount,
    hasNote: !!note.trim(),
    onHome,
    onReview,
    onScratchpad,
    onSettings,
    onLogout: () => setConfirmLogout(true),
  }

  const title = t(current === "review" ? "nav.review" : current === "article" ? "nav.article" : current === "chat" ? "nav.chat" : current === "library" ? "nav.library" : "nav.practice")

  return (
    <NavContext.Provider value={ctx}>
      {/* โครงแบบ Inset Content ของ design system (SidebarFrame) — ตัวเดียวกับ vaultessed และหน้า Workspace
          desktop (lg+): sidebar sticky บนพื้น subtle · เนื้อหาเป็นแผงมุมโค้ง สูงเท่าจอพอดีแล้ว scroll เอง (scroll="panel")
          มือถือ: sidebar เป็น drawer จากปุ่มเมนู · window scroll เหมือนเดิม
          สถานะย่อ/ขยายจำไว้ที่ localStorage riphsa:sidebar-collapsed (ยังไม่เคยกด = ย่ออัตโนมัติเมื่อจอแคบกว่า xl)
          หน้าที่ lock สูงใช้ var(--wds-sidebar-inset-height) − var(--wds-sidebar-inset-header-height) */}
      <SidebarFrame
        variant="inset"
        scroll="panel"
        storageKey={COLLAPSED_KEY}
        drawerTitle={t("nav.main")}
        drawerDescription={t("nav.drawerDescription")}
        sidebar={<AppRail {...navProps} />}
      >
        <SidebarInset>
          {/* ส่วนหัวของแผง (ไม่ใช่แถบเต็มจอ) — เหมือนกันทุกหน้า: ปุ่มเมนู (มือถือ) · ชื่อหน้า ........ ภาษาที่เรียน · ไทย/EN */}
          <SidebarInsetHeader title={title} className="lg:[&>[data-slot=sidebar-trigger]]:hidden">
            {langPending && <span className="inline-flex shrink-0 text-text-secondary"><Spinner /></span>}
            <span role="status" className="sr-only">{langPending ? t("header.langSwitching") : ""}</span>
            {/* เปิดภาษาเดียว = ไม่มีอะไรให้เลือก */}
            {LANGUAGES.filter((l) => l.enabled).length > 1 && (
              <LanguageSelect value={values.activeCode} onChange={onLangChange} disabled={langPending} className="w-36 shrink-0 sm:w-48" />
            )}
            <LanguageToggle />
          </SidebarInsetHeader>
          {children}
        </SidebarInset>
      </SidebarFrame>

      {/* แผงที่ใช้ได้ทุกหน้า — เปิด dialog ต่อจากแผง = ปิดแผงก่อนเสมอ กันสอง modal ซ้อน */}
      <ScratchpadSheet
        open={noteOpen}
        onOpenChange={setNoteOpen}
        value={note}
        onChange={(v) => setNote(v.slice(0, SCRATCHPAD_MAX))}
        onSend={sendNote}
        onClear={() => setNote("")}
        max={SCRATCHPAD_MAX}
      />
      <SettingsSheet
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onManageData={() => { setSettingsOpen(false); setManageDataOpen(true) }}
        onLogout={() => { setSettingsOpen(false); setConfirmLogout(true) }}
      />
      <ManageDataDialog open={manageDataOpen} onOpenChange={setManageDataOpen} onImported={onImported} />
      {/* ยืนยันการออกจากระบบ — logout ล้างข้อมูลในเครื่อง (snapshot + cache) ด้วย กันพลาดนิ้วแล้วเสียฉบับออฟไลน์ */}
      <ConfirmDialog
        open={confirmLogout}
        onOpenChange={setConfirmLogout}
        title={t("header.logoutConfirmTitle")}
        description={t("header.logoutConfirmDesc")}
        confirmLabel={t("header.logoutConfirmLabel")}
        destructive
        onConfirm={() => {
          setConfirmLogout(false)
          void clearLocalCorpus()
          void signOut().then((ok) => { if (!ok) toast(t("toasts.logoutFailed"), { tone: "error" }) })
        }}
      />

      {/* แถบล่างมือถือ — เฉพาะหน้าคลัง (หน้าอื่นมีแถบควบคุมด้านล่างของตัวเอง เช่นปุ่มให้คะแนนของ /review) */}
      {(current === "practice" || current === "library") && <MobileTabBar {...navProps} />}
    </NavContext.Provider>
  )
}
