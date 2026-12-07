"use client"

// Dialog ฟอร์มบันทึกข้อมูล (เพิ่ม/แก้ ประโยค) — แยกออกจาก RiPhSaApp เพื่อลดขนาด component หลัก
// (บทเรียน: แยก component + รับค่า/ส่งค่ากลับทาง props)
//
// การคุม: parent ตั้ง `intent` (จะเพิ่ม/แก้อะไร) + `open` และส่ง `key` ที่เปลี่ยนทุกครั้งที่เปิด →
// component remount แล้วอ่าน intent ตอน init ผ่าน lazy useState (ไม่ต้องใช้ effect ซิงค์ state = ไม่มี cascading render)
// state ฟอร์มทั้งหมดอยู่ในนี้ → parent ไม่ re-render ตอนผู้ใช้พิมพ์
// บันทึก: Dialog ประกอบ item สมบูรณ์ส่งกลับผ่าน onSave* → parent ส่งต่อให้ Server Action

import { useRef, useState } from "react"
import { SparklesIcon } from "@pongpakbn/icons"
import { visibleTags } from "@/lib/collections"
import { Button, Textarea } from "@pongpakbn/ui"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { VoiceInput } from "@/components/speak/VoiceInput"
import Flag from "@/components/shared/Flag"
import { useI18n } from "@/components/shared/I18nProvider"
import type { Sentence } from "@/lib/types"
import { uid, nowISO } from "@/lib/data"
import { generateReading, canAutoRead } from "@/lib/reading"

// "เจตจำนง" ของการเปิด Dialog — บอกว่าจะเปิดเพื่อเพิ่ม/แก้อะไร
export type EntryFormIntent =
  | { kind: "add-sentence"; prefill?: string; fromScratchpad?: boolean }
  | { kind: "edit-sentence"; item: Sentence }

// ฟอร์มว่างสำหรับโหมดเพิ่ม (id เป็น undefined = ยังไม่ได้แก้ → ปุ่มแสดง "เพิ่ม")
const emptySentenceForm = { sentence: "", reading: "", thai: "", note: "", tags: "" }

type SentenceForm = { id?: string; sentence: string; reading: string; thai: string; note: string; tags: string }

// แปลง "a, b, c" → ['a','b','c'] (trim + ตัดซ้ำ + ตัดค่าว่าง)
function parseTags(raw: string): string[] {
  return Array.from(new Set(raw.split(",").map((t) => t.trim()).filter(Boolean)))
}

// ค่าเริ่มต้นของฟอร์มตาม intent — ใช้ตอน mount (parent ส่ง key ใหม่ทุกครั้งที่เปิด)
function initialSentenceForm(intent: EntryFormIntent | null): SentenceForm {
  if (intent?.kind === "edit-sentence") {
    const it = intent.item
    return { id: it.id, sentence: it.sentence, reading: it.reading ?? "", thai: it.thai, note: it.note, tags: visibleTags(it.tags).join(", ") }
  }
  if (intent?.kind === "add-sentence") return { ...emptySentenceForm, sentence: intent.prefill ?? "" }
  return { ...emptySentenceForm }
}
function initialFromScratchpad(intent: EntryFormIntent | null): boolean {
  return intent?.kind === "add-sentence" ? !!intent.fromScratchpad : false
}

type EntryFormDialogProps = {
  open: boolean // controlled — parent คุมเปิด/ปิด (คง instance ไว้ตอนปิดเพื่อแอนิเมชัน)
  activeCode: string
  activeLang?: { cc: string; label: string; tts: string }
  intent: EntryFormIntent | null
  pending: boolean // server action กำลังรอ → disable ปุ่มบันทึก
  onSaveSentence: (item: Sentence) => Promise<boolean> // resolve false = ซ้ำ หรือ server บันทึกล้ม → ไม่ปิดฟอร์ม (เก็บของที่พิมพ์ไว้)
  onConsumedScratchpad?: () => void // บันทึกประโยคที่มาจาก scratchpad แล้ว → parent ล้าง scratchpad
  onOpenChange: (open: boolean) => void
}

export default function EntryFormDialog({
  open,
  activeCode,
  activeLang,
  intent,
  pending,
  onSaveSentence,
  onConsumedScratchpad,
  onOpenChange: onOpenChangeProp,
}: EntryFormDialogProps) {
  const { t } = useI18n()
  // กัน "ปิด dialog กลางทางแล้วคำสั่งเดิมยังวิ่งต่อ": resolveReading await ได้นาน (dynamic import ครั้งแรก)
  // ผู้ใช้กด Escape/ปิดระหว่างนั้น → ห้ามบันทึกของที่เขาตั้งใจยกเลิกแล้ว
  // (ref ตั้ง false ทุกครั้งที่ปิด — component remount ผ่าน key ทุกครั้งที่เปิด จึงไม่ต้องรีเซ็ตมือ)
  const cancelledRef = useRef(false)
  const handleOpenChange = (o: boolean) => {
    if (!o) cancelledRef.current = true
    onOpenChangeProp(o)
  }
  // lazy init จาก intent ครั้งเดียวตอน mount (parent remount ผ่าน key เมื่อเปิดใหม่)
  const [sentenceForm, setSentenceForm] = useState<SentenceForm>(() => initialSentenceForm(intent))
  const [readingBusy, setReadingBusy] = useState(false)
  // เก็บเป็น dictionary key ไม่ใช่ข้อความสำเร็จรูป — เปลี่ยนภาษา UI แล้ว error แปลตามทันที
  const [readingErrMsg, setReadingErrMsg] = useState<"entryForm.readingNoChinese" | "entryForm.readingLoadFailed" | null>(null)
  const [fromScratchpad] = useState(() => initialFromScratchpad(intent))
  const [autoBusy, setAutoBusy] = useState(false) // กำลังสร้าง reading อัตโนมัติตอนบันทึก

  // ถ้าผู้ใช้ไม่ได้ใส่ reading เอง → สร้างให้อัตโนมัติ (zh/ko/ja) ตอนบันทึก
  // เพื่อให้คำใหม่มีคำอ่านที่ถูกต้อง (โทน/assimilation) โดยไม่ต้องจำกดปุ่มสร้าง
  const resolveReading = async (text: string, current: string): Promise<string> => {
    if (current.trim()) return current.trim() // ผู้ใช้ใส่เอง → ใช้ของเดิม ไม่เขียนทับ
    if (!canAutoRead(activeCode)) return '' // ภาษาอื่น ไม่สร้างอัตโนมัติ
    try {
      return (await generateReading(text, activeCode)) ?? ''
    } catch {
      return '' // โหลดตัวแปลงไม่ได้ → เซฟด้วย reading ว่าง ไม่บล็อกการบันทึก
    }
  }

  // บันทึกประโยค — โหมดแก้ เอา createdAt/favorite เดิมจาก intent.item; โหมดเพิ่ม สร้างใหม่
  // คำแปลไทยจำเป็น — reference tool: ไม่มีคำแปล = หาไม่เจอตอนใช้จริง (server ตรวจซ้ำอีกชั้น)
  const saveSentence = async () => {
    if (!sentenceForm.sentence.trim() || !sentenceForm.thai.trim()) return
    setAutoBusy(true)
    const reading = await resolveReading(sentenceForm.sentence, sentenceForm.reading)
    setAutoBusy(false)
    if (cancelledRef.current) return // ผู้ใช้ปิดฟอร์มระหว่างสร้างคำอ่าน — ยกเลิกการบันทึก
    const editingId = sentenceForm.id
    const source = intent?.kind === "edit-sentence" ? intent.item : undefined
    const item: Sentence = {
      id: editingId ?? uid(),
      sentence: sentenceForm.sentence.trim(),
      reading,
      thai: sentenceForm.thai.trim(),
      note: sentenceForm.note.trim(),
      // category ไม่มีใน UI แล้ว — โหมดแก้คงค่าเดิม, รายการใหม่เป็น "daily" (ชั้น "ประโยคประจำวัน" ยังอ่าน field นี้)
      category: source?.category ?? "daily",
      tags: parseTags(sentenceForm.tags),
      createdAt: source?.createdAt ?? nowISO(),
      favorite: source?.favorite ?? false,
    }
    const ok = await onSaveSentence(item)
    if (!ok) return // ปฏิเสธเพราะซ้ำ/บันทึกล้ม — เปิดฟอร์มทิ้งไว้ให้แก้ต่อ (guard แจ้ง toast + พาไปเห็นรายการเดิมแล้ว)
    if (fromScratchpad) onConsumedScratchpad?.()
    onOpenChangeProp(false)
  }

  // สร้างคำอ่านอัตโนมัติ — dynamic import library ครั้งแรก จึงมี loading + catch error
  const handleAutoReading = async () => {
    const text = sentenceForm.sentence
    if (!text.trim()) return
    setReadingErrMsg(null)
    setReadingBusy(true)
    try {
      const r = await generateReading(text, activeCode)
      if (r) setSentenceForm((f) => ({ ...f, reading: r }))
      else setReadingErrMsg("entryForm.readingNoChinese")
    } catch {
      setReadingErrMsg("entryForm.readingLoadFailed")
    } finally {
      setReadingBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          {/* หัวเหลือแค่ ธง + ชื่อภาษา/ประเทศ — บริบทว่าเป็นฟอร์มบันทึก ไทแบบ + ปุ่มใต้สุดบอกอยู่แล้ว */}
          <DialogTitle className="text-heading-sm font-bold pr-12">
            {activeLang && <Flag cc={activeLang.cc} className="mr-1.5" />} {activeLang?.label}
          </DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3.5 pt-3 mt-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="add-sentence-input" className="text-caption font-semibold text-text-secondary">{t("entryForm.sentenceLabel")}</label>
              <VoiceInput id="add-sentence-input" placeholder={t("entryForm.sentencePlaceholder")} className="text-body-sm" lang={activeLang?.tts ?? "en-US"} value={sentenceForm.sentence} onChange={(v) => setSentenceForm({ ...sentenceForm, sentence: v })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="add-sentence-reading" className="text-caption font-semibold text-text-secondary">{t("entryForm.readingLabel")} <span className="font-normal text-text-secondary">{t("entryForm.readingHint")}</span></label>
              <Input id="add-sentence-reading" placeholder={t("entryForm.readingPlaceholderSentence")} className="text-body-sm" value={sentenceForm.reading} onChange={(e) => setSentenceForm({ ...sentenceForm, reading: e.target.value })} />
              {canAutoRead(activeCode) && (
                <div className="flex flex-col gap-0.5">
                  <Button type="button" variant="link" disabled={!sentenceForm.sentence.trim() || readingBusy} onClick={handleAutoReading} className="self-start h-auto gap-1 p-0">
                    {!readingBusy && <SparklesIcon size="sm" aria-hidden />}
                    {readingBusy ? t("entryForm.generateReadingBusy") : t("entryForm.generateReadingSentence")}
                  </Button>
                  {readingErrMsg && <span className="text-caption text-feedback-danger-foreground">{t(readingErrMsg)}</span>}
                </div>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="add-thai" className="text-caption font-semibold text-text-secondary">{t("entryForm.thaiLabelSentence")} <span className="font-normal">{t("entryForm.required")}</span></label>
              <Input id="add-thai" placeholder={t("entryForm.thaiPlaceholderSentence")} className="text-body-sm" value={sentenceForm.thai} onChange={(e) => setSentenceForm({ ...sentenceForm, thai: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="add-note" className="text-caption font-semibold text-text-secondary">{t("entryForm.noteLabel")}</label>
              <Textarea id="add-note" placeholder={t("entryForm.notePlaceholder")} className="resize-none min-h-15" value={sentenceForm.note} onChange={(e) => setSentenceForm({ ...sentenceForm, note: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="add-sentence-tags" className="text-caption font-semibold text-text-secondary">{t("entryForm.tagsLabel")}</label>
              <Input id="add-sentence-tags" placeholder={t("entryForm.tagsPlaceholderSentence")} className="text-body-sm" value={sentenceForm.tags} onChange={(e) => setSentenceForm({ ...sentenceForm, tags: e.target.value })} />
            </div>
            <Button className="w-full mt-2" onClick={saveSentence} disabled={pending || autoBusy || !sentenceForm.sentence.trim() || !sentenceForm.thai.trim()}>
              {sentenceForm.id ? t("entryForm.submitEdit") : t("entryForm.submitAddSentence")}
            </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
