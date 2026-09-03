"use client"

// component "การ์ดคำศัพท์" — แสดงคำศัพท์ 1 คำพร้อม ประเภท/คำแปล/ตัวอย่าง + ปุ่ม ดาว/อ่านเสียง/พูดตาม/แก้/ลบ

import { Volume2, Pencil, Trash2, MoreVertical, Star, Bookmark, Copy, Turtle } from 'lucide-react'
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Menu, MenuTrigger, MenuContent, MenuItem } from "@/components/ui/menu"
import SpeakButton from "@/components/SpeakButton"
import { useI18n } from "@/components/I18nProvider"
import type { Vocab } from "@/lib/types"
import { cn } from "@/lib/utils"
import { toast } from "@/lib/toast"
import { useLongPress, SLOW_SPEAK_RATE } from "@/lib/use-long-press"

type VocabCardProps = {
  item: Vocab
  tts: string // รหัส BCP-47 สำหรับปุ่มอ่าน/พูดตาม
  onSpeak: (text: string, opts?: { rate?: number }) => void
  onEdit: (item: Vocab) => void
  onDelete: (id: string) => void
  onToggleFavorite: (id: string) => void
  onToggleToReview: (id: string) => void
}

export default function VocabCard({ item, tts, onSpeak, onEdit, onDelete, onToggleFavorite, onToggleToReview }: VocabCardProps) {
  const { t } = useI18n()
  const favorite = item.favorite ?? false
  const toReview = item.toReview ?? false
  const handleFav = () => onToggleFavorite(item.id)
  const handleReview = () => onToggleToReview(item.id)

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
    <Card className="relative rounded-xl border border-border/70 bg-card transition-colors hover:border-foreground/25 h-full">
      <CardContent className="p-3 flex flex-col gap-2.5">
        {/* จอแคบ: word+reading อยู่บน ปุ่มทั้งหมดอยู่ล่าง (stack) — กันปุ่ม icon 5 ตัวบีบคำจนแคบ
            desktop (md+): คง layout เดิม — คำซ้าย ปุ่มขวา */}
        <div className="flex flex-col gap-2.5 md:flex-row md:justify-between md:items-start md:gap-3">
          <div className="flex flex-col gap-0.5 min-w-0">
            <div className="flex items-baseline gap-2 min-w-0">
              <h3 className="font-display text-xl md:text-2xl font-semibold tracking-tight text-foreground wrap-anywhere min-w-0 leading-snug">{item.word}</h3>
              {/* pos เช็คก่อนแสดง — เดิม render เสมอแม้ว่าง เหลือกล่อง muted เปล่าๆ ติดคำ */}
              {item.pos && <span className="text-xs italic text-muted-foreground bg-muted px-2 py-0.5 rounded-md font-mono shrink-0">{item.pos}</span>}
            </div>
            {item.reading && (
              <span className="font-display text-xs text-muted-foreground italic">{item.reading}</span>
            )}
          </div>
          <div className="flex items-center gap-1 justify-end flex-wrap md:flex-nowrap md:items-start shrink-0">
            {/* คั่นหน้าเพื่อทบทวน — สี accent ของภาษา (ต่างจากดาวโปรดที่เป็น amber ให้แยกสอง concept ออกชัดๆ) */}
            <Button
              size="icon"
              variant="ghost"
              className="relative h-8 w-8 rounded-full"
              aria-label={toReview ? t("cards.removeReviewAria") : t("cards.addReviewAria")}
              aria-pressed={toReview}
              title={toReview ? t("cards.removeReviewAria") : t("cards.addReviewAria")}
              onClick={handleReview}
            >
              <Bookmark className={cn("h-4 w-4", toReview ? "fill-(--lang-accent-ink) text-(--lang-accent-ink)" : "text-muted-foreground")} />
            </Button>
            {/* ดาวโปรด — amber เสมอ (ตามธีม "amber = โปรด/ไฮไลต์" ใน globals.css) */}
            <Button
              size="icon"
              variant="ghost"
              className="relative h-8 w-8 rounded-full"
              aria-label={favorite ? t("cards.removeFavAria") : t("cards.addFavAria")}
              aria-pressed={favorite}
              title={favorite ? t("cards.removeFavAria") : t("cards.addFavAria")}
              onClick={handleFav}
            >
              <Star className={cn("h-4 w-4", favorite ? "fill-amber-400 text-amber-500 dark:text-amber-400" : "text-muted-foreground")} />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 rounded-full"
              title={t("cards.speakTitle", { rate: SLOW_SPEAK_RATE })}
              aria-label={t("cards.speakAria", { text: item.word })}
              onClick={() => { if (!lp.didLongPress()) onSpeak(item.word) }}
              onPointerDown={lp.onPointerDown}
              onPointerUp={lp.onPointerUp}
              onPointerLeave={lp.onPointerLeave}
            >
              <Volume2 className="h-4 w-4 text-muted-foreground" />
            </Button>
            <SpeakButton target={item.word} lang={tts} />
            {/* เมนู ⋯ ซ่อน "ฟังช้า/คัดลอก/แก้ไข/ลบ" เพื่อให้การ์ดสะอาด + กันกดลบผิด
                (scroll lock ตอนเปิด = ค่า default ของ Menu — ความไม่เด้งคุมด้วย scrollbar-gutter: stable ใน globals.css) */}
            <Menu>
              <MenuTrigger
                render={
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 rounded-full shrink-0"
                    aria-label={t("cards.moreAria")}
                  />
                }
              >
                <MoreVertical className="h-4 w-4 text-muted-foreground" />
              </MenuTrigger>
              <MenuContent>
                {/* ฟังแบบช้าเป็นรายการจริงในเมนู — เดิมรู้ได้ทางเดียวคือ gesture กดค้างที่ปุ่มลำโพง
                    ซึ่ง hover tooltip บน desktop เท่านั้น บนมือถือไม่มีทางค้นพบ */}
                <MenuItem onClick={() => onSpeak(item.word, { rate: SLOW_SPEAK_RATE })} className="text-muted-foreground">
                  <Turtle className="h-4 w-4" /> {t("cards.listenSlow", { rate: SLOW_SPEAK_RATE })}
                </MenuItem>
                <MenuItem onClick={copy} className="text-muted-foreground">
                  <Copy className="h-4 w-4" /> {t("cards.copy")}
                </MenuItem>
                <MenuItem onClick={() => onEdit(item)} className="text-muted-foreground">
                  <Pencil className="h-4 w-4" /> {t("cards.edit")}
                </MenuItem>
                <MenuItem
                  onClick={() => onDelete(item.id)}
                  className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                >
                  <Trash2 className="h-4 w-4" /> {t("cards.delete")}
                </MenuItem>
              </MenuContent>
            </Menu>
          </div>
        </div>

        {/* คำแปล + ตัวอย่าง — ข้อความลอยแบบเดียวกับการ์ดคำศัพท์ในบทความ (ArticleReader) ไม่ใช่กล่อง+หัวข้อ
            (text-translation = sepia semantic ของคำแปล แยกจาก primary ที่ใช้กับลิงก์/ปุ่ม) */}
        <div className="mt-auto">
          <p className="text-sm md:text-base text-translation wrap-anywhere">{item.thai}</p>
          {item.example && (
            <div className="mt-1 flex items-start justify-between gap-2">
              <p className="text-xs md:text-sm text-muted-foreground italic wrap-anywhere min-w-0">{item.example}</p>
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6 shrink-0"
                title={t("cards.speakExampleTitle")}
                aria-label={t("cards.speakExampleAria", { text: item.example })}
                onClick={() => onSpeak(item.example)}
              >
                <Volume2 className="h-3.5 w-3.5 text-muted-foreground" />
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
