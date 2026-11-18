"use client"

// hook: แก้การ์ดกลางรอบทบทวน (คีย์ E แบบ Anki) — เจอคำแปล/คำสะกดผิดตอนทบทวนแล้วแก้ได้ทันที ไม่ต้องออกไปหาในคลัง
// ทางเขียนเดียวกับหน้าคลัง: กันซ้ำ (isDuplicate*) → Server Action upsert* → toast
// ไม่ทำ optimistic ของคลังทั้งก้อนเหมือน useCorpusWrites เพราะหน้าทบทวนถือ deck เป็น snapshot ของตัวเอง —
// ผู้เรียกอัปเดตการ์ดใน deck เอง (updateCard) แล้ว refresh ให้ prop คลังไหลมาใหม่
//
// รับ t เป็นพารามิเตอร์ — lib ห้าม import จาก components/ ตาม ARCHITECTURE_RULES

import { useState, useTransition } from "react"
import { toast } from "@/lib/toast"
import { isDuplicateSentence, isDuplicateVocab } from "@/lib/data"
import { upsertSentence, upsertVocab } from "@/lib/db/actions"
import { markEffectivelyOffline, markOnline } from "@/lib/use-online-status"
import type { TFunction, TKey } from "@/lib/i18n"
import type { LangData, Sentence, Vocab } from "@/lib/types"

export function useReviewCardEdit(lang: string, corpus: LangData, t: TFunction, onSaved: () => void) {
  const [pending, startTransition] = useTransition()

  // คืน Promise<boolean>: true = server บันทึกสำเร็จ (ฟอร์มปิดได้) / false = ซ้ำหรือพัง (ฟอร์มค้างไว้ ของที่พิมพ์ไม่หาย)
  const run = (action: () => Promise<void>, okKey: TKey, errKey: TKey): Promise<boolean> =>
    new Promise((resolve) => {
      startTransition(async () => {
        try {
          await action()
          markOnline()
          toast(t(okKey))
          onSaved()
          resolve(true)
        } catch (err) {
          if (err instanceof TypeError) markEffectivelyOffline()
          toast(t(errKey), { tone: "error" })
          resolve(false)
        }
      })
    })

  const saveSentence = async (item: Sentence): Promise<boolean> => {
    if (isDuplicateSentence(item, corpus.sentences)) {
      toast(t("toasts.dupSentence"))
      return false
    }
    return run(() => upsertSentence(lang, item), "toasts.savedSentence", "toasts.saveSentenceFailed")
  }

  const saveVocab = async (item: Vocab): Promise<boolean> => {
    if (isDuplicateVocab(item, corpus.vocab)) {
      toast(t("toasts.dupVocab", { word: item.word }))
      return false
    }
    return run(() => upsertVocab(lang, item), "toasts.savedVocab", "toasts.saveVocabFailed")
  }

  return { pending, saveSentence, saveVocab }
}

// hook เล็กๆ คุมการเปิดฟอร์มแก้ — nonce เปลี่ยนทุกครั้งที่เปิด ให้ EntryFormDialog remount อ่านค่าใหม่ (pattern เดียวกับหน้าคลัง)
export function useEditDialogState<T>() {
  const [target, setTarget] = useState<T | null>(null)
  const [open, setOpen] = useState(false)
  const [nonce, setNonce] = useState(0)
  const openFor = (item: T) => {
    setTarget(item)
    setNonce((n) => n + 1)
    setOpen(true)
  }
  return { target, open, setOpen, nonce, openFor }
}
