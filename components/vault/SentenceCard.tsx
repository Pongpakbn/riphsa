"use client"

// component "การ์ดประโยค" — แสดงประโยค 1 ประโยคพร้อมคำแปล/โน้ต + ปุ่ม ดาว/อ่านเสียง/พูดตาม/แก้/ลบ
// (บทเรียน: รับค่าผ่าน props + เรียก callback กลับไปยัง parent แทนการจัดการ state เอง)

import { useState } from 'react'
import { BookmarkIcon, CopyIcon, EditIcon, MessageSquareIcon, MoreVerticalIcon, PresentationIcon, ShuffleIcon, StarIcon, TrashIcon, TurtleIcon, Volume2Icon } from "@pongpakbn/icons"
import { IconButton } from "@pongpakbn/ui"
import { Card, CardContent } from "@/components/ui/card"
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

  // [--card-spacing:3] ลด py ของ Card เหลือ 12px ให้เท่า p-3 ของ CardContent —
  // ไม่งั้น padding บน/ล่างเป็น 24+12=36px ขณะที่ซ้าย/ขวามีแค่ 12px (การ์ดอ้วนล่าง)
  return (
    // border สืบทอดจาก Card (หมึก 25%) — hover ไล่ขึ้น /40 ให้รู้ว่าการ์ดนี้โดนชี้
    <Card className="transition-colors hover:border-border-default h-full [--card-spacing:--spacing(3)]">
      <CardContent className="p-3 flex flex-col gap-2.5">
        {/* แถบไอคอนบนสุด — ปุ่มทุกอันอยู่บรรทัดเดียวชิดขวา: กลุ่มซ้าย = สถานะของการ์ด
            (ดาวโปรด amber · คั่นหน้าสี accent ของภาษา) คั่นด้วยเส้นบาง กลุ่มขวา = action ต่อข้อความ
            (ฟัง/พูดตาม/⋯) วางใน flow ไม่ลอยมุม เพื่อให้ heading ใช้ความกว้างเต็มการ์ด
            โดยไม่ต้องเว้นช่องให้ไอคอน (แถว 5 ปุ่มลอยมุมจะกินความกว้าง ~178px จากขวา) */}
        {/* card-toolbar: บนอุปกรณ์ที่ hover ได้ ไอคอนจางจนกว่าจะชี้/โฟกัสการ์ด (ดู globals.css) — การ์ดเงียบลงมาก
            ดาว/คั่นหน้าที่เปิดอยู่ (aria-pressed) ยังเห็นตลอด · จอสัมผัสเห็นครบเหมือนเดิม */}
        <div className="card-toolbar flex items-center justify-end gap-0.5">
          {/* สถานะความจำ ชิดซ้าย (mr-auto ดันไอคอนทั้งแถวไปขวาเหมือนเดิม) */}
          <MemoryStatusBadge item={item} className="card-keep mr-auto pl-1" />
          {/* ดาวโปรด — amber เสมอ (ตามธีม "amber = โปรด/ไฮไลต์" ใน globals.css) */}
          <IconButton label={favorite ? t("cards.removeFavAria") : t("cards.addFavAria")} size="sm" variant="ghost" icon={<StarIcon size="sm" className={cn(favorite ? "fill-feedback-warning-icon text-feedback-warning-foreground" : "text-text-secondary")} />} aria-pressed={favorite} onClick={handleFav} />
          {/* คั่นหน้าเพื่อทบทวน — สี accent ของภาษา (ต่างจากดาวโปรดที่เป็น amber ให้แยกสอง concept ออกชัดๆ) */}
          <IconButton label={toReview ? t("cards.removeReviewAria") : t("cards.addReviewAria")} size="sm" variant="ghost" icon={<BookmarkIcon size="sm" className={cn(toReview ? "fill-(--lang-accent-ink) text-(--lang-accent-ink)" : "text-text-secondary")} />} aria-pressed={toReview} onClick={handleReview} />
          <span aria-hidden className="mx-0.5 h-4 w-px bg-border-subtle" />
          <IconButton label={t("cards.speakAria", { text: item.sentence })} size="sm" variant="ghost" icon={<Volume2Icon size="sm" className="text-text-secondary" />} onClick={() => { if (!lp.didLongPress()) onSpeak(item.sentence) }} onPointerDown={lp.onPointerDown} onPointerUp={lp.onPointerUp} onPointerLeave={lp.onPointerLeave} />
          {/* ปุ่มพูดตาม: กดแล้วใช้ไมโครโฟนจับเสียงแล้วเทียบกับประโยคนี้ */}
          <SpeakButton target={item.sentence} lang={tts} />
          {/* เมนู ⋯ ซ่อน "ฟังช้า/คัดลอก/แก้ไข/ลบ" เพื่อให้การ์ดสะอาด + กันกดลบผิด
              (scroll lock ตอนเปิด = ค่า default ของ Menu — ความไม่เด้งคุมด้วย scrollbar-gutter: stable ใน globals.css) */}
          <Menu>
            <MenuTrigger asChild>
              <IconButton label={t("cards.moreAria")} size="sm" variant="ghost" icon={<MoreVerticalIcon size="sm" className="text-text-secondary" />} />
            </MenuTrigger>
            <MenuContent>
              {/* ฟังแบบช้าเป็นรายการจริงในเมนู — เดิมรู้ได้ทางเดียวคือ gesture กดค้างที่ปุ่มลำโพง
                  ซึ่ง hover tooltip บน desktop เท่านั้น บนมือถือไม่มีทางค้นพบ */}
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

        <div className="flex flex-col gap-1.5 min-w-0">
          <h3 className="font-display text-heading-sm md:text-heading-lg font-semibold tracking-tight text-text-primary wrap-anywhere leading-snug">
            {item.sentence}
          </h3>
          {item.reading && (
            <p className="font-display text-body-sm text-text-secondary italic">{item.reading}</p>
          )}
        </div>

        {/* คำแปลไทย — ข้อความลอยแบบเดียวกับ VocabCard/การ์ดในบทความ ให้การ์ดทั้งคลังเป็นชุดเดียวกัน
            (text-text-secondary = sepia semantic ของคำแปล แยกจาก primary ที่ใช้กับลิงก์/ปุ่ม) */}
        <div className="mt-auto">
          <p className="text-body-sm md:text-body-md text-text-secondary wrap-anywhere">{applyThaiRegister(item.thai, register)}</p>
          {/* โน้ตแกรมม่า = คำอธิบายประกอบ (มีทุกการ์ด ยาวได้ถึง ~160 ตัวอักษร) จัดเป็น marginalia:
              แถบซ้าย + พื้น muted บางๆ + ไอคอน ให้เห็นทันทีว่าเป็นเมตา ไม่ใช่คำแปลบรรทัดต่อไป
              (โทนกลางเท่านั้น — amber สงวนไว้ให้โปรด, accent ของภาษาสงวนไว้ให้คั่นทบทวน;
              คง canonical register เพราะโน้ตอาจอธิบายเรื่อง ครับ/ค่ะ เอง) */}
          {item.note && (
            <div className="mt-1 flex items-start gap-1.5 border-t border-border-subtle pt-2">
              <MessageSquareIcon size="sm" aria-hidden className="mt-0.5 shrink-0 text-text-secondary/70" />
              <p className="min-w-0 text-[13px] leading-relaxed text-text-secondary wrap-anywhere">{item.note}</p>
            </div>
          )}
        </div>
      </CardContent>
      <ShowPhraseDialog
        open={showOpen}
        onOpenChange={setShowOpen}
        text={item.sentence}
        reading={item.reading}
        thai={applyThaiRegister(item.thai, register)}
        onSpeak={onSpeak}
      />
    </Card>
  )
}
