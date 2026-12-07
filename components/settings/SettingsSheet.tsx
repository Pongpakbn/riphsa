"use client"

// แผงการตั้งค่า (ตาม mockup "ตั้งค่า") — จัดเป็นการ์ดกลุ่ม: หน้าตา · การเรียน · เสียง · AI/ข้อมูล
// แต่ละแถว = ชื่อ + คำอธิบายสั้นซ้าย / ตัวเลือกขวา (จอแคบ ตัวเลือกตกลงใต้ชื่อ) — sheet: มือถือ = ล่างจอ / desktop = drawer ขวา
//
// ค่าทุกตัวเก็บใน localStorage — component นี้เรียก hook ของค่านั้นๆ เอง (useSpeechRate ฯลฯ) ได้เลย
// เพราะ useLocalStorage dispatch storage event กลับในแท็บเดียวกัน ค่าใน RiPhSaApp/การ์ดจึง sync ทันที

import { useState, type ReactNode } from "react"
import { DatabaseIcon, ExternalLinkIcon, LogOutIcon, SettingsIcon } from "@pongpakbn/icons"
import ProfileAvatar from "@/components/shared/ProfileAvatar"
import { HUB_ACCOUNT_URL, useWorkspaceUser } from "@/lib/use-workspace-user"
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet"
import { Kbd, SegmentedControl, Button } from "@pongpakbn/ui"
import { useI18n } from "@/components/shared/I18nProvider"
import { useTheme } from "@/components/shared/ThemeToggle"
import { useSpeechRate } from "@/lib/use-speech-rate"
import { SPEECH_RATES, formatSpeechRate } from "@/lib/speech-rate"
import { useThaiRegister } from "@/lib/use-thai-register"
import { THAI_REGISTERS } from "@/lib/thai-register"
import { useNewPerDay, useDailyGoal } from "@/lib/use-review-settings"
import { NEW_PER_DAY_OPTIONS, DAILY_GOAL_OPTIONS } from "@/lib/review-settings"
import { aiUsageToday } from "@/lib/ai-budget"

// segmented control ของ design system — ค่าเป็น string ภายใน; generic T คุมชนิดค่าให้ตรง hook ที่เรียก
// (number ของ SRS / string ของ register) แปลงกลับด้วยการหา option ที่ String(value) ตรงกัน
function Segmented<T extends string | number>({ value, onChange, options, ariaLabel }: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
  ariaLabel: string
}) {
  return (
    <SegmentedControl
      aria-label={ariaLabel}
      size="sm"
      value={String(value)}
      onValueChange={(v) => {
        const hit = options.find((o) => String(o.value) === v)
        if (hit) onChange(hit.value)
      }}
      options={options.map((o) => ({ value: String(o.value), label: o.label }))}
    />
  )
}

// การ์ดกลุ่ม + แถวการตั้งค่า (ชื่อ+คำอธิบายซ้าย / ตัวเลือกขวา)
function Group({ children }: { children: ReactNode }) {
  return <div className="rounded-container-lg border border-border-subtle bg-surface-card">{children}</div>
}
function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-border-subtle not-last:border-b px-4 py-3.5">
      <div className="min-w-40 flex-1">
        <p className="text-body-sm font-semibold">{label}</p>
        {hint && <p className="mt-0.5 text-caption text-text-secondary">{hint}</p>}
      </div>
      {children}
    </div>
  )
}

// การใช้ Gemini ใน 24 ชม. (นับจากเครื่องนี้) — อ่านครั้งเดียวตอนแผงเปิด (component นี้ mount ตอนเปิดเท่านั้น)
function GeminiUsage() {
  const { t } = useI18n()
  const [usage] = useState(aiUsageToday)
  const pct = Math.min(100, Math.round((usage.used / usage.max) * 100))
  return (
    <Row label={t("settings.gemini")} hint={t("settings.geminiUsage", { n: usage.used, max: usage.max })}>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={usage.max} aria-valuenow={usage.used} className="h-2 w-40 overflow-hidden rounded-pill bg-border-subtle">
        <i className="block h-full rounded-pill bg-label-success-solid" style={{ width: `${pct}%` }} />
      </div>
    </Row>
  )
}

export default function SettingsSheet({ open, onOpenChange, onManageData, onLogout }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  // parent ปิด sheet เองก่อนเปิด dialog ถัดไป (กันสอง modal ซ้อน — pattern เดียวกับ ScratchpadSheet)
  onManageData: () => void
  onLogout: () => void
}) {
  const { t, locale, setLocale } = useI18n()
  const [theme, setTheme] = useTheme()
  const [speechRate, setSpeechRate] = useSpeechRate()
  const [newPerDay, setNewPerDay] = useNewPerDay()
  const [dailyGoal, setDailyGoal] = useDailyGoal()
  const [thaiRegister, setThaiRegister] = useThaiRegister()
  const user = useWorkspaceUser()

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="gap-0 overflow-y-auto lg:w-(--wds-size-dialog-md) lg:max-w-(--wds-size-dialog-md)">
        <div className="flex flex-col gap-4 lg:min-h-full">
          <div className="pr-8">
            <div className="flex items-center gap-1.5">
              <SettingsIcon size="sm" aria-hidden className="text-text-secondary" />
              <SheetTitle>{t("settings.title")}</SheetTitle>
            </div>
            <SheetDescription className="mt-1 text-caption">{t("settings.desc")}</SheetDescription>
          </div>

          {user && (
            <Group>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3.5">
                <ProfileAvatar avatar={user.avatar} className="size-12" />
                <div className="min-w-40 flex-1">
                  <p className="truncate text-body-sm font-semibold">{user.displayName ?? user.username ?? t("nav.profileName")}</p>
                  {user.username && <p className="truncate text-caption text-text-secondary" lang="en" translate="no">{user.username}</p>}
                  <p className="mt-0.5 text-caption text-text-secondary">{t("settings.accountHint")}</p>
                </div>
                <Button asChild variant="secondary" size="sm" className="gap-1.5">
                  <a href={HUB_ACCOUNT_URL} target="_blank" rel="noopener noreferrer">
                    {t("settings.accountEdit")} <ExternalLinkIcon size="sm" aria-hidden />
                  </a>
                </Button>
              </div>
            </Group>
          )}

          <Group>
            <Row label={t("settings.theme")} hint={t("settings.themeHint")}>
              <Segmented
                ariaLabel={t("settings.theme")}
                value={theme}
                onChange={setTheme}
                options={[{ value: "light", label: t("settings.themeLight") }, { value: "dark", label: t("settings.themeDark") }]}
              />
            </Row>
            <Row label={t("settings.uiLang")} hint={t("settings.uiLangHint")}>
              <Segmented
                ariaLabel={t("settings.uiLang")}
                value={locale}
                onChange={setLocale}
                options={[{ value: "th", label: "ไทย" }, { value: "en", label: "English" }]}
              />
            </Row>
            <Row label={t("header.thaiRegisterLabel")} hint={t("settings.registerHint")}>
              <Segmented
                ariaLabel={t("header.thaiRegisterLabel")}
                value={thaiRegister}
                onChange={setThaiRegister}
                options={THAI_REGISTERS.map((r) => ({ value: r, label: r === "male" ? t("header.thaiRegisterMale") : t("header.thaiRegisterFemale") }))}
              />
            </Row>
          </Group>

          <Group>
            <Row label={t("header.dailyGoalLabel")} hint={t("settings.dailyGoalHint")}>
              <Segmented ariaLabel={t("header.dailyGoalLabel")} value={dailyGoal} onChange={setDailyGoal} options={DAILY_GOAL_OPTIONS.map((n) => ({ value: n, label: String(n) }))} />
            </Row>
            <Row label={t("header.newPerDayLabel")} hint={t("settings.newPerDayHint")}>
              <Segmented ariaLabel={t("header.newPerDayLabel")} value={newPerDay} onChange={setNewPerDay} options={NEW_PER_DAY_OPTIONS.map((n) => ({ value: n, label: String(n) }))} />
            </Row>
          </Group>

          <Group>
            <Row label={t("header.speechSpeedLabel")} hint={t("settings.speechSpeedHint")}>
              <Segmented ariaLabel={t("header.speechSpeedLabel")} value={speechRate} onChange={setSpeechRate} options={SPEECH_RATES.map((r) => ({ value: r, label: formatSpeechRate(r) }))} />
            </Row>
          </Group>

          <Group>
            <GeminiUsage />
            <Row label={t("settings.data")} hint={t("settings.dataHint")}>
              <Button type="button" variant="secondary" size="sm" className="gap-1.5" onClick={onManageData}>
                <DatabaseIcon size="sm" aria-hidden /> {t("manageData.title")}
              </Button>
            </Row>
          </Group>

          {/* ท้ายแผง: คีย์ลัด + ออกจากระบบ (destructive คนละสี — desktop ติดล่างสุดห่างพอไม่กดพลาด) */}
          <div className="mt-auto flex flex-col gap-3 pt-2">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-caption text-text-secondary">
              {t("settings.shortcuts")}:
              <Kbd>/</Kbd>{t("settings.shortcutSearch")}
              <Kbd>n</Kbd>{t("settings.shortcutAdd")}
              <Kbd>Space</Kbd>{t("settings.shortcutFlip")}
              <Kbd>1–4</Kbd>{t("settings.shortcutGrade")}
            </p>
            {/* สัญญาอนุญาต CC BY-SA ของรายการคำต้องระบุที่มา */}
            <a href="https://newgeneralservicelist.com/ngsl-spoken" target="_blank" rel="noreferrer" className="text-caption text-text-secondary underline underline-offset-2">
              {t("settings.wordlistCredit")}
            </a>
            <Button
              type="button"
              variant="secondary"
              className="justify-start"
              onClick={onLogout}
            >
              <LogOutIcon size="sm" /> {t("header.logoutAria")}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
