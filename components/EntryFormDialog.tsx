"use client"

// Dialog ฟอร์มบันทึกข้อมูล (เพิ่ม/แก้ ประโยค & คำศัพท์) — แยกออกจาก RiPhSaApp เพื่อลดขนาด component หลัก
// (บทเรียน: แยก component + รับค่า/ส่งค่ากลับทาง props)
//
// การคุม: parent ตั้ง `intent` (จะเพิ่ม/แก้อะไร) + `open` และส่ง `key` ที่เปลี่ยนทุกครั้งที่เปิด →
// component remount แล้วอ่าน intent ตอน init ผ่าน lazy useState (ไม่ต้องใช้ effect ซิงค์ state = ไม่มี cascading render)
// state ฟอร์มทั้งหมดอยู่ในนี้ → parent ไม่ re-render ตอนผู้ใช้พิมพ์
// บันทึก: Dialog ประกอบ item สมบูรณ์ส่งกลับผ่าน onSave* → parent ส่งต่อให้ Server Action

import { useRef, useState } from "react"
import { Volume2 } from "lucide-react"
import { visibleTags } from "@/lib/collections"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { VoiceInput } from "@/components/VoiceInput"
import Flag from "@/components/Flag"
import type { Sentence, Vocab } from "@/lib/types"
import { uid, nowISO } from "@/lib/data"
import { generateReading, canAutoRead } from "@/lib/reading"
import type { Scenario } from "@/lib/languages"

// "เจตจำนง" ของการเปิด Dialog — บอกว่าจะเปิดเพื่อเพิ่ม/แก้อะไร
export type EntryFormIntent =
  | { kind: "add-sentence"; prefill?: string; fromScratchpad?: boolean }
  | { kind: "edit-sentence"; item: Sentence }
  | { kind: "add-vocab" }
  | { kind: "edit-vocab"; item: Vocab }

// ฟอร์มว่างสำหรับโหมดเพิ่ม (id เป็น undefined = ยังไม่ได้แก้ → ปุ่มแสดง "เพิ่ม")
const emptySentenceForm = { sentence: "", reading: "", thai: "", note: "", category: "daily", tags: "" }
const emptyVocabForm = { word: "", reading: "", pos: "", thai: "", example: "", tags: "" }

type SentenceForm = { id?: string; sentence: string; reading: string; thai: string; note: string; category: string; tags: string }
type VocabForm = { id?: string; word: string; reading: string; pos: string; thai: string; example: string; tags: string }

// แปลง "a, b, c" → ['a','b','c'] (trim + ตัดซ้ำ + ตัดค่าว่าง)
function parseTags(raw: string): string[] {
  return Array.from(new Set(raw.split(",").map((t) => t.trim()).filter(Boolean)))
}

// ค่าเริ่มต้นของฟอร์มตาม intent — ใช้ตอน mount (parent ส่ง key ใหม่ทุกครั้งที่เปิด)
function initialTab(intent: EntryFormIntent | null): "add-sentence" | "add-vocab" {
  return intent?.kind === "edit-vocab" || intent?.kind === "add-vocab" ? "add-vocab" : "add-sentence"
}
function initialSentenceForm(intent: EntryFormIntent | null): SentenceForm {
  if (intent?.kind === "edit-sentence") {
    const it = intent.item
    return { id: it.id, sentence: it.sentence, reading: it.reading ?? "", thai: it.thai, note: it.note, category: it.category, tags: visibleTags(it.tags).join(", ") }
  }
  if (intent?.kind === "add-sentence") return { ...emptySentenceForm, sentence: intent.prefill ?? "" }
  return { ...emptySentenceForm }
}
function initialVocabForm(intent: EntryFormIntent | null): VocabForm {
  if (intent?.kind === "edit-vocab") {
    const it = intent.item
    return { id: it.id, word: it.word, reading: it.reading ?? "", pos: it.pos, thai: it.thai, example: it.example, tags: visibleTags(it.tags).join(", ") }
  }
  return { ...emptyVocabForm }
}
function initialFromScratchpad(intent: EntryFormIntent | null): boolean {
  return intent?.kind === "add-sentence" ? !!intent.fromScratchpad : false
}

type EntryFormDialogProps = {
  open: boolean // controlled — parent คุมเปิด/ปิด (คง instance ไว้ตอนปิดเพื่อแอนิเมชัน)
  activeCode: string
  activeLang?: { cc: string; label: string; tts: string }
  categories: Scenario[]
  intent: EntryFormIntent | null
  pending: boolean // server action กำลังรอ → disable ปุ่มบันทึก
  onSaveSentence: (item: Sentence) => Promise<boolean> // resolve false = ซ้ำ หรือ server บันทึกล้ม → ไม่ปิดฟอร์ม (เก็บของที่พิมพ์ไว้)
  onSaveVocab: (item: Vocab) => Promise<boolean>
  onSpeak: (text: string, opts?: { rate?: number }) => void // อ่านออกเสียง (TTS) — ปุ่มลำโพงของช่องตัวอย่าง
  onConsumedScratchpad?: () => void // บันทึกประโยคที่มาจาก scratchpad แล้ว → parent ล้าง scratchpad
  onOpenChange: (open: boolean) => void
}

export default function EntryFormDialog({
  open,
  activeCode,
  activeLang,
  categories,
  intent,
  pending,
  onSaveSentence,
  onSaveVocab,
  onSpeak,
  onConsumedScratchpad,
  onOpenChange: onOpenChangeProp,
}: EntryFormDialogProps) {
  // กัน "ปิด dialog กลางทางแล้วคำสั่งเดิมยังวิ่งต่อ": resolveReading await ได้นาน (dynamic import ครั้งแรก)
  // ผู้ใช้กด Escape/ปิดระหว่างนั้น → ห้ามบันทึกของที่เขาตั้งใจยกเลิกแล้ว
  // (ref ตั้ง false ทุกครั้งที่ปิด — component remount ผ่าน key ทุกครั้งที่เปิด จึ้งไม่ต้องรีเซ็ตมือ)
  const cancelledRef = useRef(false)
  const handleOpenChange = (o: boolean) => {
    if (!o) cancelledRef.current = true
    onOpenChangeProp(o)
  }
  // lazy init จาก intent ครั้งเดียวตอน mount (parent remount ผ่าน key เมื่อเปิดใหม่)
  const [formTab, setFormTab] = useState<"add-sentence" | "add-vocab">(() => initialTab(intent))
  const [sentenceForm, setSentenceForm] = useState<SentenceForm>(() => initialSentenceForm(intent))
  const [vocabForm, setVocabForm] = useState<VocabForm>(() => initialVocabForm(intent))
  const [readingBusy, setReadingBusy] = useState<"sentence" | "vocab" | null>(null)
  const [readingErrMsg, setReadingErrMsg] = useState<{ which: "sentence" | "vocab"; msg: string } | null>(null)
  const [fromScratchpad] = useState(() => initialFromScratchpad(intent))
  const [autoBusy, setAutoBusy] = useState(false) // กำลังสร้าง reading อัตโนมัติตอนบันทึก

  // โหมดแก้: ล็อกแท็บไว้ที่ชนิดของรายการที่กำลังแก้ — กันสลับแท็บแล้วเผลอกด "เพิ่ม" ของอีกชนิด (สร้างรายการใหม่โดยไม่ตั้งใจ)
  // (ปิดเฉพาะแท็บ "อีกชนิด" — แท็บที่ใช้อยู่ไม่ต้อง disable ไม่งั้นตัวที่ active ดูเหมือนโดนล็อกหมด)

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
      category: sentenceForm.category,
      tags: parseTags(sentenceForm.tags),
      createdAt: source?.createdAt ?? nowISO(),
      favorite: source?.favorite ?? false,
    }
    const ok = await onSaveSentence(item)
    if (!ok) return // ปฏิเสธเพราะซ้ำ/บันทึกล้ม — เปิดฟอร์มทิ้งไว้ให้แก้ต่อ (guard แจ้ง toast + พาไปเห็นรายการเดิมแล้ว)
    if (fromScratchpad) onConsumedScratchpad?.()
    onOpenChangeProp(false)
  }

  // บันทึกคำศัพท์
  const saveVocab = async () => {
    if (!vocabForm.word.trim() || !vocabForm.thai.trim()) return
    setAutoBusy(true)
    const reading = await resolveReading(vocabForm.word, vocabForm.reading)
    setAutoBusy(false)
    if (cancelledRef.current) return // ผู้ใช้ปิดฟอร์มระหว่างสร้างคำอ่าน — ยกเลิกการบันทึก
    const editingId = vocabForm.id
    const source = intent?.kind === "edit-vocab" ? intent.item : undefined
    const item: Vocab = {
      id: editingId ?? uid(),
      word: vocabForm.word.trim(),
      reading,
      pos: vocabForm.pos.trim(),
      thai: vocabForm.thai.trim(),
      example: vocabForm.example.trim(),
      tags: parseTags(vocabForm.tags),
      createdAt: source?.createdAt ?? nowISO(),
      favorite: source?.favorite ?? false,
    }
    const ok = await onSaveVocab(item)
    if (!ok) return // ปฏิเสธเพราะซ้ำ/บันทึกล้ม — เปิดฟอร์มทิ้งไว้ให้แก้ต่อ (เหมือน saveSentence)
    onOpenChangeProp(false)
  }

  // สร้างคำอ่าน (pinyin) อัตโนมัติ — dynamic import library ครั้งแรก จึงมี loading + catch error
  const handleAutoReading = async (which: "sentence" | "vocab") => {
    const text = which === "sentence" ? sentenceForm.sentence : vocabForm.word
    if (!text.trim()) return
    setReadingErrMsg(null)
    setReadingBusy(which)
    try {
      const r = await generateReading(text, activeCode)
      if (r) {
        if (which === "sentence") setSentenceForm((f) => ({ ...f, reading: r }))
        else setVocabForm((f) => ({ ...f, reading: r }))
      } else {
        setReadingErrMsg({ which, msg: "ไม่พบตัวอักษรจีนในข้อความที่จะแปลง" })
      }
    } catch {
      setReadingErrMsg({ which, msg: "โหลดตัวแปลง pinyin ไม่สำเร็จ (ต้องมีอินเทอร์เน็ต)" })
    } finally {
      setReadingBusy(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-106.25 rounded-2xl max-w-[92vw]">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold pr-12">
            บันทึกข้อมูลภาษา {activeLang && <Flag cc={activeLang.cc} className="mx-0.5" />} {activeLang?.label} เข้าคลัง
          </DialogTitle>
        </DialogHeader>
        <Tabs value={formTab} onValueChange={(v) => setFormTab(v as "add-sentence" | "add-vocab")} className="w-full mt-2">
          <TabsList className="grid w-full grid-cols-2 bg-muted p-1 rounded-full h-9">
            <TabsTrigger value="add-sentence" className="text-xs rounded-full" disabled={intent?.kind === "edit-vocab"}>ประโยค</TabsTrigger>
            <TabsTrigger value="add-vocab" className="text-xs rounded-full" disabled={intent?.kind === "edit-sentence"}>คำศัพท์</TabsTrigger>
          </TabsList>

          <TabsContent value="add-sentence" className="flex flex-col gap-3.5 pt-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="add-sentence-input" className="text-xs font-semibold text-muted-foreground">ประโยค (Sentence)</label>
              <VoiceInput id="add-sentence-input" placeholder="เช่น I am 11 years old." className="rounded-lg text-sm" lang={activeLang?.tts ?? "en-US"} value={sentenceForm.sentence} onChange={(v) => setSentenceForm({ ...sentenceForm, sentence: v })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="add-sentence-reading" className="text-xs font-semibold text-muted-foreground">คำอ่าน (pinyin/furigana/โรมาจิ) <span className="font-normal text-muted-foreground">— เว้นว่างได้ สร้างให้อัตโนมัติ (zh/ko/ja)</span></label>
              <Input id="add-sentence-reading" placeholder="เช่น wǒ hěn xǐhuān / わたしは" className="rounded-lg text-sm" value={sentenceForm.reading} onChange={(e) => setSentenceForm({ ...sentenceForm, reading: e.target.value })} />
              {canAutoRead(activeCode) && (
                <div className="flex flex-col gap-0.5">
                  <button type="button" disabled={!sentenceForm.sentence.trim() || readingBusy !== null} onClick={() => handleAutoReading("sentence")} className="self-start text-[11px] font-medium text-primary hover:underline disabled:opacity-40 disabled:no-underline">
                    {readingBusy === "sentence" ? "⏳ กำลังสร้าง..." : "✨ สร้าง pinyin จากประโยค"}
                  </button>
                  {readingErrMsg?.which === "sentence" && (
                    <span className="text-[11px] text-destructive">{readingErrMsg.msg}</span>
                  )}
                </div>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="add-thai" className="text-xs font-semibold text-muted-foreground">คำแปลภาษาไทย <span className="font-normal">— จำเป็น</span></label>
              <Input id="add-thai" placeholder="เช่น ฉันอายุ 11 ปี" className="rounded-lg text-sm" value={sentenceForm.thai} onChange={(e) => setSentenceForm({ ...sentenceForm, thai: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-muted-foreground">สถานการณ์</span>
              <Select
                value={sentenceForm.category}
                onValueChange={(v) => { if (typeof v === "string") setSentenceForm({ ...sentenceForm, category: v }) }}
              >
                <SelectTrigger className="w-full h-9 text-sm" aria-label="สถานการณ์">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  {categories.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="add-note" className="text-xs font-semibold text-muted-foreground">โน้ตช่วยจำ (เพิ่มเติม)</label>
              <Textarea id="add-note" placeholder="ระบุเหตุผล หรือหลักแกรมม่า..." className="resize-none min-h-15 rounded-lg text-sm" value={sentenceForm.note} onChange={(e) => setSentenceForm({ ...sentenceForm, note: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="add-sentence-tags" className="text-xs font-semibold text-muted-foreground">แท็ก (คั่นด้วยจุลภาค)</label>
              <Input id="add-sentence-tags" placeholder="เช่น grammar, daily" className="rounded-lg text-sm" value={sentenceForm.tags} onChange={(e) => setSentenceForm({ ...sentenceForm, tags: e.target.value })} />
            </div>
            <Button className="w-full mt-2 rounded-lg" onClick={saveSentence} disabled={pending || autoBusy || !sentenceForm.sentence.trim() || !sentenceForm.thai.trim()}>
              {sentenceForm.id ? "บันทึกการแก้ไข" : "เพิ่มประโยค"}
            </Button>
          </TabsContent>

          <TabsContent value="add-vocab" className="flex flex-col gap-3.5 pt-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2 flex flex-col gap-1.5">
                <label htmlFor="add-word" className="text-xs font-semibold text-muted-foreground">คำศัพท์ (Word)</label>
                <VoiceInput id="add-word" placeholder="เช่น Aesthetic" className="rounded-lg text-sm" lang={activeLang?.tts ?? "en-US"} value={vocabForm.word} onChange={(v) => setVocabForm({ ...vocabForm, word: v })} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="add-pos" className="text-xs font-semibold text-muted-foreground">ประเภท</label>
                <Input id="add-pos" placeholder="เช่น adj." className="rounded-lg text-sm" value={vocabForm.pos} onChange={(e) => setVocabForm({ ...vocabForm, pos: e.target.value })} />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="add-vocab-reading" className="text-xs font-semibold text-muted-foreground">คำอ่าน (pinyin/furigana/โรมาจิ) <span className="font-normal text-muted-foreground">— เว้นว่างได้ สร้างให้อัตโนมัติ (zh/ko/ja)</span></label>
              <Input id="add-vocab-reading" placeholder="เช่น dà / かんじ" className="rounded-lg text-sm" value={vocabForm.reading} onChange={(e) => setVocabForm({ ...vocabForm, reading: e.target.value })} />
              {canAutoRead(activeCode) && (
                <div className="flex flex-col gap-0.5">
                  <button type="button" disabled={!vocabForm.word.trim() || readingBusy !== null} onClick={() => handleAutoReading("vocab")} className="self-start text-[11px] font-medium text-primary hover:underline disabled:opacity-40 disabled:no-underline">
                    {readingBusy === "vocab" ? "⏳ กำลังสร้าง..." : "✨ สร้าง pinyin จากคำศัพท์"}
                  </button>
                  {readingErrMsg?.which === "vocab" && (
                    <span className="text-[11px] text-destructive">{readingErrMsg.msg}</span>
                  )}
                </div>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="add-meaning" className="text-xs font-semibold text-muted-foreground">ความหมายภาษาไทย <span className="font-normal">— จำเป็น</span></label>
              <Input id="add-meaning" placeholder="เช่น เกี่ยวกับความงาม" className="rounded-lg text-sm" value={vocabForm.thai} onChange={(e) => setVocabForm({ ...vocabForm, thai: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="add-example" className="text-xs font-semibold text-muted-foreground">ตัวอย่างประโยค</label>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-6 w-6 shrink-0"
                  disabled={!vocabForm.example.trim()}
                  onClick={() => onSpeak(vocabForm.example)}
                  title="อ่านออกเสียงตัวอย่างที่พิมพ์ไว้"
                  aria-label="อ่านออกเสียงตัวอย่าง"
                >
                  <Volume2 className="h-3.5 w-3.5 text-muted-foreground" />
                </Button>
              </div>
              <VoiceInput multiline id="add-example" placeholder="เช่น The app has a clean aesthetic." className="resize-none min-h-15 rounded-lg text-sm" lang={activeLang?.tts ?? "en-US"} value={vocabForm.example} onChange={(v) => setVocabForm({ ...vocabForm, example: v })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="add-vocab-tags" className="text-xs font-semibold text-muted-foreground">แท็ก (คั่นด้วยจุลภาค)</label>
              <Input id="add-vocab-tags" placeholder="เช่น skincare, advanced" className="rounded-lg text-sm" value={vocabForm.tags} onChange={(e) => setVocabForm({ ...vocabForm, tags: e.target.value })} />
            </div>
            <Button className="w-full mt-2 rounded-lg" onClick={saveVocab} disabled={pending || autoBusy || !vocabForm.word.trim() || !vocabForm.thai.trim()}>
              {vocabForm.id ? "บันทึกการแก้ไข" : "เพิ่มคำศัพท์"}
            </Button>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
