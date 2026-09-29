"use client"

// component "การ์ดประโยค" — แสดงประโยค 1 ประโยคพร้อมคำแปล/โน้ต + ปุ่ม ดาว/อ่านเสียง/พูดตาม/แก้/ลบ
// (บทเรียน: รับค่าผ่าน props + เรียก callback กลับไปยัง parent แทนการจัดการ state เอง)

import { Volume2, Pencil, Trash2, MoreVertical, Star, Bookmark, Copy, Shuffle, Turtle, MessageSquare } from 'lucide-react'
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Menu, MenuTrigger, MenuContent, MenuItem } from "@/components/ui/menu"
import SpeakButton from "@/components/speak/SpeakButton"
import { useI18n } from "@/components/shared/I18nProvider"
import type { Sentence } from "@/lib/types"
import type { ThaiRegister } from "@/lib/thai-register"
import { applyThaiRegister } from "@/lib/thai-register"
import { cn } from "@/lib/utils"
import { toast } from "@/lib/toast"
import { useLongPress, SLOW_SPEAK_RATE } from "@/lib/use-long-press"

type SentenceCardProps = {
  item: Sentence
  tts: string // รหัส BCP-47 สำหรับปุ่มอ่าน/พูดตาม
  register: ThaiRegister // รูปผู้พูดของคำแปลไทย (แปลงตอนแสดงผล — โน้ตเหลือรูป canonical เพราะอาจอธิบายเรื่อง ครับ/ค่ะ เอง)
  onSpeak: (text: string, opts?: { rate?: number }) => void
  onEdit: (item: Sentence) => void
  onDelete: (id: string) => void
  onToggleFavorite: (id: string) => void
  onToggleToReview: (id: string) => void
  onRephrase?: (item: Sentence) => void // เปิด dialog "พูดอีกแบบ" (Gemini)
}

export default function SentenceCard({ item, tts, register, onSpeak, onEdit, onDelete, onToggleFavorite, onToggleToReview, onRephrase }: SentenceCardProps) {
  const { t } = useI18n()
  const favorite = item.favorite ?? false
  const toReview = item.toReview ?? false
  const handleFav = () => onToggleFavorite(item.id)
  const handleReview = () => onToggleToReview(item.id)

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

  // [--card-spacing:3] ลด py ของ Card เหลือ 12px ให้เท่า p-3 ของ CardContent —
  // ไม่งั้น padding บน/ล่างเป็น 24+12=36px ขณะที่ซ้าย/ขวามีแค่ 12px (การ์ดอ้วนล่าง)
  return (
    // border สืบทอดจาก Card (หมึก 25%) — hover ไล่ขึ้น /40 ให้รู้ว่าการ์ดนี้โดนชี้
    <Card className="rounded-xl bg-card transition-colors hover:border-foreground/40 dark:hover:border-white/25 h-full [--card-spacing:--spacing(3)]">
      <CardContent className="p-3 flex flex-col gap-2.5">
        {/* แถบไอคอนบนสุด — ปุ่มทุกอันอยู่บรรทัดเดียวชิดขวา: กลุ่มซ้าย = สถานะของการ์ด
            (ดาวโปรด amber · คั่นหน้าสี accent ของภาษา) คั่นด้วยเส้นบาง กลุ่มขวา = action ต่อข้อความ
            (ฟัง/พูดตาม/⋯) วางใน flow ไม่ลอยมุม เพื่อให้ heading ใช้ความกว้างเต็มการ์ด
            โดยไม่ต้องเว้นช่องให้ไอคอน (แถว 5 ปุ่มลอยมุมจะกินความกว้าง ~178px จากขวา) */}
        <div className="flex items-center justify-end gap-0.5">
          {/* ดาวโปรด — amber เสมอ (ตามธีม "amber = โปรด/ไฮไลต์" ใน globals.css) */}
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 rounded-full"
            aria-label={favorite ? t("cards.removeFavAria") : t("cards.addFavAria")}
            aria-pressed={favorite}
            title={favorite ? t("cards.removeFavAria") : t("cards.addFavAria")}
            onClick={handleFav}
          >
            <Star className={cn("h-4 w-4", favorite ? "fill-amber-400 text-amber-500 dark:text-amber-400" : "text-muted-foreground")} />
          </Button>
          {/* คั่นหน้าเพื่อทบทวน — สี accent ของภาษา (ต่างจากดาวโปรดที่เป็น amber ให้แยกสอง concept ออกชัดๆ) */}
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 rounded-full"
            aria-label={toReview ? t("cards.removeReviewAria") : t("cards.addReviewAria")}
            aria-pressed={toReview}
            title={toReview ? t("cards.removeReviewAria") : t("cards.addReviewAria")}
            onClick={handleReview}
          >
            <Bookmark className={cn("h-4 w-4", toReview ? "fill-(--lang-accent-ink) text-(--lang-accent-ink)" : "text-muted-foreground")} />
          </Button>
          <span aria-hidden className="mx-0.5 h-4 w-px bg-border" />
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 rounded-full shrink-0"
            title={t("cards.speakTitle")}
            aria-label={t("cards.speakAria", { text: item.sentence })}
            onClick={() => { if (!lp.didLongPress()) onSpeak(item.sentence) }}
            onPointerDown={lp.onPointerDown}
            onPointerUp={lp.onPointerUp}
            onPointerLeave={lp.onPointerLeave}
          >
            <Volume2 className="h-4 w-4 text-muted-foreground" />
          </Button>
          {/* ปุ่มพูดตาม: กดแล้วใช้ไมโครโฟนจับเสียงแล้วเทียบกับประโยคนี้ */}
          <SpeakButton target={item.sentence} lang={tts} />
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
              <MenuItem onClick={() => onSpeak(item.sentence, { rate: SLOW_SPEAK_RATE })} className="text-muted-foreground">
                <Turtle className="h-4 w-4" /> {t("cards.listenSlow")}
              </MenuItem>
              <MenuItem onClick={copy} className="text-muted-foreground">
                <Copy className="h-4 w-4" /> {t("cards.copy")}
              </MenuItem>
              {onRephrase && (
                <MenuItem onClick={() => onRephrase(item)} className="text-muted-foreground">
                  <Shuffle className="h-4 w-4" /> {t("cards.rephrase")}
                </MenuItem>
              )}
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

        <div className="flex flex-col gap-1.5 min-w-0">
          <h3 className="font-display text-lg md:text-2xl font-semibold tracking-tight text-foreground wrap-anywhere leading-snug">
            {item.sentence}
          </h3>
          {item.reading && (
            <p className="font-display text-sm text-muted-foreground italic">{item.reading}</p>
          )}
        </div>

        {/* คำแปลไทย — ข้อความลอยแบบเดียวกับ VocabCard/การ์ดในบทความ ให้การ์ดทั้งคลังเป็นชุดเดียวกัน
            (text-translation = sepia semantic ของคำแปล แยกจาก primary ที่ใช้กับลิงก์/ปุ่ม) */}
        <div className="mt-auto">
          <p className="text-sm md:text-base text-translation wrap-anywhere">{applyThaiRegister(item.thai, register)}</p>
          {/* โน้ตแกรมม่า = คำอธิบายประกอบ (มีทุกการ์ด ยาวได้ถึง ~160 ตัวอักษร) จัดเป็น marginalia:
              แถบซ้าย + พื้น muted บางๆ + ไอคอน ให้เห็นทันทีว่าเป็นเมตา ไม่ใช่คำแปลบรรทัดต่อไป
              (โทนกลางเท่านั้น — amber สงวนไว้ให้โปรด, accent ของภาษาสงวนไว้ให้คั่นทบทวน;
              คง canonical register เพราะโน้ตอาจอธิบายเรื่อง ครับ/ค่ะ เอง) */}
          {item.note && (
            <div className="mt-2 flex items-start gap-2 rounded-r-lg border-l-2 border-foreground/25 dark:border-white/15 bg-muted/40 py-2 pr-3 pl-2.5 dark:bg-muted/60">
              <MessageSquare aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <p className="min-w-0 text-[13px] leading-relaxed text-muted-foreground wrap-anywhere md:text-sm">{item.note}</p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
