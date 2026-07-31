"use client"

// component "การ์ดประโยค" — แสดงประโยค 1 ประโยคพร้อมคำแปล/โน้ต/แท็ก + ปุ่ม ดาว/อ่านเสียง/พูดตาม/แก้/ลบ
// (บทเรียน: รับค่าผ่าน props + เรียก callback กลับไปยัง parent แทนการจัดการ state เอง)

import { useState } from "react"
import { Volume2, Pencil, Trash2, MoreVertical, Star } from 'lucide-react'
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Menu, MenuTrigger, MenuContent, MenuItem } from "@/components/ui/menu"
import SpeakButton from "@/components/SpeakButton"
import FavoriteBurst from "@/components/FavoriteBurst"
import type { Sentence } from "@/lib/types"
import { cn } from "@/lib/utils"

type SentenceCardProps = {
  item: Sentence
  scenarioLabel?: string // label ของสถานการณ์ (ถ้า undefined = ไม่แสดง badge)
  tts: string // รหัส BCP-47 สำหรับปุ่มอ่าน/พูดตาม
  onSpeak: (text: string) => void
  onEdit: (item: Sentence) => void
  onDelete: (id: string) => void
  onPickCategory: (category: string) => void
  onToggleFavorite: (id: string) => void
  onTagClick?: (tag: string) => void
  onSpeakScore?: (score: number, transcript: string) => void
}

export default function SentenceCard({ item, scenarioLabel, tts, onSpeak, onEdit, onDelete, onPickCategory, onToggleFavorite, onTagClick, onSpeakScore }: SentenceCardProps) {
  const favorite = item.favorite ?? false
  const tags = item.tags ?? []
  // sparkle ระเบิดตอนกดโปรด — เฉพาะตอน "ตั้งโปรด" (ยังไม่โปรด) ไม่ใช่ตอนเอาออก
  const [burst, setBurst] = useState(false)
  const handleFav = () => {
    if (!favorite) {
      setBurst(true)
      window.setTimeout(() => setBurst(false), 600)
    }
    onToggleFavorite(item.id)
  }
  return (
    <Card className="overflow-hidden border-border/70 shadow-sm rounded-2xl hover:border-border transition-all bg-card/60">
      <CardContent className="p-5 flex flex-col gap-3.5">
        <div className="flex justify-between items-start gap-3">
          <div className="flex flex-col gap-1.5 min-w-0">
            <p className="text-base md:text-lg font-bold text-foreground wrap-break-word">
              {item.sentence}
            </p>
            {item.reading && (
              <p className="text-sm text-muted-foreground/80 italic">{item.reading}</p>
            )}
            {(scenarioLabel || tags.length > 0) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {scenarioLabel && (
                  <button
                    type="button"
                    onClick={() => onPickCategory(item.category)}
                    className="w-fit text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                  >
                    {scenarioLabel}
                  </button>
                )}
                {tags.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onTagClick?.(t)}
                    className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-muted text-muted-foreground hover:bg-muted/70 transition-colors"
                  >
                    #{t}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-start gap-1 shrink-0">
            {/* ดาวโปรด */}
            <Button
              size="icon"
              variant="ghost"
              className="relative h-8 w-8 rounded-full shrink-0"
              aria-label={favorite ? "เอาออกจากรายการโปรด" : "ตั้งเป็นรายการโปรด"}
              aria-pressed={favorite}
              onClick={handleFav}
            >
              <Star className={cn("h-4 w-4", favorite ? "fill-amber-400 text-amber-400" : "text-muted-foreground")} />
              <FavoriteBurst show={burst} />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 rounded-full shrink-0"
              aria-label={`อ่านออกเสียง: ${item.sentence}`}
              onClick={() => onSpeak(item.sentence)}
            >
              <Volume2 className="h-4 w-4 text-muted-foreground" />
            </Button>
            {/* ปุ่มพูดตาม: กดแล้วใช้ไมโครโฟนจับเสียงแล้วเทียบกับประโยคนี้ */}
            <SpeakButton target={item.sentence} lang={tts} onScore={(r) => onSpeakScore?.(r.score, r.transcript)} />
            {/* เมนู ⋯ ซ่อน "แก้ไข/ลบ" เพื่อให้การ์ดสะอาด + กันกดลบผิด */}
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
                <MenuItem onClick={() => onEdit(item)} className="text-muted-foreground">
                  <Pencil className="h-4 w-4" /> แก้ไข
                </MenuItem>
                <MenuItem
                  onClick={() => onDelete(item.id)}
                  className="text-red-600 focus:bg-red-500/10 focus:text-red-600"
                >
                  <Trash2 className="h-4 w-4" /> ลบ
                </MenuItem>
              </MenuContent>
            </Menu>
          </div>
        </div>

        {/* คำแปลไทย */}
        <div className="mt-0.5">
          <div className="text-sm text-foreground/90 font-medium bg-muted/40 p-3 rounded-xl border border-border/30 flex items-start gap-2">
            <span>💡</span>
            <p>{item.thai}</p>
          </div>
          {item.note && (
            <p className="text-xs text-muted-foreground/80 mt-2 pl-1 bg-background/40 p-2 rounded-lg border border-border/20 font-mono">
              Note: {item.note}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
