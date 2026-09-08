// ชนิดข้อมูลของคลัง — แยกไว้ต่างหากเพื่อให้ page.tsx และ component ต่าง import ใช้ร่วมกัน

// field ใหม่ (tags/favorite/createdAt) ทำเป็น optional
// เพื่อให้ข้อมูลเก่าใน localStorage และโค้ดสร้างออบเจกต์เดิมยังใช้ได้ —
// ใช้ normalizeSentence/normalizeVocab (ใน lib/data.ts) เติม default ก่อนใช้งานจริง

// ระดับความยากของรายการ — 1=ง่าย 2=กลาง 3=ยาก
// มาจาก heuristic ความยาวข้อความ (lib/level.ts) ตอนผลิต/ใส่คลัง seed — undefined = ยังไม่ระบุ
export type Level = 1 | 2 | 3

export type Sentence = {
  id: string
  sentence: string
  reading?: string // คำอ่าน/โรมาจิ (pinyin, furigana, romanization) — optional สำหรับภาษา non-Latin
  thai: string
  note: string
  category: string
  tags?: string[]
  favorite?: boolean
  toReview?: boolean
  createdAt?: string
  level?: Level
  srs?: SrsState // สถานะทบทวนแบบเว้นช่วง — undefined = การ์ดใหม่ ยังไม่เคยให้คะแนน (ดู lib/srs.ts)
}

export type Vocab = {
  id: string
  word: string
  reading?: string // คำอ่าน/โรมาจิ (pinyin, furigana, romanization) — optional สำหรับภาษา non-Latin
  pos: string
  thai: string
  example: string
  exampleThai?: string // คำแปลไทยของประโยคตัวอย่าง — optional (ของเก่า/ที่ยังไม่เติม) ทำงานคู่กับ example เสมอ
  tags?: string[]
  favorite?: boolean
  toReview?: boolean
  createdAt?: string
  level?: Level
  srs?: SrsState
}

// ---- ระบบทบทวนแบบเว้นช่วง (SRS) — ตัวจัดตารางอยู่ที่ lib/srs.ts ----
// เก็บแบบ object เดียวบนตัวรายการ (ไม่แตกเป็น field ราบ) เพราะทุกค่าหมายถึงกันหมด —
// ขาดชิ้นใดชิ้นหนึ่งถือว่าเป็นการ์ดใหม่ และเพื่อไม่ให้ Sentence/Vocab โตอีก 5 optional field

export type SrsState = {
  intervalDays: number // ช่วงห่างถึงรอบทบทวนถัดไป (วัน) — ค่าเล็กมากได้ เช่น 10 นาที ≈ 0.007
  ease: number // ตัวคูณความง่ายของการ์ด (SM-2) — ยิ่งสูงยิ่งเว้นนาน
  dueAt: string // ISO datetime รอบทบทวนถัดไป
  lapses: number // จำนวนครั้งที่ตอบ "อีกครั้ง" (ลืม) สะสม
  lastReviewedAt: string // ISO datetime ครั้งสุดท้ายที่ให้คะแนน
}

// คะแนนที่ผู้เรียนกดหลังเห็นเฉลย — เรียงจากจำไม่ได้ → จำได้สบาย
export type Grade = 1 | 2 | 3 | 4 // 1=อีกครั้ง 2=ยาก 3=ได้ 4=ง่าย

// คำสั่งให้คะแนนรายการหนึ่งชิ้น (ส่งเป็นชุดทีเดียวต่อ session ผ่าน applyReviewGrades)
export type ReviewGradeInput = {
  kind: 'sentence' | 'vocab'
  id: string
  rating: Grade
}

export type LangData = { sentences: Sentence[]; vocab: Vocab[] }

// ---- บทความอ่านรายวัน (สร้างด้วย Gemini วันละ 1 เรื่อง — ดู lib/article.ts) ----

// คำศัพท์เด่นของบทความ — generate มาพร้อมเรื่อง แตะคำในบทความแล้วเห็นความหมายทันทีโดยไม่ใช้ quota
export type ArticleKeyVocab = {
  word: string // คำ/วลีที่ปรากฏในเรื่อง
  reading?: string // คำอ่านช่วยจำของภาษานั้น (romaji/pinyin/romanization) — ว่างสำหรับภาษาที่ไม่ต้องมี
  pos: string // ชนิดคำ (n./v./adj./phrase...)
  thai: string // ความหมายไทยของคำนี้ *ในบริบทของบทความ*
  example: string // ประโยคภาษาเป้าหมายตัวอย่างอีกบริบทหนึ่ง
  exampleThai: string // คำแปลไทยของประโยคตัวอย่าง
}

// บทพูดหนึ่งรอบของบทสนทนา — มีเฉพาะ type 'dialogue' รุ่นใหม่ (รุ่นเก่าฝัง "Name: ..." ใน paragraphs)
export type ArticleTurn = {
  speaker: string // ชื่อผู้พูด (สั้น ไม่รวม ":")
  text: string // คำพูดของรอบนี้ล้วนๆ ไม่มีชื่อผู้พูดนำหน้า
}

export type Article = {
  id: string // `${date}-${level}` เช่น "2026-09-02-easy" — PK คือกลไก "1 เรื่อง/วัน/ระดับ"
  date: string // "2026-09-02" (เวลา Asia/Bangkok เก็บเป็นข้อความ)
  level: string // ปัจจุบันมี "easy" เดียว — เก็บไว้เผื่อเพิ่มระดับโดยไม่แก้สคีมา
  title: string
  topic: string // หัวข้อชี้เจาะของเรื่องนี้ (ใช้กันเรื่องซ้ำใน prompt รอบถัดไป)
  type: string // news | story | dialogue | howto (หมุนตามวัน)
  wordCount: number // นับจาก paragraphs + turns ฝั่ง server (ไม่เชื่อ count ของโมเดล)
  paragraphs: string[] // ว่าง [] เมื่อเป็น dialogue รุ่นใหม่ที่มี turns
  turns?: ArticleTurn[] // dialogue รุ่นใหม่เท่านั้น — row เก่า/prose = undefined → render เป็นย่อหน้า
  keyVocab: ArticleKeyVocab[]
  createdAt?: string
}
