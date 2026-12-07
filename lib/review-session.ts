// แกน logic ของรอบทบทวน flashcard — pure ล้วน (ไม่มี React/DB) แยกจาก components/ReviewSession.tsx ให้เทสต์ได้
// - buildDeck: สร้างสำรับตามขอบเขต (scope) แล้วสลับลำดับ
// - reviewTransition: state machine ของรอบ (เริ่ม → เฉลย/ให้คะแนน/เลื่อนการ์ด → จบ)
// component เก็บแค่ผลข้างเคียง: ส่งคะแนนตอนรอบจบ (phase session → done) + ล้างผลฝึกพูดตอนเปลี่ยนการ์ด

import { applyThaiRegister, type ThaiRegister } from '@/lib/thai-register'
import { splitByDue } from '@/lib/srs'
import { orderNewPool } from '@/lib/starter-path'
import { saidBefore } from '@/lib/chat-note'
import type { Grade, ReviewGradeInput, Sentence, SrsState, Vocab } from '@/lib/types'

// การ์ดทบทวน 1 ใบ — รวมประโยค/คำศัพท์เป็นรูปแบบเดียวกัน
export type ReviewCard = {
  id: string // "s-<id>" / "v-<id>" — key เฉพาะภายใน deck
  itemId: string // id จริงของรายการในคลัง — ใช้ตอนส่งคะแนน (ReviewGradeInput.id)
  type: 'sentence' | 'vocab'
  cue: string // คำแปลไทย = คำใบ้
  target: string // ข้อความต้นฉบับที่จะได้ฝึกออกเสียง
  reading?: string
  hint?: string // ป้ายเล็ก (ประเภทคำ) — เฉพาะคำศัพท์
  srs?: SrsState // สถานะ SRS ตอนสร้าง deck — ใช้พรีวิวระยะบนปุ่มให้คะแนน (ไม่มี = การ์ดใหม่)
  fromChat?: boolean // เก็บมาจากคุยกับ AI (tag "chat") — หน้าเริ่มรอบแนะนำให้ใช้โหมดพูด
  said?: string // สิ่งที่ผู้เรียนเคยพูดก่อนถูกแก้ (จาก note) — โชว์ตอนเฉลย
  requeued?: boolean // สำเนาที่ต่อคิวกลับมาเพราะตอบ "ลืม" — ให้คะแนนแล้วไม่ทับคะแนนแรก (ดู applyGrade)
}

// แปลงรายการในคลังเป็นการ์ด — ใช้ทั้งตอนสร้าง deck และตอนแก้การ์ดกลางรอบ (คำใบ้ต้องผ่าน register เดียวกัน)
export function sentenceCard(s: Sentence, register: ThaiRegister): ReviewCard {
  const card: ReviewCard = { id: `s-${s.id}`, itemId: s.id, type: 'sentence', cue: applyThaiRegister(s.thai, register), target: s.sentence, reading: s.reading, srs: s.srs }
  // เติมเฉพาะการ์ดจากแชต — การ์ดอื่นรูปร่างเดิม
  if (s.tags?.includes('chat')) {
    card.fromChat = true
    const said = saidBefore(s.note)
    if (said) card.said = said
  }
  return card
}
export function vocabCard(v: Vocab, register: ThaiRegister): ReviewCard {
  return { id: `v-${v.id}`, itemId: v.id, type: 'vocab', cue: applyThaiRegister(v.thai, register), target: v.word, reading: v.reading, hint: v.pos || undefined, srs: v.srs }
}

export type ReviewPhase = 'setup' | 'session' | 'done'
export type ReviewScope = 'all' | 'favorites' | 'review' | 'due'

// สลับลำดับแบบ Fisher–Yates — รับ random จากผู้เรียก (เทสต์ส่งค่าคงที่ได้)
function shuffle<T>(arr: T[], random: () => number): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
}

// สร้างสำรับจากคลังตามขอบเขตที่เลือก แล้วสลับลำดับ
// scope "due" = การ์ดที่ถึงกำหนด (dueAt ผ่านมาแล้ว) + การ์ดใหม่ตามลำดับบทไม่เกิน cap —
// ใช้ splitByDue ของ lib/srs.ts ให้เกณฑ์ due เดียวกับ badge บน toolbar
// cue (คำแปลไทย) แปลงตามรูปผู้พูดที่ผู้ใช้เลือก — การ์ดกลายเป็นตัวอย่างที่ผู้เรียนใช้ได้จริง
export function buildDeck(
  sentences: Sentence[],
  vocab: Vocab[],
  scope: ReviewScope,
  newPerDay: number,
  register: ThaiRegister,
  opts: { now?: Date; random?: () => number; focus?: string } = {},
): ReviewCard[] {
  const random = opts.random ?? Math.random
  const cards: ReviewCard[] = []
  const pushSentence = (s: Sentence) => cards.push(sentenceCard(s, register))
  const pushVocab = (v: Vocab) => cards.push(vocabCard(v, register))

  if (scope === 'due') {
    const split = splitByDue({ sentences, vocab }, opts.now)
    // การ์ดค้างทบทวนทั้งหมด + การ์ดใหม่ตามเส้นทางบท (lib/starter-path.ts) ตาม cap
    const newPool = orderNewPool(split.newSentences, split.newVocab, opts.focus)
    split.dueSentences.forEach(pushSentence)
    split.dueVocab.forEach(pushVocab)
    for (const item of newPool.slice(0, newPerDay)) {
      if ('sentence' in item) pushSentence(item)
      else pushVocab(item)
    }
  } else {
    const keep = (fav: boolean, rev: boolean) => (scope === 'favorites' ? fav : scope === 'review' ? rev : true)
    for (const s of sentences) if (keep(s.favorite ?? false, s.toReview ?? false)) pushSentence(s)
    for (const v of vocab) if (keep(v.favorite ?? false, v.toReview ?? false)) pushVocab(v)
  }

  shuffle(cards, random)
  return cards
}

// ---- state machine ของรอบทบทวน ----

// การ์ดที่ตอบ "ลืม" กลับมาอีกครั้งหลังผ่านไปอีกกี่ใบ (แบบ learning step ของ Anki ย่อเป็น "ในรอบนี้")
// ห่างพอให้ความจำระยะสั้นจางลงนิดหนึ่ง แต่ยังอยู่ในรอบเดียวกัน — การ์ดที่เหลือน้อยกว่านี้ = ไปต่อท้าย
export const REQUEUE_GAP = 3
// เลิกทำย้อนได้กี่ครั้ง — พอสำหรับ "กดผิด" โดยไม่เก็บสำเนา deck ไม่จำกัด
export const UNDO_LIMIT = 20

// ภาพสถานะก่อนให้คะแนน — undo คืนค่าทั้งก้อน (deck เปลี่ยนได้เพราะการต่อคิว)
type ReviewSnapshot = { deck: ReviewCard[]; index: number; grades: ReviewGradeInput[] }

export type ReviewSessionState = {
  phase: ReviewPhase
  deck: ReviewCard[]
  index: number
  revealed: boolean
  // คะแนนที่เก็บระหว่าง session — ยังไม่ส่งไหน เก็บสะสมแล้วยิงก้อนเดียวตอนจบ (การ์ดละ 1 คะแนน)
  grades: ReviewGradeInput[]
  finishedEarly: boolean // จบก่อนครบ deck (ปุ่ม "จบตรงนี้") — done-screen นับเฉพาะการ์ดที่ให้คะแนนแล้ว
  past: ReviewSnapshot[] // ประวัติก่อนให้คะแนนแต่ละครั้ง (ใหม่สุดอยู่ท้าย) — ใช้เลิกทำ
}

export const INITIAL_REVIEW_SESSION: ReviewSessionState = {
  phase: 'setup',
  deck: [],
  index: 0,
  revealed: false,
  grades: [],
  finishedEarly: false,
  past: [],
}

// ส่วนที่แก้ได้กลางรอบ (หลังผู้เรียนแก้คำแปล/คำสะกดในฟอร์ม) — สถานะ SRS ไม่เปลี่ยน
export type ReviewCardPatch = Pick<ReviewCard, 'cue' | 'target' | 'reading' | 'hint'>

export type ReviewSessionAction =
  | { type: 'start'; deck: ReviewCard[] }
  | { type: 'reset' }
  | { type: 'reveal' }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'grade'; rating: Grade }
  | { type: 'undo' }
  | { type: 'finishEarly' }
  | { type: 'clearGrades' } // คะแนนชุดนี้ถูกเก็บเข้าคิวไปแล้ว (ออกจากหน้าแล้วกลับมาจาก bfcache)
  | { type: 'updateCard'; kind: ReviewCard['type']; itemId: string; patch: ReviewCardPatch }

const freshRound = (deck: ReviewCard[], phase: ReviewPhase): ReviewSessionState => ({ ...INITIAL_REVIEW_SESSION, deck, phase })

const sameItem = (a: ReviewCard, b: ReviewCard) => a.type === b.type && a.itemId === b.itemId

// ให้คะแนนการ์ดที่ index — คืน deck/grades ใหม่ (ยังไม่เลื่อน index)
// - ใบปกติ: คะแนนล่าสุดชนะ (ถอยกลับมาเกรดซ้ำได้) + ล้างสำเนาที่ต่อคิวไว้ข้างหน้า แล้วต่อคิวใหม่ถ้า "ลืม"
// - สำเนาที่ต่อคิว: ไม่แตะคะแนน — SRS ต้องเห็น "ลืม" ครั้งแรก (lapse จริง) ไม่ใช่ "จำได้" ตอนเพิ่งเห็นเฉลยไป
//   ลืมซ้ำ → ต่อคิวอีกรอบจนจำได้ (ผู้เรียนออกได้ด้วย "จบตรงนี้")
function applyGrade(deck: ReviewCard[], index: number, grades: ReviewGradeInput[], rating: Grade) {
  const card = deck[index]
  const nextGrades = card.requeued
    ? grades
    : [...grades.filter((g) => !(g.kind === card.type && g.id === card.itemId)), { kind: card.type, id: card.itemId, rating }]
  const ahead = deck.slice(index + 1).filter((c) => !(c.requeued && sameItem(c, card)))
  if (rating === 1) {
    ahead.splice(Math.min(REQUEUE_GAP, ahead.length), 0, { ...card, id: `${card.id}~again${index}`, requeued: true })
  }
  return { deck: [...deck.slice(0, index + 1), ...ahead], grades: nextGrades }
}

export function reviewTransition(s: ReviewSessionState, a: ReviewSessionAction): ReviewSessionState {
  switch (a.type) {
    case 'start':
      // deck ว่าง (ขอบเขตนี้ไม่มีการ์ด) → อยู่หน้า setup ต่อ
      return freshRound(a.deck, a.deck.length === 0 ? 'setup' : 'session')
    case 'reset':
      return INITIAL_REVIEW_SESSION
    case 'clearGrades':
      // คะแนนเข้าคิวไปแล้ว — ประวัติ undo ทิ้งด้วย ไม่งั้นเลิกทำจะคืนคะแนนที่ส่งไปแล้วกลับมาส่งซ้ำ
      return { ...s, grades: [], past: [] }
    case 'updateCard': {
      const patchCard = (c: ReviewCard) => (c.type === a.kind && c.itemId === a.itemId ? { ...c, ...a.patch } : c)
      // แก้ทั้ง deck ปัจจุบันและในประวัติ — undo หลังแก้จะได้ไม่คืนข้อความเก่าที่ผิดกลับมา
      return { ...s, deck: s.deck.map(patchCard), past: s.past.map((p) => ({ ...p, deck: p.deck.map(patchCard) })) }
    }
  }
  if (s.phase !== 'session') return s // การกระทำระหว่างรอบ — นอกรอบไม่มีผล
  const last = s.index + 1 >= s.deck.length
  switch (a.type) {
    case 'reveal':
      return { ...s, revealed: true }
    case 'next':
      return last ? { ...s, phase: 'done' } : { ...s, index: s.index + 1, revealed: false }
    case 'prev':
      return s.index > 0 ? { ...s, index: s.index - 1, revealed: false } : s
    case 'finishEarly':
      return { ...s, phase: 'done', finishedEarly: true }
    case 'undo': {
      // คืนสถานะก่อนให้คะแนนครั้งล่าสุด แล้วเปิดเฉลยค้างไว้ให้กดคะแนนใหม่ได้ทันที
      const prev = s.past[s.past.length - 1]
      if (!prev) return s
      return { ...s, ...prev, revealed: true, past: s.past.slice(0, -1) }
    }
    case 'grade': {
      // ให้คะแนนการ์ดที่เห็นเฉลยแล้ว → บันทึก/ต่อคิว แล้วไปใบถัดไป — หมด deck → จบรอบทันที
      if (!s.deck[s.index]) return s
      const past = [...s.past, { deck: s.deck, index: s.index, grades: s.grades }].slice(-UNDO_LIMIT)
      const { deck, grades } = applyGrade(s.deck, s.index, s.grades, a.rating)
      const nextIndex = s.index + 1
      return nextIndex >= deck.length
        ? { ...s, deck, grades, past, phase: 'done' }
        : { ...s, deck, grades, past, index: nextIndex, revealed: false }
    }
  }
}

// รอบเพิ่งจบจาก transition นี้ไหม — component ใช้ตัดสินว่าต้องส่งคะแนน (ครั้งเดียวต่อรอบ)
export function justFinished(prev: ReviewSessionState, next: ReviewSessionState): boolean {
  return prev.phase === 'session' && next.phase === 'done'
}

// จำนวนการ์ดที่ done-screen รายงาน — จบครบ = การ์ดไม่ซ้ำทั้ง deck (ไม่นับสำเนาที่ต่อคิว) / จบก่อน = เฉพาะที่ให้คะแนน
export function reviewedCount(s: ReviewSessionState): number {
  return s.finishedEarly ? s.grades.length : s.deck.filter((c) => !c.requeued).length
}

// % ความคืบหน้า — ครึ่งใบตอนยังไม่เฉลย ให้แถบขยับทันทีที่เข้าการ์ด
export function sessionProgress(s: ReviewSessionState): number {
  return s.deck.length ? Math.round(((s.index + (s.revealed ? 1 : 0.5)) / s.deck.length) * 100) : 0
}

// ---- ตัวนับบนหน้าทบทวน + ทวนคำที่ลืม ----

export type RemainingCounts = { fresh: number; review: number; again: number }

// การ์ดที่ยังเหลือในรอบ (นับตั้งแต่ใบปัจจุบัน) แยก 3 กอง แบบตัวนับของ Anki:
// ใหม่ = ยังไม่เคยมีสถานะ SRS · ทบทวน = เคยเรียนแล้ว · ลืม = สำเนาที่ต่อคิวกลับมาเพราะตอบ "ลืม"
export function remainingCounts(s: ReviewSessionState): RemainingCounts {
  const counts: RemainingCounts = { fresh: 0, review: 0, again: 0 }
  for (const c of s.deck.slice(s.index)) {
    if (c.requeued) counts.again++
    else if (c.srs) counts.review++
    else counts.fresh++
  }
  return counts
}

// การ์ดที่ตอบ "ลืม" ในรอบนี้ (ไม่ซ้ำ, ตามลำดับที่เจอ) — ใช้ปุ่ม "ทวนคำที่ลืมอีกรอบ" ตอนจบ
// คืน type+itemId ให้ผู้เรียกสร้างการ์ดใหม่จากคลังล่าสุด (สถานะ SRS หลังส่งคะแนนแล้ว → ระยะบนปุ่มถูกต้อง)
export function forgottenItems(s: ReviewSessionState): { type: ReviewCard['type']; itemId: string }[] {
  const forgot = new Set(s.grades.filter((g) => g.rating === 1).map((g) => `${g.kind}:${g.id}`))
  const seen = new Set<string>()
  const out: { type: ReviewCard['type']; itemId: string }[] = []
  for (const c of s.deck) {
    const key = `${c.type}:${c.itemId}`
    if (forgot.has(key) && !seen.has(key)) {
      seen.add(key)
      out.push({ type: c.type, itemId: c.itemId })
    }
  }
  return out
}
