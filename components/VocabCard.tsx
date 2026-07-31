"use client"

// component "การ์ดคำศัพท์" — แสดงคำศัพท์ 1 คำพร้อม ประเภท/คำแปล/ตัวอย่าง/แท็ก + ปุ่ม ดาว/อ่านเสียง/พูดตาม/แก้/ลบ

import { useState } from "react"
import { Volume2, Pencil, Trash2, MoreVertical, Star } from 'lucide-react'
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Menu, MenuTrigger, MenuContent, MenuItem } from "@/components/ui/menu"
import SpeakButton from "@/components/SpeakButton"
import FavoriteBurst from "@/components/FavoriteBurst"
import type { Vocab } from "@/lib/types"
import { cn } from "@/lib/utils"

type VocabCardProps = {
  item: Vocab
  tts: string // รหัส BCP-47 สำหรับปุ่มอ่าน/พูดตาม
  onSpeak: (text: string) => void
  onEdit: (item: Vocab) => void
  onDelete: (id: string) => void
  onToggleFavorite: (id: string) => void
  onTagClick?: (tag: string) => void
  onSpeakScore?: (score: number, transcript: string) => void
}

export default function VocabCard({ item, tts, onSpeak, onEdit, onDelete, onToggleFavorite, onTagClick, onSpeakScore }: VocabCardProps) {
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
      <CardContent className="p-5 flex flex-col gap-3">
        <div className="flex justify-between items-center">
          <div className="flex flex-col gap-0.5 min-w-0">
            <div className="flex items-baseline gap-2 min-w-0">
              <h3 className="text-lg md:text-xl font-bold tracking-tight text-foreground wrap-break-word">{item.word}</h3>
              <span className="text-xs italic text-muted-foreground bg-muted px-2 py-0.5 rounded-md font-mono shrink-0">{item.pos}</span>
            </div>
            {item.reading && (
              <span className="text-xs text-muted-foreground/80 italic">{item.reading}</span>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {/* ดาวโปรด */}
            <Button
              size="icon"
              variant="ghost"
              className="relative h-8 w-8 rounded-full"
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
              className="h-8 w-8 rounded-full"
              aria-label={`อ่านออกเสียง: ${item.word}`}
              onClick={() => onSpeak(item.word)}
            >
              <Volume2 className="h-4 w-4 text-muted-foreground" />
            </Button>
            <SpeakButton target={item.word} lang={tts} onScore={(r) => onSpeakScore?.(r.score, r.transcript)} />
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

        {tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 -mt-1">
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

        <div>
          <p className="text-sm md:text-base font-semibold text-foreground/90 bg-muted/40 p-3 rounded-xl border border-border/30">
            แปล: {item.thai}
          </p>
          {item.example && (
            <p className="text-xs md:text-sm text-muted-foreground mt-2.5 italic bg-background/50 p-3 rounded-xl border border-border/20">
              Ex: {item.example}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
