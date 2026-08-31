"use client"

// component "การ์ดคำศัพท์" — แสดงคำศัพท์ 1 คำพร้อม ประเภท/คำแปล/ตัวอย่าง/แท็ก + ปุ่ม ดาว/อ่านเสียง/พูดตาม/แก้/ลบ

import { Volume2, Pencil, Trash2, MoreVertical, Star, Bookmark, Copy } from 'lucide-react'
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Menu, MenuTrigger, MenuContent, MenuItem } from "@/components/ui/menu"
import SpeakButton from "@/components/SpeakButton"
import { visibleTags } from "@/lib/collections"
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
  onTagClick?: (tag: string) => void
}

export default function VocabCard({ item, tts, onSpeak, onEdit, onDelete, onToggleFavorite, onToggleToReview, onTagClick }: VocabCardProps) {
  const favorite = item.favorite ?? false
  const toReview = item.toReview ?? false
  const tags = visibleTags(item.tags)
  const handleFav = () => onToggleFavorite(item.id)
  const handleReview = () => onToggleToReview(item.id)

  // อ่านออกเสียง: กดปกติ = เสียงปกติ, กดค้าง = ช้า SLOW_SPEAK_RATE
  const lp = useLongPress(() => onSpeak(item.word, { rate: SLOW_SPEAK_RATE }))

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(item.word)
      toast("คัดลอกคำศัพท์แล้ว")
    } catch {
      toast("คัดลอกไม่สำเร็จ", { tone: "error" })
    }
  }

  return (
    <Card className="relative rounded-md border border-border/70 bg-card transition-colors hover:border-foreground/25 h-full">
      <CardContent className="p-3 flex flex-col gap-2.5">
        {/* จอแคบ: word+reading อยู่บน ปุ่มทั้งหมดอยู่ล่าง (stack) — กันปุ่ม icon 5 ตัวบีบคำจนแคบ
            desktop (md+): คง layout เดิม — คำซ้าย ปุ่มขวา */}
        <div className="flex flex-col gap-2.5 md:flex-row md:justify-between md:items-start md:gap-3">
          <div className="flex flex-col gap-0.5 min-w-0">
            <div className="flex items-baseline gap-2 min-w-0">
              <h3 className="font-display text-xl md:text-2xl font-semibold tracking-tight text-foreground wrap-break-word leading-snug">{item.word}</h3>
              <span className="text-xs italic text-muted-foreground bg-muted px-2 py-0.5 rounded-md font-mono shrink-0">{item.pos}</span>
            </div>
            {item.reading && (
              <span className="font-display text-xs text-muted-foreground italic">{item.reading}</span>
            )}
          </div>
          <div className="flex items-center gap-1 justify-end flex-wrap md:flex-nowrap md:items-start shrink-0">
            {/* คั่นหน้าเพื่อทบทวน */}
            <Button
              size="icon"
              variant="ghost"
              className="relative h-8 w-8 rounded-full"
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
              className="relative h-8 w-8 rounded-full"
              aria-label={favorite ? "เอาออกจากรายการโปรด" : "ตั้งเป็นรายการโปรด"}
              aria-pressed={favorite}
              onClick={handleFav}
            >
              <Star className={cn("h-4 w-4", favorite ? "fill-(--lang-accent-ink) text-(--lang-accent-ink)" : "text-muted-foreground")} />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 rounded-full"
              title="อ่านออกเสียง (กดค้าง = ช้า 0.7×)"
              aria-label={`อ่านออกเสียง: ${item.word}`}
              onClick={() => { if (!lp.didLongPress()) onSpeak(item.word) }}
              onPointerDown={lp.onPointerDown}
              onPointerUp={lp.onPointerUp}
              onPointerLeave={lp.onPointerLeave}
            >
              <Volume2 className="h-4 w-4 text-muted-foreground" />
            </Button>
            <SpeakButton target={item.word} lang={tts} />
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

        {tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 -mt-1">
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

        <div className="mt-auto">
          <div className="p-2.5 rounded-xl bg-muted/50 border border-border/30">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-0.5">แปล</p>
            <p className="text-sm md:text-base font-semibold text-foreground">{item.thai}</p>
          </div>
          {item.example && (
            <div className="mt-1.5 p-2 rounded-xl bg-background/50 border border-border/20">
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">ตัวอย่าง</p>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-6 w-6"
                  title="อ่านออกเสียงตัวอย่าง"
                  aria-label={`อ่านออกเสียงตัวอย่าง: ${item.example}`}
                  onClick={() => onSpeak(item.example)}
                >
                  <Volume2 className="h-3.5 w-3.5 text-muted-foreground" />
                </Button>
              </div>
              <p className="text-xs md:text-sm text-foreground/85 italic">{item.example}</p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
