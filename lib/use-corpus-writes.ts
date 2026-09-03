"use client"

// hook: ชั้นเขียนคลังแบบ optimistic — ทุก mutation ใช้โครงเดียวกัน (runWrite):
// addOptimistic → Server Action → refreshAfterWrite → toast สำเร็จ/พัง
// แยกจาก RiPhSaApp เพื่อลดขนาดไฟล์หลัก + กัน 7 callback ที่ copy-paste โครงเดียวกันเกิด drift
// รับ t เป็นพารามิเตอร์ — lib ห้าม import จาก components/ (useI18n) จึงให้ผู้เรียกส่ง translator มาแทน

import { useOptimistic, useState, useTransition } from 'react'
import { toast } from '@/lib/toast'
import type { TFunction, TKey } from '@/lib/i18n'
import { markEffectivelyOffline, markOnline } from '@/lib/use-online-status'
import {
  upsertSentence, deleteSentence as deleteSentenceAction,
  upsertVocab, deleteVocab as deleteVocabAction,
  toggleSentenceFavorite, toggleVocabFavorite,
  toggleSentenceToReview, toggleVocabToReview,
} from '@/lib/db/actions'
import type { LangData, Sentence, Vocab } from '@/lib/types'

// operation ที่ apply ลง optimistic state ทันที (ก่อน server ตอบ) — แต่ละชนิด map กับ Server Action ตัวหนึ่ง
export type OptimisticOp =
  | { kind: "upsert-sentence"; item: Sentence }
  | { kind: "upsert-vocab"; item: Vocab }
  | { kind: "delete-sentence"; id: string }
  | { kind: "delete-vocab"; id: string }
  | { kind: "fav-sentence"; id: string }
  | { kind: "fav-vocab"; id: string }
  | { kind: "review-sentence"; id: string }
  | { kind: "review-vocab"; id: string }

// reducer สำหรับ useOptimistic — ปรับ LangData ของภาษาที่กำลังดูอยู่ (single lang) ไม่แก้ state เดิม
function applyOptimistic(state: LangData, op: OptimisticOp): LangData {
  switch (op.kind) {
    case "upsert-sentence": {
      const exists = state.sentences.some((s) => s.id === op.item.id)
      return { ...state, sentences: exists ? state.sentences.map((s) => (s.id === op.item.id ? op.item : s)) : [op.item, ...state.sentences] }
    }
    case "upsert-vocab": {
      const exists = state.vocab.some((v) => v.id === op.item.id)
      return { ...state, vocab: exists ? state.vocab.map((v) => (v.id === op.item.id ? op.item : v)) : [op.item, ...state.vocab] }
    }
    case "delete-sentence":
      return { ...state, sentences: state.sentences.filter((s) => s.id !== op.id) }
    case "delete-vocab":
      return { ...state, vocab: state.vocab.filter((v) => v.id !== op.id) }
    case "fav-sentence":
      return { ...state, sentences: state.sentences.map((s) => (s.id === op.id ? { ...s, favorite: !(s.favorite ?? false) } : s)) }
    case "fav-vocab":
      return { ...state, vocab: state.vocab.map((v) => (v.id === op.id ? { ...v, favorite: !(v.favorite ?? false) } : v)) }
    case "review-sentence":
      return { ...state, sentences: state.sentences.map((s) => (s.id === op.id ? { ...s, toReview: !(s.toReview ?? false) } : s)) }
    case "review-vocab":
      return { ...state, vocab: state.vocab.map((v) => (v.id === op.id ? { ...v, toReview: !(v.toReview ?? false) } : v)) }
  }
}

export type ConfirmDel = { kind: "delete-sentence" | "delete-vocab"; id: string } | null

// ระหว่างรอ server ใช้ useOptimistic แสดงผลลัพธ์ทันที → UI ไม่กระตุก
// base ต้องเป็น "คลังจริงของภาษาที่ดูอยู่" (จาก useLangCorpus) เพื่อให้ reconcile ตอน transition จบถูกต้อง
export function useCorpusWrites(base: LangData, activeCode: string, refreshAfterWrite: () => Promise<void>, t: TFunction) {
  const [pending, startTransition] = useTransition()
  const [optimisticData, addOptimistic] = useOptimistic<LangData, OptimisticOp>(base, applyOptimistic)

  // Dialog ยืนยันการลบ (แทน window.confirm) — เก็บไว้ที่นี่เพราะ confirmDelete ก็เป็น write ตัวหนึ่ง
  const [confirmDel, setConfirmDel] = useState<ConfirmDel>(null)

  // แกนกลาง: ทุก write ใช้โครงเดียวกัน — optimistic + action + refresh + toast
  // ต้อง catch ไว้ — async transition ที่ reject โดยไม่ถูกจับจะพุ่งไป error boundary แล้วทั้งหน้าขาด
  // (ตอน transition error React revert optimistic state ให้เอง → ดาว/คั่นหน้าพลิกกลับเอง)
  // พังแบบ network (ไม่ใช่ validation error) → latch "effectively offline" ให้แถบออฟไลน์โผล่
  // (browser บอก online ได้ทั้งที่เน็ตตายจริง — lie-fi) / สำเร็จ → เคลียร์ latch
  // คืน Promise<boolean>: true = server บันทึกสำเร็จจริง, false = พัง (toast แจ้งแล้ว)
  // → ผู้เรียกที่ "ปิดฟอร์ม/ติ๊กบันทึกแล้ว" ต้องรอค่านี้ ไม่งั้น latch สำเร็จทั้งที่ write ล้ม (เหลือ retry ทางไหนไม่ได้)
  const runWrite = (op: OptimisticOp, action: () => Promise<void>, okKey: TKey | undefined, errKey: TKey): Promise<boolean> =>
    new Promise((resolve) => {
      startTransition(async () => {
        try {
          addOptimistic(op)
          await action()
          await refreshAfterWrite()
          markOnline()
          if (okKey) toast(t(okKey))
          resolve(true)
        } catch (err) {
          if (err instanceof TypeError) markEffectivelyOffline() // fetch พัง = network-level
          toast(t(errKey), { tone: "error" })
          resolve(false)
        }
      })
    })

  const saveSentence = (item: Sentence): Promise<boolean> =>
    runWrite({ kind: 'upsert-sentence', item }, () => upsertSentence(activeCode, item), 'toasts.savedSentence', 'toasts.saveSentenceFailed')
  const saveVocab = (item: Vocab): Promise<boolean> =>
    runWrite({ kind: 'upsert-vocab', item }, () => upsertVocab(activeCode, item), 'toasts.savedVocab', 'toasts.saveVocabFailed')

  const requestDeleteSentence = (id: string) => setConfirmDel({ kind: 'delete-sentence', id })
  const requestDeleteVocab = (id: string) => setConfirmDel({ kind: 'delete-vocab', id })
  const confirmDelete = () => {
    if (!confirmDel) return
    const { kind, id } = confirmDel
    runWrite(
      kind === 'delete-sentence' ? { kind: 'delete-sentence', id } : { kind: 'delete-vocab', id },
      () => (kind === 'delete-sentence' ? deleteSentenceAction(activeCode, id) : deleteVocabAction(activeCode, id)),
      kind === 'delete-sentence' ? 'toasts.deletedSentence' : 'toasts.deletedVocab',
      'toasts.deleteFailed',
    )
  }

  const toggleSentenceFav = (id: string) =>
    runWrite({ kind: 'fav-sentence', id }, () => toggleSentenceFavorite(activeCode, id), undefined, 'toasts.toggleFavoriteFailed')
  const toggleVocabFav = (id: string) =>
    runWrite({ kind: 'fav-vocab', id }, () => toggleVocabFavorite(activeCode, id), undefined, 'toasts.toggleFavoriteFailed')
  const toggleSentenceReview = (id: string) =>
    runWrite({ kind: 'review-sentence', id }, () => toggleSentenceToReview(activeCode, id), undefined, 'toasts.toggleReviewFailed')
  const toggleVocabReview = (id: string) =>
    runWrite({ kind: 'review-vocab', id }, () => toggleVocabToReview(activeCode, id), undefined, 'toasts.toggleReviewFailed')

  return {
    optimisticData,
    pending,
    confirmDel,
    setConfirmDel,
    saveSentence,
    saveVocab,
    requestDeleteSentence,
    requestDeleteVocab,
    confirmDelete,
    toggleSentenceFav,
    toggleVocabFav,
    toggleSentenceReview,
    toggleVocabReview,
  }
}
