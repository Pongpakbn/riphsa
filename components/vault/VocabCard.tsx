"use client"

// แถวคำศัพท์ในคลัง (ตาม mockup) — โครงเดียวกับ SentenceCard: ดาว · คำ+ชนิดคำ+คำอ่าน+คำแปล+ตัวอย่าง · ป้ายสถานะ · ระดับ · ปุ่มต่างๆ
// ชื่อไฟล์/props คงเดิม (เดิมเป็นการ์ด) — พฤติกรรมทุกปุ่มเหมือนเดิม

import { BookmarkIcon, CopyIcon, EditIcon, MoreVerticalIcon, StarIcon, TrashIcon, TurtleIcon, Volume2Icon } from "@pongpakbn/icons"
import { IconButton } from "@pongpakbn/ui"
import { Menu, MenuTrigger, MenuContent, MenuItem } from "@/components/ui/menu"
import SpeakButton from "@/components/speak/SpeakButton"
import { useI18n } from "@/components/shared/I18nProvider"
import type { Vocab } from "@/lib/types"
import type { ThaiRegister } from "@/lib/thai-register"
import { applyThaiRegister } from "@/lib/thai-register"
import { cn } from "@/lib/utils"
import { toast } from "@/lib/toast"
import { useLongPress, SLOW_SPEAK_RATE } from "@/lib/use-long-press"
import MemoryStatusBadge from "@/components/vault/MemoryStatusBadge"
import DifficultyBars from "@/components/vault/DifficultyBars"

type VocabCardProps = {
  item: Vocab
  tts: string // รหัส BCP-47 สำหรับปุ่มอ่าน/พูดตาม
  register: ThaiRegister // รูปผู้พูดของคำแปลไทย (แปลงตอนแสดงผลเท่านั้น)
  onSpeak: (text: string, opts?: { rate?: number }) => void
  onEdit: (item: Vocab) => void
  onDelete: (id: string) => void
  onToggleFavorite: (id: string) => void
  onToggleToReview: (id: string) => void
  onOpen?: (item: Vocab) => void // เปิดแผงรายละเอียด
}

export default function VocabCard({ item, tts, register, onSpeak, onEdit, onDelete, onToggleFavorite, onToggleToReview, onOpen }: VocabCardProps) {
  const { t } = useI18n()
  const favorite = item.favorite ?? false
  const toReview = item.toReview ?? false

  // อ่านออกเสียง: กดปกติ = เสียงปกติ, กดค้าง = ช้า SLOW_SPEAK_RATE
  const lp = useLongPress(() => onSpeak(item.word, { rate: SLOW_SPEAK_RATE }))

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(item.word)
      toast(t("toasts.copyVocab"))
    } catch {
      toast(t("toasts.copyFail"), { tone: "error" })
    }
  }

  return (
    <div className="group grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2 gap-y-1 border-b border-border-subtle px-3 py-3.5 transition-colors last:border-b-0 hover:bg-background-subtle/50 @2xl:grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] @2xl:items-center @2xl:gap-x-4 @2xl:px-4">
      <IconButton label={favorite ? t("cards.removeFavAria") : t("cards.addFavAria")} size="sm" variant="ghost" icon={<StarIcon size="sm" className={cn(favorite ? "fill-feedback-warning-icon text-feedback-warning-foreground" : "text-text-secondary")} />} aria-pressed={favorite} onClick={() => onToggleFavorite(item.id)} />

      <div className="min-w-0">
        <div className="flex min-w-0 items-baseline gap-2">
          <h3 className="font-display text-heading-sm font-medium leading-snug tracking-tight text-text-primary wrap-anywhere min-w-0 md:text-heading-md">
            {onOpen ? (
              <button type="button" onClick={() => onOpen(item)} title={t("cards.open")} className="cursor-pointer text-left hover:underline decoration-border-default underline-offset-4">{item.word}</button>
            ) : item.word}
          </h3>
          {/* pos เช็คก่อนแสดง — เดิม render เสมอแม้ว่าง เหลือกล่อง muted เปล่าๆ ติดคำ */}
          {item.pos && <span className="shrink-0 rounded-control-md bg-background-subtle px-2 py-0.5 font-mono text-caption italic text-text-secondary">{item.pos}</span>}
        </div>
        {item.reading && <p className="font-display text-caption text-text-secondary italic wrap-anywhere">{item.reading}</p>}
        <p className="mt-1 text-body-sm text-text-primary wrap-anywhere">{applyThaiRegister(item.thai, register)}</p>
        {item.example && (
          <div className="mt-1 flex items-start gap-1">
            <p className="min-w-0 text-caption italic text-text-secondary wrap-anywhere">
              {item.example}
              {/* คำแปลไทยของประโยคตัวอย่าง — บรรทัดถัดไปเมื่อมี (รูปแบบเดียวกับ keyVocab ใน ArticleReader) */}
              {item.exampleThai && <span className="block not-italic">{applyThaiRegister(item.exampleThai, register)}</span>}
            </p>
            <IconButton label={t("cards.speakExampleAria", { text: item.example })} size="sm" variant="ghost" icon={<Volume2Icon size="sm" className="text-text-secondary" />} onClick={() => onSpeak(item.example)} />
          </div>
        )}
        <MemoryStatusBadge item={item} className="mt-2 @2xl:hidden" />
      </div>

      <div className="hidden @2xl:block"><MemoryStatusBadge item={item} /></div>
      <DifficultyBars level={item.level} label={item.level ? t("filters.levelN", { n: item.level }) : ""} className="hidden @2xl:inline-flex" />

      <div className="card-toolbar col-span-full flex items-center justify-end gap-0.5 @2xl:col-span-1">
        <IconButton label={t("cards.speakAria", { text: item.word })} size="sm" variant="ghost" icon={<Volume2Icon size="sm" className="text-text-secondary" />} onClick={() => { if (!lp.didLongPress()) onSpeak(item.word) }} onPointerDown={lp.onPointerDown} onPointerUp={lp.onPointerUp} onPointerLeave={lp.onPointerLeave} />
        <SpeakButton target={item.word} lang={tts} />
        <IconButton label={toReview ? t("cards.removeReviewAria") : t("cards.addReviewAria")} size="sm" variant="ghost" className="card-keep" icon={<BookmarkIcon size="sm" className={cn(toReview ? "fill-(--lang-accent-ink) text-(--lang-accent-ink)" : "text-text-secondary")} />} aria-pressed={toReview} onClick={() => onToggleToReview(item.id)} />
        <Menu>
          <MenuTrigger asChild>
            <IconButton label={t("cards.moreAria")} size="sm" variant="ghost" icon={<MoreVerticalIcon size="sm" className="text-text-secondary" />} />
          </MenuTrigger>
          <MenuContent>
            <MenuItem onClick={() => onSpeak(item.word, { rate: SLOW_SPEAK_RATE })} icon={<TurtleIcon />}>{t("cards.listenSlow")}</MenuItem>
            <MenuItem onClick={copy} icon={<CopyIcon />}>{t("cards.copy")}</MenuItem>
            <MenuItem onClick={() => onEdit(item)} icon={<EditIcon />}>{t("cards.edit")}</MenuItem>
            <MenuItem onClick={() => onDelete(item.id)} destructive icon={<TrashIcon />}>{t("cards.delete")}</MenuItem>
          </MenuContent>
        </Menu>
      </div>
    </div>
  )
}
