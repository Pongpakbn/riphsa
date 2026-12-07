"use client"

// ตัวช่วยให้ฝึกต่อเนื่อง: เตือนรายวันผ่านปฏิทิน + วัดผลการพูดเดือนละครั้ง

import { useState } from "react"
import { Button } from "@pongpakbn/ui"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import SpeakingCheckPanel from "@/components/practice/SpeakingCheckPanel"
import { useI18n } from "@/components/shared/I18nProvider"
import { todayBangkok } from "@/lib/article"
import { buildReminderIcs, DEFAULT_REMINDER_TIME } from "@/lib/reminder"
import { useLocalStorage } from "@/lib/use-local-storage"

export default function HabitCard({ lang }: { lang: string }) {
  const { t } = useI18n()
  const [time, setTime] = useLocalStorage<string>("riphsa:reminder-time", DEFAULT_REMINDER_TIME)
  const [checkOpen, setCheckOpen] = useState(false)

  const download = () => {
    const ics = buildReminderIcs({
      time,
      startDate: todayBangkok(),
      title: t("habit.eventTitle"),
      url: window.location.origin,
      stamp: new Date().toISOString(),
    })
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }))
    const a = document.createElement("a")
    a.href = url
    a.download = "riphsa-practice.ics"
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section aria-label={t("habit.title")} className="flex flex-col gap-3 rounded-container-lg border border-border-subtle bg-surface-card p-4">
      <h3 className="text-caption text-text-secondary">{t("habit.title")}</h3>
      <div className="flex flex-wrap items-center gap-3">
        {/* มือถือให้ข้อความกินทั้งแถว ไม่งั้นช่องเวลา+ปุ่มบีบจนตกทีละคำ */}
        <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
          <div className="font-semibold">{t("habit.reminder")}</div>
          <div className="text-caption text-text-secondary">{t("habit.reminderHint")}</div>
        </div>
        <input
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          aria-label={t("habit.time")}
          className="wds-focus-ring rounded-control-md border border-border-default bg-surface-card px-2 py-1.5 text-body-sm text-text-primary"
        />
        <Button type="button" variant="secondary" size="sm" onClick={download}>{t("habit.addCalendar")}</Button>
      </div>
      {/* คำถามวัดผลเป็นภาษาอังกฤษ จึงแสดงเฉพาะตอนเรียนอังกฤษ */}
      {lang === "en" && (
        <div className="flex flex-wrap items-center gap-3 border-t border-border-subtle pt-3">
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{t("habit.check")}</div>
            <div className="text-caption text-text-secondary">{t("habit.checkHint")}</div>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={() => setCheckOpen(true)}>{t("habit.checkOpen")}</Button>
          <Dialog open={checkOpen} onOpenChange={setCheckOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogTitle>{t("habit.check")}</DialogTitle>
              {checkOpen && <SpeakingCheckPanel />}
            </DialogContent>
          </Dialog>
        </div>
      )}
    </section>
  )
}
