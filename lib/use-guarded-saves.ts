"use client"

// hook: ชั้นกันบันทึกซ้ำ — ทุกทางเข้าบันทึก (ฟอร์ม/หาคำแปล/พูดอีกแบบ) ผ่าน guard นี้
// เช็ค normalized key ในคลังปัจจุบัน: มีอยู่แล้ว → ไม่บันทึก + แจ้ง toast
// (โหมดแก้มี id ของตัวเอง → เทียบเฉพาะรายการอื่น กันแก้แล้วบันทึกตัวเองไม่ได้ — เป็น logic ของ
//  isDuplicateSentence/isDuplicateVocab ใน lib/data.ts ซึ่งเทสต์แยกไว้)
//
// คืน Promise<boolean>: true = ซ้ำไม่ผ่าน guard และ server บันทึกสำเร็จจริง / false = ซ้ำ หรือ write ล้ม
// (ผู้เรียกใช้ต้อง await ก่อนปิดฟอร์ม/ติ๊ก "บันทึกแล้ว" — เหตุผลเดียวกับ runWrite ใน lib/use-corpus-writes.ts)
//
// หมายเหตุ: ไม่เติมคำค้นพาไปเห็นรายการเดิมแล้ว — ทุกทางเรียกตอนนี้มาจาก dialog ที่เปิดทับอยู่
// เดิม setSearchQuery วิ่งจากหลัง modal จนผู้ใช้ปิดมาเจอคลังโดนกรองโดยไม่ได้ตั้งใจ (คำค้นเดิมหายเงียบๆ)
//
// รับ t เป็นพารามิเตอร์ (แทนที่จะเรียก useI18n เอง) — lib ห้าม import จาก components/ ตาม ARCHITECTURE_RULES

import { useCallback } from 'react'
import { toast } from '@/lib/toast'
import { isDuplicateSentence, isDuplicateVocab } from '@/lib/data'
import type { TFunction } from '@/lib/i18n'
import type { LangData, Sentence, Vocab } from '@/lib/types'

export function useGuardedSaves(
  corpus: LangData,
  saveSentence: (item: Sentence) => Promise<boolean>,
  saveVocab: (item: Vocab) => Promise<boolean>,
  t: TFunction,
) {
  const saveSentenceGuarded = useCallback(async (item: Sentence): Promise<boolean> => {
    if (isDuplicateSentence(item, corpus.sentences)) {
      toast(t("toasts.dupSentence"))
      return false
    }
    return saveSentence(item)
  }, [corpus, saveSentence, t])

  const saveVocabGuarded = useCallback(async (item: Vocab): Promise<boolean> => {
    if (isDuplicateVocab(item, corpus.vocab)) {
      toast(t("toasts.dupVocab", { word: item.word }))
      return false
    }
    return saveVocab(item)
  }, [corpus, saveVocab, t])

  return { saveSentenceGuarded, saveVocabGuarded }
}
