"use client"

// แผงการตั้งค่า — sheet (มือถือ = ล่างจอ / desktop = drawer ขวา) แทน dropdown ⚙ เดิมที่แน่น 15 แถว
// อ่านยาก: ตัวเลือกเรียงแนวตั้งเป็นแถวเมนูเล็กๆ เห็นแค่ตัวที่เลือก ต้องเปิดดูทีละชุด และไม่มีที่อธิบายผล
// ของแต่ละค่าเลย → ที่นี่ทุกชุด = ชื่อ + คำอธิบายสั้น + segmented control (เห็นค่าทั้งหมดพร้อมกันในคลิกเดียว)
//
// ค่าทุกตัวเก็บใน localStorage — component นี้เรียก hook ของค่านั้นๆ เอง (useSpeechRate ฯลฯ) ได้เลย
// เพราะ useLocalStorage dispatch storage event กลับในแท็บเดียวกัน ค่าใน RiPhSaApp/การ์ดจึง sync ทันที

import { DatabaseIcon, LogOutIcon, SettingsIcon } from "@pongpakbn/icons"
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { SegmentedControl } from "@pongpakbn/ui"
import { useI18n } from "@/components/shared/I18nProvider"
import { useSpeechRate } from "@/lib/use-speech-rate"
import { SPEECH_RATES, formatSpeechRate } from "@/lib/speech-rate"
import { useThaiRegister } from "@/lib/use-thai-register"
import { THAI_REGISTERS } from "@/lib/thai-register"
import { useNewPerDay, useDailyGoal } from "@/lib/use-review-settings"
import { NEW_PER_DAY_OPTIONS, DAILY_GOAL_OPTIONS } from "@/lib/review-settings"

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
      fullWidth
      value={String(value)}
      onValueChange={(v) => {
        const hit = options.find((o) => String(o.value) === v)
        if (hit) onChange(hit.value)
      }}
      options={options.map((o) => ({ value: String(o.value), label: o.label }))}
    />
  )
}

// หนึ่งชุดการตั้งค่า: ชื่อ + คำอธิบายผลของค่า (สั้นๆ หนึ่งบรรทัด) + ตัวเลือก
function SettingRow({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5 py-4 first:pt-1 last:pb-0">
      <div>
        <p className="text-body-sm font-medium">{label}</p>
        <p className="mt-0.5 text-caption text-text-secondary">{hint}</p>
      </div>
      {children}
    </div>
  )
}

export default function SettingsSheet({ open, onOpenChange, onManageData, onLogout }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  // parent ปิด sheet เองก่อนเปิด dialog ถัดไป (กันสอง modal ซ้อน — pattern เดียวกับ ScratchpadSheet)
  onManageData: () => void
  onLogout: () => void
}) {
  const { t } = useI18n()
  const [speechRate, setSpeechRate] = useSpeechRate()
  const [newPerDay, setNewPerDay] = useNewPerDay()
  const [dailyGoal, setDailyGoal] = useDailyGoal()
  const [thaiRegister, setThaiRegister] = useThaiRegister()

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {/* gap-0 บน popup + wrapper เดียวรับ gap เอง — เพื่อให้ desktop (drawer สูงเต็มจอ) ใช้ lg:h-full
          แล้ว mt-auto กลุ่มปุ่มท้ายแผงไปชิดล่างได้ (มือถือ sheet สูงตาม content — mt-auto ไม่มีผล ดูเหมือนเดิม) */}
      <SheetContent className="gap-0">
        <div className="flex flex-col gap-4 lg:h-full">
        <div className="pr-8">
          <div className="flex items-center gap-1.5">
            <SettingsIcon size="sm" aria-hidden className="text-text-secondary" />
            <SheetTitle>{t("settings.title")}</SheetTitle>
          </div>
          <SheetDescription className="mt-1 text-caption">{t("settings.desc")}</SheetDescription>
        </div>

        {/* เส้นคั่นบางระหว่างชุด — แก้ปัญหา dropdown เดิมที่ 15 แถวเบียดกันจนแยกกลุ่มไม่ออก */}
        <div className="flex flex-col divide-y divide-border-subtle/60">
          <SettingRow label={t("header.speechSpeedLabel")} hint={t("settings.speechSpeedHint")}>
            <Segmented
              ariaLabel={t("header.speechSpeedLabel")}
              value={speechRate}
              onChange={setSpeechRate}
              options={SPEECH_RATES.map((r) => ({ value: r, label: formatSpeechRate(r) }))}
            />
          </SettingRow>
          <SettingRow label={t("header.newPerDayLabel")} hint={t("settings.newPerDayHint")}>
            <Segmented
              ariaLabel={t("header.newPerDayLabel")}
              value={newPerDay}
              onChange={setNewPerDay}
              options={NEW_PER_DAY_OPTIONS.map((n) => ({ value: n, label: String(n) }))}
            />
          </SettingRow>
          <SettingRow label={t("header.dailyGoalLabel")} hint={t("settings.dailyGoalHint")}>
            <Segmented
              ariaLabel={t("header.dailyGoalLabel")}
              value={dailyGoal}
              onChange={setDailyGoal}
              options={DAILY_GOAL_OPTIONS.map((n) => ({ value: n, label: String(n) }))}
            />
          </SettingRow>
          <SettingRow label={t("header.thaiRegisterLabel")} hint={t("settings.registerHint")}>
            <Segmented
              ariaLabel={t("header.thaiRegisterLabel")}
              value={thaiRegister}
              onChange={setThaiRegister}
              options={THAI_REGISTERS.map((r) => ({
                value: r,
                label: r === "male" ? t("header.thaiRegisterMale") : t("header.thaiRegisterFemale"),
              }))}
            />
          </SettingRow>
        </div>

        {/* ท้ายแผง: จัดการข้อมูล + ออกจากระบบ — แยกจากกลุ่มการตั้งค่าด้วยเส้นคั่น
            (logout เป็น destructive จึงคนละสี และ desktop ติดล่างสุดห่างพอไม่กดพลาด) */}
        <div className="mt-auto flex flex-col gap-2 border-t border-border-subtle pt-4">
          <Button type="button" variant="secondary" className="justify-start" onClick={onManageData}>
            <DatabaseIcon size="sm"  /> {t("manageData.title")}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="justify-start text-feedback-danger-foreground hover:bg-action-danger-default/10 hover:text-feedback-danger-foreground"
            onClick={onLogout}
>
            <LogOutIcon size="sm"  /> {t("header.logoutAria")}
          </Button>
        </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
