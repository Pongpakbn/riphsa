import { describe, it, expect } from 'vitest'
import {
  INITIAL_REVIEW_SESSION,
  forgottenItems,
  remainingCounts,
  REQUEUE_GAP,
  UNDO_LIMIT,
  sentenceCard,
  vocabCard,
  buildDeck,
  justFinished,
  reviewTransition,
  reviewedCount,
  sessionProgress,
  type ReviewCard,
  type ReviewSessionAction,
  type ReviewSessionState,
} from '@/lib/review-session'
import type { Sentence, SrsState, Vocab } from '@/lib/types'

const NOW = new Date('2026-09-05T10:00:00.000Z')
const noShuffle = () => 0.999 // Fisher–Yates กับค่าใกล้ 1 = j === i ทุกรอบ → ลำดับเดิม

const srs = (dueAt: string): SrsState => ({ intervalDays: 3, ease: 2.5, dueAt, lapses: 0, lastReviewedAt: '2026-09-01T00:00:00.000Z' })
const sen = (id: string, extra: Partial<Sentence> = {}): Sentence => ({ id, sentence: `s${id}`, thai: `ไทย${id}`, note: '', category: 'daily', ...extra })
const voc = (id: string, extra: Partial<Vocab> = {}): Vocab => ({ id, word: `w${id}`, pos: 'noun', thai: `คำ${id}`, example: '', ...extra })

const sentences = [
  sen('1', { favorite: true }),
  sen('2', { toReview: true, srs: srs('2026-09-04T00:00:00.000Z') }), // due
  sen('3', { srs: srs('2026-09-10T00:00:00.000Z') }), // ยังไม่ due
]
const vocab = [voc('1'), voc('2', { favorite: true, srs: srs('2026-09-05T09:00:00.000Z') })] // v2 due

const ids = (d: ReviewCard[]) => d.map((c) => c.id)

describe('buildDeck', () => {
  const build = (scope: Parameters<typeof buildDeck>[2], newPerDay = 10) =>
    buildDeck(sentences, vocab, scope, newPerDay, 'male', { now: NOW, random: noShuffle })

  it('all = ทุกรายการ (ประโยคก่อน ศัพท์ตาม เมื่อไม่สลับ)', () => {
    expect(ids(build('all'))).toEqual(['s-1', 's-2', 's-3', 'v-1', 'v-2'])
  })

  it('favorites / review กรองตาม flag', () => {
    expect(ids(build('favorites'))).toEqual(['s-1', 'v-2'])
    expect(ids(build('review'))).toEqual(['s-2'])
  })

  it('due = การ์ดถึงกำหนด + การ์ดใหม่ไม่เกิน cap (การ์ดที่ยังไม่ due ไม่เข้า)', () => {
    const d = build('due', 10)
    expect(ids(d).sort()).toEqual(['s-1', 's-2', 'v-1', 'v-2'])
    expect(ids(build('due', 1)).filter((id) => id === 's-1' || id === 'v-1')).toHaveLength(1) // cap การ์ดใหม่ = 1
  })

  it('due เลือกการ์ดใหม่ตามเส้นทางหน่วย: หน่วย 1 ก่อน หน่วยที่เลือกเองแซงได้ คำศัพท์มาทีหลัง', () => {
    const fresh = [sen('w', { category: 'u02' }), sen('i', { category: 'u01' })]
    const pick = (focus?: string) => ids(buildDeck(fresh, [voc('9')], 'due', 1, 'male', { now: NOW, random: noShuffle, focus }))
    expect(pick()).toEqual(['s-i'])
    expect(pick('u02')).toEqual(['s-w'])
  })

  it('การ์ดเก็บ itemId จริง + คำใบ้ไทย + hint ประเภทคำเฉพาะศัพท์', () => {
    const [s1] = build('favorites')
    expect(s1).toMatchObject({ itemId: '1', type: 'sentence', cue: 'ไทย1', target: 's1' })
    const v = build('all').find((c) => c.id === 'v-1')!
    expect(v.hint).toBe('noun')
  })
})

describe('reviewTransition', () => {
  const deck = buildDeck(sentences, vocab, 'all', 10, 'male', { random: noShuffle }).slice(0, 3) // s-1, s-2, s-3
  const run = (actions: ReviewSessionAction[], from: ReviewSessionState = INITIAL_REVIEW_SESSION) =>
    actions.reduce(reviewTransition, from)

  it('start → session ที่การ์ดแรก / deck ว่าง → ยังอยู่ setup', () => {
    expect(run([{ type: 'start', deck }])).toMatchObject({ phase: 'session', index: 0, revealed: false, grades: [] })
    expect(run([{ type: 'start', deck: [] }]).phase).toBe('setup')
  })

  it('ให้คะแนน → เก็บคะแนน + ไปการ์ดถัดไป (ปิดเฉลย)', () => {
    const s = run([{ type: 'start', deck }, { type: 'reveal' }, { type: 'grade', rating: 3 }])
    expect(s).toMatchObject({ index: 1, revealed: false, grades: [{ kind: 'sentence', id: '1', rating: 3 }] })
  })

  it('ถอยกลับไปให้คะแนนซ้ำ → ทับคะแนนเดิม (การ์ดละ 1 คะแนน)', () => {
    const s = run([{ type: 'start', deck }, { type: 'grade', rating: 1 }, { type: 'prev' }, { type: 'grade', rating: 4 }])
    expect(s.grades).toEqual([{ kind: 'sentence', id: '1', rating: 4 }])
  })

  it('ให้คะแนนใบสุดท้าย → จบรอบพร้อมคะแนนครบ', () => {
    const start = run([{ type: 'start', deck }, { type: 'grade', rating: 3 }, { type: 'grade', rating: 3 }])
    const end = reviewTransition(start, { type: 'grade', rating: 2 })
    expect(end.phase).toBe('done')
    expect(end.grades).toHaveLength(3)
    expect(justFinished(start, end)).toBe(true)
    expect(reviewedCount(end)).toBe(3)
  })

  it('next ใบสุดท้ายโดยไม่ให้คะแนน → จบรอบ / prev ที่การ์ดแรก → ไม่ขยับ', () => {
    expect(run([{ type: 'start', deck }, { type: 'next' }, { type: 'next' }, { type: 'next' }]).phase).toBe('done')
    expect(run([{ type: 'start', deck }, { type: 'prev' }]).index).toBe(0)
  })

  it('จบตรงนี้ → done + นับเฉพาะการ์ดที่ให้คะแนน', () => {
    const mid = run([{ type: 'start', deck }, { type: 'grade', rating: 3 }])
    const end = reviewTransition(mid, { type: 'finishEarly' })
    expect(end).toMatchObject({ phase: 'done', finishedEarly: true })
    expect(justFinished(mid, end)).toBe(true)
    expect(reviewedCount(end)).toBe(1)
  })

  it('การกระทำระหว่างรอบหลังจบแล้วไม่มีผล (กันส่งคะแนนซ้ำ)', () => {
    const done = run([{ type: 'start', deck }, { type: 'finishEarly' }])
    expect(reviewTransition(done, { type: 'grade', rating: 3 })).toBe(done)
    expect(reviewTransition(done, { type: 'next' })).toBe(done)
  })

  it('clearGrades ล้างคะแนนแต่คงตำแหน่งการ์ด / reset กลับ setup', () => {
    const s = run([{ type: 'start', deck }, { type: 'grade', rating: 3 }, { type: 'clearGrades' }])
    expect(s).toMatchObject({ phase: 'session', index: 1, grades: [] })
    expect(reviewTransition(s, { type: 'reset' })).toEqual(INITIAL_REVIEW_SESSION)
  })
})

describe('sessionProgress', () => {
  it('ครึ่งใบก่อนเฉลย เต็มใบหลังเฉลย / deck ว่าง = 0', () => {
    const deck = buildDeck(sentences, [], 'all', 10, 'male', { random: noShuffle }) // 3 ใบ
    const s = reviewTransition(INITIAL_REVIEW_SESSION, { type: 'start', deck })
    expect(sessionProgress(s)).toBe(17) // 0.5/3
    expect(sessionProgress(reviewTransition(s, { type: 'reveal' }))).toBe(33) // 1/3
    expect(sessionProgress(INITIAL_REVIEW_SESSION)).toBe(0)
  })
})

// deck 3 ใบ (s-1, s-2, s-3) สำหรับชุดเทสต์ต่อคิว/undo/แก้การ์ด
const deck = buildDeck(sentences, vocab, 'all', 10, 'male', { random: noShuffle }).slice(0, 3)

describe('ต่อคิวการ์ดที่ "ลืม" กลับมาในรอบเดียวกัน', () => {
  const deck5 = buildDeck(sentences, vocab, 'all', 10, 'male', { random: noShuffle }) // s-1 s-2 s-3 v-1 v-2
  const run = (actions: ReviewSessionAction[]) => actions.reduce(reviewTransition, INITIAL_REVIEW_SESSION)
  const ids = (s: ReviewSessionState) => s.deck.map((c) => c.id)

  it('ลืม → สำเนากลับมาหลังผ่านไป REQUEUE_GAP ใบ', () => {
    const s = run([{ type: 'start', deck: deck5 }, { type: 'grade', rating: 1 }])
    expect(ids(s)).toEqual(['s-1', 's-2', 's-3', 'v-1', 's-1~again0', 'v-2'])
    expect(s.deck[1 + REQUEUE_GAP]).toMatchObject({ itemId: '1', requeued: true })
  })

  it('เหลือการ์ดน้อยกว่า gap → ต่อท้าย ไม่จบรอบทั้งที่ยังลืมอยู่', () => {
    const s = run([{ type: 'start', deck }, { type: 'grade', rating: 3 }, { type: 'grade', rating: 3 }, { type: 'grade', rating: 1 }])
    expect(s.phase).toBe('session')
    expect(s.deck[s.index]).toMatchObject({ itemId: '3', requeued: true })
  })

  it('สำเนาที่ต่อคิว: จำได้แล้วไม่ทับ "ลืม" ครั้งแรก (SRS ต้องเห็น lapse)', () => {
    const toCopy: ReviewSessionAction[] = [{ type: 'start', deck: deck5 }, { type: 'grade', rating: 1 }, ...Array(REQUEUE_GAP).fill({ type: 'grade', rating: 3 })]
    const s = reviewTransition(run(toCopy), { type: 'grade', rating: 3 })
    expect(s.grades.find((g) => g.id === '1' && g.kind === 'sentence')?.rating).toBe(1)
    expect(reviewedCount({ ...s, phase: 'done' })).toBe(5) // ไม่นับสำเนา
  })

  it('สำเนาลืมซ้ำ → ต่อคิวอีกรอบ', () => {
    const toCopy: ReviewSessionAction[] = [{ type: 'start', deck: deck5 }, { type: 'grade', rating: 1 }, ...Array(REQUEUE_GAP).fill({ type: 'grade', rating: 3 })]
    const s = reviewTransition(run(toCopy), { type: 'grade', rating: 1 })
    expect(s.deck.slice(s.index).some((c) => c.itemId === '1' && c.requeued)).toBe(true)
  })

  it('กลับไปเกรดใบเดิมใหม่เป็น "จำได้" → สำเนาที่ค้างอยู่ถูกถอนออก', () => {
    const s = run([{ type: 'start', deck: deck5 }, { type: 'grade', rating: 1 }, { type: 'prev' }, { type: 'grade', rating: 3 }])
    expect(s.deck.some((c) => c.requeued)).toBe(false)
  })
})

describe('เลิกทำ (undo)', () => {
  const run = (actions: ReviewSessionAction[]) => actions.reduce(reviewTransition, INITIAL_REVIEW_SESSION)

  it('คืนการ์ด/คะแนนก่อนกด และเปิดเฉลยค้างไว้ให้เกรดใหม่', () => {
    const s = run([{ type: 'start', deck }, { type: 'reveal' }, { type: 'grade', rating: 1 }, { type: 'undo' }])
    expect(s).toMatchObject({ index: 0, revealed: true, grades: [], deck, past: [] })
  })

  it('ถอนการต่อคิวด้วย / ไม่มีประวัติ = ไม่ทำอะไร', () => {
    const start = run([{ type: 'start', deck }])
    expect(reviewTransition(start, { type: 'undo' })).toBe(start)
    const s = run([{ type: 'start', deck }, { type: 'grade', rating: 1 }, { type: 'undo' }, { type: 'grade', rating: 3 }])
    expect(s.deck.some((c) => c.requeued)).toBe(false)
    expect(s.grades).toEqual([{ kind: 'sentence', id: '1', rating: 3 }])
  })

  it('ย้อนได้หลายครั้งตามลำดับ และเก็บไม่เกิน UNDO_LIMIT', () => {
    const s = run([{ type: 'start', deck }, { type: 'grade', rating: 3 }, { type: 'grade', rating: 2 }, { type: 'undo' }, { type: 'undo' }])
    expect(s).toMatchObject({ index: 0, grades: [] })
    const many = buildDeck(sentences, vocab, 'all', 10, 'male', { random: noShuffle })
    let long = run([{ type: 'start', deck: [...many, ...many, ...many, ...many, ...many].map((c, i) => ({ ...c, id: `${c.id}-${i}` })) }])
    for (let i = 0; i < UNDO_LIMIT + 3; i++) long = reviewTransition(long, { type: 'grade', rating: 3 })
    expect(long.past).toHaveLength(UNDO_LIMIT)
  })

  it('หลังจบรอบเลิกทำไม่ได้ (คะแนนส่งไปแล้ว) / clearGrades ล้างประวัติ', () => {
    const done = run([{ type: 'start', deck }, { type: 'grade', rating: 3 }, { type: 'grade', rating: 3 }, { type: 'grade', rating: 3 }])
    expect(reviewTransition(done, { type: 'undo' })).toBe(done)
    const cleared = run([{ type: 'start', deck }, { type: 'grade', rating: 3 }, { type: 'clearGrades' }])
    expect(cleared.past).toEqual([])
  })
})

describe('แก้การ์ดกลางรอบ (updateCard)', () => {
  it('แก้ทุกใบของรายการนั้น รวมสำเนาและในประวัติ undo', () => {
    let s = [{ type: 'start', deck } as const, { type: 'grade', rating: 1 } as const].reduce(reviewTransition, INITIAL_REVIEW_SESSION)
    s = reviewTransition(s, { type: 'updateCard', kind: 'sentence', itemId: '1', patch: { cue: 'ใหม่', target: 'new', reading: undefined, hint: undefined } })
    expect(s.deck.filter((c) => c.itemId === '1').every((c) => c.cue === 'ใหม่' && c.target === 'new')).toBe(true)
    expect(reviewTransition(s, { type: 'undo' }).deck[0]).toMatchObject({ cue: 'ใหม่', target: 'new' })
  })

  it('sentenceCard/vocabCard ใช้ register เดียวกับ deck', () => {
    expect(sentenceCard({ ...sentences[0] }, 'male')).toMatchObject({ id: 's-1', itemId: '1', type: 'sentence' })
    expect(vocabCard({ ...vocab[0] }, 'male')).toMatchObject({ id: 'v-1', hint: 'noun' })
  })
})

describe('remainingCounts / forgottenItems', () => {
  const srsOld: SrsState = { intervalDays: 3, ease: 2.5, dueAt: '2026-09-01T00:00:00.000Z', lapses: 0, lastReviewedAt: '2026-08-29T00:00:00.000Z' }
  const mixed: ReviewCard[] = [
    { id: 'a', itemId: 'a', type: 'sentence', cue: '', target: '' },
    { id: 'b', itemId: 'b', type: 'sentence', cue: '', target: '', srs: srsOld },
    { id: 'c', itemId: 'c', type: 'vocab', cue: '', target: '' },
  ]
  const run = (actions: ReviewSessionAction[]) => actions.reduce(reviewTransition, INITIAL_REVIEW_SESSION)

  it('นับใหม่/ทบทวน/ลืม จากใบปัจจุบันเป็นต้นไป', () => {
    expect(remainingCounts(run([{ type: 'start', deck: mixed }]))).toEqual({ fresh: 2, review: 1, again: 0 })
    const s = run([{ type: 'start', deck: mixed }, { type: 'grade', rating: 1 }])
    expect(remainingCounts(s)).toEqual({ fresh: 1, review: 1, again: 1 })
  })

  it('คืนการ์ดที่ตอบลืม ไม่ซ้ำ ตามลำดับ', () => {
    const s = run([{ type: 'start', deck: mixed }, { type: 'grade', rating: 1 }, { type: 'grade', rating: 3 }, { type: 'grade', rating: 1 }])
    expect(forgottenItems(s)).toEqual([{ type: 'sentence', itemId: 'a' }, { type: 'vocab', itemId: 'c' }])
  })
})
