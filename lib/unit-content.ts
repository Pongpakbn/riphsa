// กติกาเนื้อหาแบบหน่วย: แบ่งรายการ NGSL-Spoken ตามอันดับความถี่ และตรวจว่าประโยคใช้เฉพาะคำที่เรียนแล้ว

export const UNIT_COUNT = 12
export const MAX_SENTENCE_WORDS = 12
export const MIN_SENTENCE_WORDS = 3
export const MIN_UNIT_SENTENCES = 60

// u01 ถึง u12 — เก็บใน category ของประโยค
export const UNIT_IDS: readonly string[] = Array.from({ length: UNIT_COUNT }, (_, i) =>
  `u${String(i + 1).padStart(2, '0')}`,
)

// คำที่ใช้ได้ทุกหน่วย: ตัวเลข วัน เดือน คำทักทาย และชื่อเฉพาะที่อนุญาต (ไม่นับเป็นคำของหน่วย)
const ALWAYS_ALLOWED = new Set(
  [
    'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen',
    'sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand',
    'monday tuesday wednesday thursday friday saturday sunday',
    'january february march april may june july august september october november december',
    'hello hi',
    'max anna tom bangkok thailand thai japan english',
  ]
    .join(' ')
    .split(' '),
)

export type Lexicon = {
  // คำหลักของแต่ละหน่วย เรียงตามความถี่
  units: string[][]
  // รูปคำ (ตัวพิมพ์เล็ก) -> คำหลักที่ใช้รูปนั้น
  forms: Map<string, string[]>
  // คำหลัก -> ลำดับหน่วย (เริ่มที่ 0)
  unitOf: Map<string, number>
}

const lines = (text: string) =>
  text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '')

export function buildLexicon(statsCsv: string, formsCsv: string): Lexicon {
  const ranked = lines(statsCsv)
    .slice(1)
    .map((l) => {
      const [word, rank] = l.split(',')
      return { word: word.trim().toLowerCase(), rank: Number(rank) }
    })
    .sort((a, b) => a.rank - b.rank)

  const size = Math.floor(ranked.length / UNIT_COUNT)
  const units = UNIT_IDS.map((_, i) =>
    // เศษที่หารไม่ลงตัวรวมไว้หน่วยสุดท้าย
    ranked.slice(i * size, i === UNIT_COUNT - 1 ? ranked.length : (i + 1) * size).map((r) => r.word),
  )

  const unitOf = new Map<string, number>()
  units.forEach((words, i) => words.forEach((w) => unitOf.set(w, i)))

  const forms = new Map<string, string[]>()
  for (const line of lines(formsCsv)) {
    const row = line
      .split(',')
      .map((w) => w.trim().toLowerCase())
      .filter(Boolean)
    const head = row[0]
    for (const form of row) {
      const heads = forms.get(form) ?? []
      if (!heads.includes(head)) heads.push(head)
      forms.set(form, heads)
    }
  }

  return { units, forms, unitOf }
}

// แยกคำ: รูปย่อแตกที่ apostrophe ("don't" -> "don", "t") ตามที่รายการคำแจกรูปไว้
export function tokenize(sentence: string): string[] {
  return sentence.toLowerCase().match(/[a-z]+|\d+/g) ?? []
}

export const wordCount = (sentence: string) => sentence.trim().split(/\s+/).filter(Boolean).length

export type SentenceCheck = {
  ok: boolean
  problems: string[]
  // คำหลักของหน่วยนี้ที่ประโยคครอบคลุม
  covers: string[]
}

export function checkSentence(lex: Lexicon, sentence: string, unit: number): SentenceCheck {
  const problems: string[] = []
  const covers = new Set<string>()
  const count = wordCount(sentence)
  if (count > MAX_SENTENCE_WORDS) problems.push('too long')
  if (count < MIN_SENTENCE_WORDS) problems.push('too short')

  for (const token of tokenize(sentence)) {
    const heads = lex.forms.get(token) ?? []
    for (const head of heads) if (lex.unitOf.get(head) === unit) covers.add(head)
    if (/^\d+$/.test(token) || ALWAYS_ALLOWED.has(token)) continue
    if (!heads.some((h) => (lex.unitOf.get(h) ?? Infinity) <= unit)) problems.push(`word not taught yet: ${token}`)
  }
  if (covers.size === 0) problems.push('no word from this unit')

  return { ok: problems.length === 0, problems, covers: [...covers] }
}

export const sentenceKey = (sentence: string) => tokenize(sentence).join(' ')

export type UnitSentence = { id: string; sentence: string; thai: string; category: string }

// ตรวจทั้งชุด คืนรายการปัญหา (ว่าง = ผ่าน)
export function checkContent(lex: Lexicon, items: readonly UnitSentence[]): string[] {
  const problems: string[] = []
  const seenIds = new Set<string>()
  const seenText = new Set<string>()

  for (const item of items) {
    const unit = UNIT_IDS.indexOf(item.category)
    if (unit < 0) {
      problems.push(`${item.id}: unknown unit ${item.category}`)
      continue
    }
    if (seenIds.has(item.id)) problems.push(`${item.id}: duplicate id`)
    seenIds.add(item.id)
    const key = sentenceKey(item.sentence)
    if (seenText.has(key)) problems.push(`${item.id}: duplicate sentence`)
    seenText.add(key)
    if (!/[\u0E00-\u0E7F]/.test(item.thai)) problems.push(`${item.id}: no Thai meaning`)
    for (const p of checkSentence(lex, item.sentence, unit).problems) problems.push(`${item.id}: ${p}`)
  }

  UNIT_IDS.forEach((id, unit) => {
    const own = items.filter((i) => i.category === id)
    if (own.length < MIN_UNIT_SENTENCES) problems.push(`${id}: only ${own.length} sentences`)
    const covered = new Set(own.flatMap((i) => checkSentence(lex, i.sentence, unit).covers))
    for (const word of lex.units[unit]) if (!covered.has(word)) problems.push(`${id}: word never used: ${word}`)
  })

  return problems
}
