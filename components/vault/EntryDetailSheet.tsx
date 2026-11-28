"use client"

// แผงรายละเอียดของรายการ (ตาม mockup "แผงรายละเอียด") — เปิดจากแถวในคลัง: desktop = drawer ขวา / มือถือ = bottom sheet
// รวมทุกอย่างที่เดิมกระจายอยู่ในเมนู ⋯ ของแถวไว้ที่เดียว: สถานะ · โปรด/คั่นหน้า · คำแปลไทยสลับผู้พูด · ฟัง 3 ความเร็ว ·
// ฝึกพูด+ผลคะแนน · พูดอีกแบบ (ประโยค) · ยื่นให้ดู · แก้ไข · ลบ
// ไม่มี state ของข้อมูลเอง — รับรายการจาก parent (อ่านสดจากคลัง จึงเห็นโปรด/คั่นหน้าเปลี่ยนทันที) แล้วเรียก callback กลับ

import { useState } from "react"
import { BookmarkIcon, EditIcon, PresentationIcon, ShuffleIcon, StarIcon, TrashIcon, Volume2Icon } from "@pongpakbn/icons"
import { IconButton, SegmentedControl } from "@pongpakbn/ui"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import ShowPhraseDialog from "@/components/shared/ShowPhraseDialog"
import SpeakButton, { SpeakResultContext, type SpeakResult } from "@/components/speak/SpeakButton"
import SpeakResultPanel from "@/components/speak/SpeakResultPanel"
import MemoryStatusBadge from "@/components/vault/MemoryStatusBadge"
import DifficultyBars from "@/components/vault/DifficultyBars"
import { useI18n } from "@/components/shared/I18nProvider"
import { applyThaiRegister, THAI_REGISTERS, type ThaiRegister } from "@/lib/thai-register"
import { SLOW_SPEAK_RATE } from "@/lib/use-long-press"
import { cn } from "@/lib/utils"
import type { Sentence, Vocab } from "@/lib/types"

export type DetailEntry = { kind: "sentence"; item: Sentence } | { kind: "vocab"; item: Vocab }

type Props = {
  entry: DetailEntry | null
  open: boolean
  onOpenChange: (open: boolean) => void
  tts: string
  register: ThaiRegister
  onRegisterChange: (r: ThaiRegister) => void
  onSpeak: (text: string, opts?: { rate?: number }) => void
  onEdit: (entry: DetailEntry) => void
  onDelete: (entry: DetailEntry) => void
  onToggleFavorite: (entry: DetailEntry) => void
  onToggleToReview: (entry: DetailEntry) => void
  onRephrase: (item: Sentence) => void
}

// ความเร็วเล่นซ้ำ: ช้า = SLOW_SPEAK_RATE / ปกติ = base ที่ผู้ใช้ตั้งไว้ / เร็ว = 1.2× (ตัวคูณสัมพัทธ์กับ base — ดู lib/use-speech.ts)
const SPEEDS = [
  { value: "slow", label: "0.7×", rate: SLOW_SPEAK_RATE },
  { value: "normal", label: "1×", rate: undefined },
  { value: "fast", label: "1.2×", rate: 1.2 },
] as const

export default function EntryDetailSheet({
  entry, open, onOpenChange, tts, register, onRegisterChange, onSpeak, onEdit, onDelete, onToggleFavorite, onToggleToReview, onRephrase,
}: Props) {
  const { t } = useI18n()
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]["value"]>("normal")
  const [showOpen, setShowOpen] = useState(false)
  const [result, setResult] = useState<SpeakResult | null>(null)

  const item = entry?.item
  const text = entry ? (entry.kind === "sentence" ? entry.item.sentence : entry.item.word) : ""
  const favorite = item?.favorite ?? false
  const toReview = item?.toReview ?? false
  const thai = entry ? applyThaiRegister(entry.item.thai, register) : ""
  const rate = SPEEDS.find((s) => s.value === speed)?.rate

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="gap-0 overflow-y-auto p-0 lg:w-[620px] lg:max-w-[620px]">
        {entry && item && (
          <>
            <SheetTitle className="sr-only">{text}</SheetTitle>
            <SheetDescription className="sr-only">{t("detail.desc")}</SheetDescription>

            {/* หัว: สถานะ · ชนิด · ระดับ | โปรด · คั่นหน้า (ปุ่มปิดมากับ drawer) */}
            <div className="flex flex-wrap items-center gap-2 border-b border-border-subtle px-5 py-4 pr-14">
              <MemoryStatusBadge item={item} />
              <span className="rounded-pill border border-border-default px-2.5 py-0.5 text-caption text-text-secondary">
                {entry.kind === "sentence" ? t("common.nounSentences") : t("common.nounVocab")}
              </span>
              {item.level && (
                <span className="inline-flex items-center gap-2 text-caption text-text-secondary">
                  <DifficultyBars level={item.level} label={t("filters.levelN", { n: item.level })} />
                  {t("filters.levelN", { n: item.level })}
                </span>
              )}
              <span className="flex-1" />
              <IconButton label={favorite ? t("cards.removeFavAria") : t("cards.addFavAria")} size="sm" variant="ghost" aria-pressed={favorite} onClick={() => onToggleFavorite(entry)} icon={<StarIcon size="sm" className={cn(favorite ? "fill-feedback-warning-icon text-feedback-warning-foreground" : "text-text-secondary")} />} />
              <IconButton label={toReview ? t("cards.removeReviewAria") : t("cards.addReviewAria")} size="sm" variant="ghost" aria-pressed={toReview} onClick={() => onToggleToReview(entry)} icon={<BookmarkIcon size="sm" className={cn(toReview ? "fill-(--lang-accent-ink) text-(--lang-accent-ink)" : "text-text-secondary")} />} />
            </div>

            <div className="flex flex-1 flex-col gap-6 px-6 py-5">
              <div>
                <p className="font-display text-[1.9rem] font-normal leading-snug wrap-anywhere">{text}</p>
                {item.reading && <p className="mt-1.5 text-body-sm text-text-secondary wrap-anywhere">{item.reading}</p>}
                {entry.kind === "vocab" && entry.item.pos && (
                  <span className="mt-2 inline-block rounded-control-md bg-background-subtle px-2 py-0.5 font-mono text-caption italic text-text-secondary">{entry.item.pos}</span>
                )}
              </div>

              <section className="flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center gap-2 text-caption font-semibold text-text-secondary">
                  {t("detail.thai")}
                  <span className="flex-1" />
                  <SegmentedControl
                    aria-label={t("header.thaiRegisterLabel")}
                    size="sm"
                    pill
                    value={register}
                    onValueChange={(v) => onRegisterChange(v as ThaiRegister)}
                    options={THAI_REGISTERS.map((r) => ({ value: r, label: t(r === "male" ? "header.thaiRegisterMale" : "header.thaiRegisterFemale") }))}
                  />
                </div>
                <p className="text-body-lg leading-relaxed wrap-anywhere">{thai}</p>
                {entry.kind === "sentence" && entry.item.note && (
                  <p className="text-caption leading-relaxed text-text-secondary wrap-anywhere">{entry.item.note}</p>
                )}
                {entry.kind === "vocab" && entry.item.example && (
                  <div className="flex items-start gap-1 rounded-container-md bg-background-subtle p-3">
                    <p className="min-w-0 flex-1 text-body-sm italic wrap-anywhere">
                      {entry.item.example}
                      {entry.item.exampleThai && <span className="block not-italic text-text-secondary">{applyThaiRegister(entry.item.exampleThai, register)}</span>}
                    </p>
                    <IconButton label={t("cards.speakExampleAria", { text: entry.item.example })} size="sm" variant="ghost" icon={<Volume2Icon size="sm" />} onClick={() => onSpeak(entry.item.example, rate ? { rate } : undefined)} />
                  </div>
                )}
              </section>

              <section className="flex flex-col gap-2.5">
                <div className="flex items-center gap-2 text-caption font-semibold text-text-secondary">
                  <Volume2Icon size="sm" aria-hidden /> {t("detail.listen")}
                </div>
                <div className="flex items-center gap-3 rounded-container-md border border-border-subtle bg-background-subtle/60 p-3">
                  <button
                    type="button"
                    onClick={() => onSpeak(text, rate ? { rate } : undefined)}
                    aria-label={t("common.listen")}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-pill bg-text-primary text-text-inverse transition-opacity hover:opacity-90"
                  >
                    <Volume2Icon size="md" aria-hidden />
                  </button>
                  <span className="flex-1 text-caption text-text-secondary">{t("detail.speed")}</span>
                  <SegmentedControl
                    aria-label={t("detail.speed")}
                    size="sm"
                    pill
                    value={speed}
                    onValueChange={(v) => setSpeed(v as typeof speed)}
                    options={SPEEDS.map((s) => ({ value: s.value, label: s.label }))}
                  />
                </div>
              </section>

              <section className="flex flex-col gap-2.5">
                <div className="flex items-center gap-2 text-caption font-semibold text-text-secondary">{t("detail.practice")}</div>
                <SpeakResultContext.Provider value={setResult}>
                  <div className="flex items-center gap-3">
                    <SpeakButton target={text} lang={tts} buttonClassName="h-12 w-12" />
                    <span className="text-caption text-text-secondary">{t("speak.resultNote")}</span>
                  </div>
                </SpeakResultContext.Provider>
                {result && result.target === text && <SpeakResultPanel result={result} onDismiss={() => setResult(null)} />}
              </section>
            </div>

            {/* ท้าย: ยื่นให้ดู · พูดอีกแบบ | ลบ · แก้ไข */}
            {/* มือถือ: 2 แถวเป็นระเบียบ (ดู/พูดอีกแบบ · ลบ…แก้ไข) แทนการ wrap ปุ่มสุดท้ายตกบรรทัดเดียว; desktop: แถวเดียว */}
            <div className="sticky bottom-0 flex flex-col gap-2 border-t border-border-subtle bg-background-subtle px-5 py-3.5 lg:flex-row lg:items-center">
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="secondary" size="sm" className="gap-1.5" onClick={() => setShowOpen(true)}>
                  <PresentationIcon size="sm" aria-hidden /> {t("show.menu")}
                </Button>
                {entry.kind === "sentence" && (
                  <Button type="button" variant="secondary" size="sm" className="gap-1.5" onClick={() => onRephrase(entry.item)}>
                    <ShuffleIcon size="sm" aria-hidden /> {t("cards.rephrase")}
                  </Button>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 lg:ml-auto lg:justify-end">
                <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-label-danger-foreground" onClick={() => onDelete(entry)}>
                  <TrashIcon size="sm" aria-hidden /> {t("cards.delete")}
                </Button>
                <Button type="button" variant="secondary" size="sm" className="gap-1.5" onClick={() => onEdit(entry)}>
                  <EditIcon size="sm" aria-hidden /> {t("cards.edit")}
                </Button>
              </div>
            </div>

            <ShowPhraseDialog open={showOpen} onOpenChange={setShowOpen} text={text} reading={item.reading} thai={thai} onSpeak={onSpeak} />
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
