"use client"

// component "การ์ดประโยค" — แสดงประโยค 1 ประโยคพร้อมคำแปล/โน้ต/แท็ก + ปุ่ม ดาว/อ่านเสียง/พูดตาม/แก้/ลบ
// (บทเรียน: รับค่าผ่าน props + เรียก callback กลับไปยัง parent แทนการจัดการ state เอง)

import { Volume2, Pencil, Trash2, MoreVertical, Star, Bookmark, Copy, Shuffle } from 'lucide-react'
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Menu, MenuTrigger, MenuContent, MenuItem } from "@/components/ui/menu"
import SpeakButton from "@/components/SpeakButton"
import { visibleTags } from "@/lib/collections"
import type { Sentence } from "@/lib/types"
import { cn } from "@/lib/utils"
import { toast } from "@/lib/toast"
import { useLongPress, SLOW_SPEAK_RATE } from "@/lib/use-long-press"

type SentenceCardProps = {
  item: Sentence
  scenarioLabel?: string // label ของสถานการณ์ (ถ้า undefined = ไม่แสดง badge)
  tts: string // รหัส BCP-47 สำหรับปุ่มอ่าน/พูดตาม
  onSpeak: (text: string, opts?: { rate?: number }) => void
  onEdit: (item: Sentence) => void
  onDelete: (id: string) => void
  onPickCategory: (category: string) => void
  onToggleFavorite: (id: string) => void
  onToggleToReview: (id: string) => void
  onTagClick?: (tag: string) => void
  onRephrase?: (item: Sentence) => void // เปิด dialog "พูดอีกแบบ" (Gemini)
}

export default function SentenceCard({ item, scenarioLabel, tts, onSpeak, onEdit, onDelete, onPickCategory, onToggleFavorite, onToggleToReview, onTagClick, onRephrase }: SentenceCardProps) {
  const favorite = item.favorite ?? false
  const toReview = item.toReview ?? false
  const tags = visibleTags(item.tags)
  const handleFav = () => onToggleFavorite(item.id)
  const handleReview = () => onToggleToReview(item.id)

  // อ่านออกเสียง: กดปกติ = เสียงปกติ, กดค้าง = ช้า SLOW_SPEAK_RATE (ได้ยินการออกเสียงชัดขึ้น)
  const lp = useLongPress(() => onSpeak(item.sentence, { rate: SLOW_SPEAK_RATE }))

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(item.sentence)
      toast("คัดลอกประโยคแล้ว")
    } catch {
      toast("คัดลอกไม่สำเร็จ", { tone: "error" })
    }
  }

  return (
    <Card className="relative rounded-md border border-border/70 bg-card transition-colors hover:border-foreground/25 h-full">
      <CardContent className="p-3 flex flex-col gap-2.5">
        {/* จอแคบ: เนื้อหาอยู่บน ปุ่มทั้งหมดอยู่ล่าง (stack) — กันปุ่ม icon 5 ตัวบีบประโยคจนแคบ
            desktop (md+): คง layout เดิม — เนื้อหาซ้าย ปุ่มขวาบน */}
        <div className="flex flex-col gap-2.5 md:flex-row md:justify-between md:items-start md:gap-3">
          <div className="flex flex-col gap-1.5 min-w-0">
            <h3 className="font-display text-lg md:text-2xl font-semibold tracking-tight text-foreground wrap-break-word leading-snug">
              {item.sentence}
            </h3>
            {item.reading && (
              <p className="font-display text-sm text-muted-foreground italic">{item.reading}</p>
            )}
            {(scenarioLabel || tags.length > 0) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {scenarioLabel && (
                  <button
                    type="button"
                    onClick={() => onPickCategory(item.category)}
                    className="w-fit text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                  >
                    {scenarioLabel}
                  </button>
                )}
                {tags.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onTagClick?.(t)}
                    className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-muted text-muted-foreground hover:bg-muted/70 transition-colors"
                  >
                    #{t}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center gap-1 justify-end flex-wrap md:items-start md:flex-nowrap shrink-0">
            {/* คั่นหน้าเพื่อทบทวน */}
            <Button
              size="icon"
              variant="ghost"
              className="relative h-8 w-8 rounded-full shrink-0"
              aria-label={toReview ? "เอาออกจากคำที่จะทบทวน" : "ส่งไปคำที่จะทบทวน"}
              aria-pressed={toReview}
              onClick={handleReview}
            >
              <Bookmark className={cn("h-4 w-4", toReview ? "fill-(--lang-accent-ink) text-(--lang-accent-ink)" : "text-muted-foreground")} />
            </Button>
            {/* ดาวโปรด */}
            <Button
              size="icon"
              variant="ghost"
              className="relative h-8 w-8 rounded-full shrink-0"
              aria-label={favorite ? "เอาออกจากรายการโปรด" : "ตั้งเป็นรายการโปรด"}
              aria-pressed={favorite}
              onClick={handleFav}
            >
              <Star className={cn("h-4 w-4", favorite ? "fill-(--lang-accent-ink) text-(--lang-accent-ink)" : "text-muted-foreground")} />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 rounded-full shrink-0"
              title="อ่านออกเสียง (กดค้าง = ช้า 0.7×)"
              aria-label={`อ่านออกเสียง: ${item.sentence}`}
              onClick={() => { if (!lp.didLongPress()) onSpeak(item.sentence) }}
              onPointerDown={lp.onPointerDown}
              onPointerUp={lp.onPointerUp}
              onPointerLeave={lp.onPointerLeave}
            >
              <Volume2 className="h-4 w-4 text-muted-foreground" />
            </Button>
            {/* ปุ่มพูดตาม: กดแล้วใช้ไมโครโฟนจับเสียงแล้วเทียบกับประโยคนี้ */}
            <SpeakButton target={item.sentence} lang={tts} />
            {/* เมนู ⋯ ซ่อน "คัดลอก/แก้ไข/ลบ" เพื่อให้การ์ดสะอาด + กันกดลบผิด */}
            <Menu>
              <MenuTrigger
                render={
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 rounded-full shrink-0"
                    aria-label="ตัวเลือกเพิ่มเติม"
                  />
                }
              >
                <MoreVertical className="h-4 w-4 text-muted-foreground" />
              </MenuTrigger>
              <MenuContent>
                <MenuItem onClick={copy} className="text-muted-foreground">
                  <Copy className="h-4 w-4" /> คัดลอก
                </MenuItem>
                {onRephrase && (
                  <MenuItem onClick={() => onRephrase(item)} className="text-muted-foreground">
                    <Shuffle className="h-4 w-4" /> พูดอีกแบบ
                  </MenuItem>
                )}
                <MenuItem onClick={() => onEdit(item)} className="text-muted-foreground">
                  <Pencil className="h-4 w-4" /> แก้ไข
                </MenuItem>
                <MenuItem
                  onClick={() => onDelete(item.id)}
                  className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                >
                  <Trash2 className="h-4 w-4" /> ลบ
                </MenuItem>
              </MenuContent>
            </Menu>
          </div>
        </div>

        {/* คำแปลไทย */}
        <div className="mt-auto">
          <div className="bg-muted/50 p-2.5 rounded-xl border border-border/30">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-0.5">แปล</p>
            <p className="text-sm md:text-base font-semibold text-foreground">{item.thai}</p>
          </div>
          {item.note && (
            <div className="mt-1.5 p-2 rounded-lg bg-background/40 border border-border/20">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-0.5">โน้ต</p>
              <p className="text-xs text-foreground/80 leading-relaxed">{item.note}</p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
