"use client"

// แถวประโยคในคลัง (ตาม mockup "คลัง: มุมมองรายการ") — ดาว · ประโยค+คำอ่าน+คำแปล · ป้ายสถานะ · ระดับ · ปุ่มฟัง/พูดตาม/คั่นหน้า/⋯
// ชื่อไฟล์/props คงเดิมเพื่อให้ RiPhSaApp ไม่ต้องเปลี่ยน (เดิมเป็นการ์ด) — พฤติกรรมทุกปุ่มเหมือนเดิม
// (บทเรียน: รับค่าผ่าน props + เรียก callback กลับไปยัง parent แทนการจัดการ state เอง)

import { useState } from 'react'
import { BookmarkIcon, CopyIcon, EditIcon, MessageSquareIcon, MoreVerticalIcon, PresentationIcon, ShuffleIcon, StarIcon, TrashIcon, TurtleIcon, Volume2Icon } from "@pongpakbn/icons"
import { IconButton } from "@pongpakbn/ui"
import { Menu, MenuTrigger, MenuContent, MenuItem } from "@/components/ui/menu"
import ShowPhraseDialog from "@/components/shared/ShowPhraseDialog"
import SpeakButton from "@/components/speak/SpeakButton"
import { useI18n } from "@/components/shared/I18nProvider"
import type { Sentence } from "@/lib/types"
import type { ThaiRegister } from "@/lib/thai-register"
import { applyThaiRegister } from "@/lib/thai-register"
import { cn } from "@/lib/utils"
import { toast } from "@/lib/toast"
import { useLongPress, SLOW_SPEAK_RATE } from "@/lib/use-long-press"
import MemoryStatusBadge from "@/components/vault/MemoryStatusBadge"
import DifficultyBars from "@/components/vault/DifficultyBars"

type SentenceCardProps = {
  item: Sentence
  tts: string // รหัส BCP-47 สำหรับปุ่มอ่าน/พูดตาม
  register: ThaiRegister // รูปผู้พูดของคำแปลไทย (แปลงตอนแสดงผล — โน้ตเหลือรูป canonical เพราะอาจอธิบายเรื่อง ครับ/ค่ะ เอง)
  onSpeak: (text: string, opts?: { rate?: number }) => void
  onEdit: (item: Sentence) => void
  onDelete: (id: string) => void
  onToggleFavorite: (id: string) => void
  onToggleToReview: (id: string) => void
  onOpen?: (item: Sentence) => void // เปิดแผงรายละเอียด
  onRephrase?: (item: Sentence) => void // เปิด dialog "พูดอีกแบบ" (Gemini)
}

export default function SentenceCard({ item, tts, register, onSpeak, onEdit, onDelete, onToggleFavorite, onToggleToReview, onOpen, onRephrase }: SentenceCardProps) {
  const { t } = useI18n()
  const favorite = item.favorite ?? false
  const toReview = item.toReview ?? false
  // โหมด "ยื่นให้คู่สนทนาดู" (เต็มจอ)
  const [showOpen, setShowOpen] = useState(false)

  // อ่านออกเสียง: กดปกติ = เสียงปกติ, กดค้าง = ช้า SLOW_SPEAK_RATE (ได้ยินการออกเสียงชัดขึ้น)
  const lp = useLongPress(() => onSpeak(item.sentence, { rate: SLOW_SPEAK_RATE }))

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(item.sentence)
      toast(t("toasts.copySentence"))
    } catch {
      toast(t("toasts.copyFail"), { tone: "error" })
    }
  }

  return (
    <div className="group grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2 gap-y-1 border-border-subtle not-last:border-b px-3 py-3.5 transition-colors hover:bg-background-subtle/50 @2xl:grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] @2xl:items-center @2xl:gap-x-4 @2xl:px-4">
      {/* ดาวโปรด — amber เสมอ (ตามธีม "amber = โปรด/ไฮไลต์" ใน globals.css) */}
      <IconButton label={favorite ? t("cards.removeFavAria") : t("cards.addFavAria")} size="sm" variant="ghost" icon={<StarIcon size="sm" className={cn(favorite ? "fill-feedback-warning-icon text-feedback-warning-foreground" : "text-text-secondary")} />} aria-pressed={favorite} onClick={() => onToggleFavorite(item.id)} />

      <div className="min-w-0">
        <h3 className="font-display text-heading-sm font-medium leading-snug tracking-tight text-text-primary wrap-anywhere md:text-heading-md">
          {onOpen ? (
            <button type="button" onClick={() => onOpen(item)} title={t("cards.open")} className="cursor-pointer text-left hover:underline decoration-border-default underline-offset-4">{item.sentence}</button>
          ) : item.sentence}
        </h3>
        {item.reading && <p className="font-display text-caption text-text-secondary italic wrap-anywhere">{item.reading}</p>}
        <p className="mt-1 text-body-sm text-text-primary wrap-anywhere">{applyThaiRegister(item.thai, register)}</p>
        {/* โน้ตแกรมม่า = เมตาประกอบ — ไอคอน + ข้อความเล็ก แยกจากคำแปล (โทนกลาง; amber/accent สงวนไว้ให้โปรด/คั่นทบทวน) */}
        {item.note && (
          <p className="mt-1 flex items-start gap-1.5 text-caption leading-relaxed text-text-secondary wrap-anywhere">
            <MessageSquareIcon size="sm" aria-hidden className="mt-0.5 shrink-0 text-text-secondary" />
            <span className="min-w-0">{item.note}</span>
          </p>
        )}
        <MemoryStatusBadge item={item} className="mt-2 @2xl:hidden" />
      </div>

      <div className="hidden @2xl:block"><MemoryStatusBadge item={item} /></div>
      <DifficultyBars level={item.level} label={item.level ? t("filters.levelN", { n: item.level }) : ""} className="hidden @2xl:inline-flex" />

      {/* action ต่อข้อความ — card-toolbar: อุปกรณ์ที่ hover ได้ ไอคอนจางจนกว่าจะชี้/โฟกัสแถว (ดู globals.css); คั่นหน้าที่เปิดอยู่ยังเห็นตลอด */}
      <div className="card-toolbar col-span-full flex items-center justify-end gap-0.5 @2xl:col-span-1">
        <IconButton label={t("cards.speakAria", { text: item.sentence })} size="sm" variant="ghost" icon={<Volume2Icon size="sm" className="text-text-secondary" />} onClick={() => { if (!lp.didLongPress()) onSpeak(item.sentence) }} onPointerDown={lp.onPointerDown} onPointerUp={lp.onPointerUp} onPointerLeave={lp.onPointerLeave} />
        {/* ปุ่มพูดตาม: กดแล้วใช้ไมโครโฟนจับเสียงแล้วเทียบกับประโยคนี้ */}
        <SpeakButton target={item.sentence} lang={tts} />
        {/* คั่นหน้าเพื่อทบทวน — สี accent ของภาษา (ต่างจากดาวโปรดที่เป็น amber) */}
        <IconButton label={toReview ? t("cards.removeReviewAria") : t("cards.addReviewAria")} size="sm" variant="ghost" className="card-keep" icon={<BookmarkIcon size="sm" className={cn(toReview ? "fill-(--lang-accent-ink) text-(--lang-accent-ink)" : "text-text-secondary")} />} aria-pressed={toReview} onClick={() => onToggleToReview(item.id)} />
        <Menu>
          <MenuTrigger asChild>
            <IconButton label={t("cards.moreAria")} size="sm" variant="ghost" icon={<MoreVerticalIcon size="sm" className="text-text-secondary" />} />
          </MenuTrigger>
          <MenuContent>
            <MenuItem onClick={() => setShowOpen(true)} icon={<PresentationIcon />}>{t("show.menu")}</MenuItem>
            <MenuItem onClick={() => onSpeak(item.sentence, { rate: SLOW_SPEAK_RATE })} icon={<TurtleIcon />}>{t("cards.listenSlow")}</MenuItem>
            <MenuItem onClick={copy} icon={<CopyIcon />}>{t("cards.copy")}</MenuItem>
            {onRephrase && (
              <MenuItem onClick={() => onRephrase(item)} icon={<ShuffleIcon />}>{t("cards.rephrase")}</MenuItem>
            )}
            <MenuItem onClick={() => onEdit(item)} icon={<EditIcon />}>{t("cards.edit")}</MenuItem>
            <MenuItem onClick={() => onDelete(item.id)} destructive icon={<TrashIcon />}>{t("cards.delete")}</MenuItem>
          </MenuContent>
        </Menu>
      </div>

      <ShowPhraseDialog
        open={showOpen}
        onOpenChange={setShowOpen}
        text={item.sentence}
        reading={item.reading}
        thai={applyThaiRegister(item.thai, register)}
        onSpeak={onSpeak}
      />
    </div>
  )
}
