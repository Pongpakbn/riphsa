"use client"

import { EraserIcon, PlusIcon, StickyNoteIcon } from "@pongpakbn/icons"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet"
import { useI18n } from "@/components/shared/I18nProvider"

// Quick Note / Scratchpad — sheet จดด่วน (มือถือ = sheet ล่างจอ, desktop = แผงลอยชิดมุมล่างขวา)
// เปิดจากปุ่ม StickyNote ในแถวแท็บของ RiPhSaApp; controlled ทั้งหมด (state อยู่ที่ parent)
// เดิมเป็นการ์ดใน page flow (ล่าง→บน) ซึ่งแปลกทั้งคู่ — เป็นเครื่องมือ capture ชั่วคราว
// ไม่ใช่ control ที่ต้องเห็นตลอด จึงย้ายมาเป็น overlay เหมือน dialog อื่น
//
// UI อ่านเป็น 3 ชั้นตามลำดับสายตา (ทำกะทัดรัด — capture ด่วนไม่ควรกินที่บนจอ):
// (1) หัวบรรทัดเดียว = ไอคอนเล็ก + ชื่อ (คำอธิบายเหลือ sr-only — flow บอกอยู่ใน placeholder แล้ว)
// (2) textarea สูงแค่พอประมาณ (ยาวกว่านั้นค่อย scroll ในกล่อง) + แถว meta ใต้ชิด:
//     นับตัวอักษร (เตือนเมื่อใกล้เพดาน) + ทางลัด Ctrl+Enter (desktop เท่านั้น — มือถือไม่มีปุ่ม Ctrl)
// (3) ปุ่ม: "ส่ง" เป็น primary เหมือน submit ของฟอร์มอื่นในแอป / "ล้าง" เป็น outline เบาๆ
export default function ScratchpadSheet({ open, onOpenChange, value, onChange, onSend, onClear, max }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  value: string
  onChange: (v: string) => void
  onSend: () => void
  onClear: () => void
  max: number // เพดานความยาว (slice ที่ parent) — ใช้เตือนเมื่อใกล้เต็ม
}) {
  const { t } = useI18n()
  const nearLimit = value.length >= max * 0.9
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {/* desktop ไม่ยืดเต็มความสูงจอแบบ drawer แต่ลอยเท่าเนื้อหาชิดมุมล่างขวา (โค้งทุกมุม)
          (! จำเป็น: base sheet มี lg:inset-y-0 / lg:inset-x-auto ซึ่ง twMerge ไม่ถือว่า conflict
          กับ top/bottom/right ต้องชนะด้วย important เพื่อไม่ให้ผลขึ้นกับลำดับ utility ใน CSS) */}
      <SheetContent className="gap-3 lg:top-auto! lg:bottom-4! lg:end-4! lg:h-auto lg:rounded-(--wds-dialog-radius)">
        <div className="flex h-8 items-center gap-2 pr-8">
          <StickyNoteIcon size="sm" aria-hidden className="shrink-0 text-text-secondary" />
          <SheetTitle>{t("scratchpad.title")}</SheetTitle>
          <SheetDescription className="sr-only">{t("scratchpad.desc")}</SheetDescription>
        </div>

        {/* autoFocus ให้พิมพ์ได้ทันทีที่เปิด — จุดขายของ quick capture
            Ctrl/Cmd+Enter = ส่งเลย (มือไม่ต้องออกจากคีย์บอร์ด) — Enter ธรรมดายังขึ้นบรรทัดใหม่ตามเดิม */}
        <Textarea
          autoFocus
          placeholder={t("scratchpad.placeholder")}
          className="resize-none min-h-28 lg:min-h-36 bg-background-canvas focus-visible:ring-1 text-body-sm rounded-container-md p-3 leading-relaxed"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && value.trim()) {
              e.preventDefault()
              onSend()
            }
          }}
        />

        {/* แถว meta ชิดใต้ textarea (ดึงขึ้นด้วย -mt-2 ให้เป็นพวกเดียวกับกล่องพิมพ์ ไม่ใช่แถวปุ่ม)
            ซ้าย = นับตัวอักษร (สีเตือนเมื่อใกล้เพดาน) / ขวา = ทางลัดส่งด่วน (desktop เท่านั้น) */}
        <div className="-mt-2 flex items-center justify-between text-caption">
          {value ? (
            <span className={nearLimit ? "font-medium text-feedback-warning-foreground" : "text-text-secondary"}>
              {nearLimit ? t("scratchpad.nearLimit", { n: max }) : t("scratchpad.count", { n: value.length })}
            </span>
          ) : (
            <span />
          )}
          <span className="hidden lg:flex items-center gap-1 text-text-secondary" aria-hidden>
            <kbd className="rounded-control-md border border-border-subtle bg-background-subtle px-1.5 py-0.5 font-sans text-caption leading-none">Ctrl</kbd>
            <span>+</span>
            <kbd className="rounded-control-md border border-border-subtle bg-background-subtle px-1.5 py-0.5 font-sans text-caption leading-none">Enter</kbd>
          </span>
        </div>

        <div className="flex gap-2">
          <Button
            type="button"
            variant="secondary"
            className="h-9 text-body-sm gap-1.5"
            onClick={onClear}
            disabled={!value}
>
            <EraserIcon size="sm"  /> {t("scratchpad.clear")}
          </Button>
          <Button
            type="button"
            className="flex-1 h-9 text-body-sm gap-1.5"
            onClick={onSend}
            disabled={!value.trim()}
>
            <PlusIcon size="sm"  /> {t("scratchpad.send")}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
