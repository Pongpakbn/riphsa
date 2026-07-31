// สคีมาคลัง seed ใน Postgres — ที่เก็บคลังประโยค/คำศัพท์เริ่มต้นของทุกภาษา
// ย้ายออกจาก lib/seed.ts (ที่เคยฝังใน client bundle) มาไว้ใน DB แทน → bundle ไม่บวม
//
// id ในข้อมูลเป็น '1'..'12' ต่อภาษา (ซ้ำข้ามภาษา) จึงต้องใช้ composite key (lang, id)
// field optional ใน lib/types.ts แมปเป็น: reading → nullable, tags → text[], favorite → boolean default, createdAt → timestamptz default

import { pgTable, text, boolean, integer, real, timestamp, primaryKey, index } from 'drizzle-orm/pg-core'

// 6 คอลัมน์ SRS (nullable ทั้งหมด, null = ยังไม่เข้าสู่รอบทบทวน) — เก็บ state การทบทวนของการ์ดแต่ละใบ
// nullable เพื่อให้ drizzle-kit push เพิ่มคอลัมน์ได้แบบ non-interactive และข้อมูลเดิมใช้งานต่อได้
// ทำงานคู่กับตาราง reviews (history) — snapshot ปัจจุบันอยู่ตรงนี้, ประวัติอยู่ใน reviews
const srsColumns = {
  srsDue: timestamp('srs_due', { withTimezone: true }), // null = ยังไม่เคยเรียน
  srsInterval: real('srs_interval'), // interval ปัจจุบัน (วัน)
  srsEase: real('srs_ease'), // SM-2 ease factor (เริ่ม 2.5)
  srsReps: integer('srs_reps'), // จำนวนครั้งติดต่อกันที่ผ่าน
  srsLapses: integer('srs_lapses'), // จำนวนครั้งที่ลืม
  srsState: integer('srs_state'), // 1=learning, 2=review, 3=relearning; null=new
}

export const sentences = pgTable(
  'sentences',
  {
    lang: text('lang').notNull(),
    id: text('id').notNull(),
    sentence: text('sentence').notNull(),
    reading: text('reading'),
    thai: text('thai').notNull(),
    note: text('note').notNull().default(''),
    category: text('category').notNull(),
    tags: text('tags').array().notNull().default([]),
    favorite: boolean('favorite').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    ...srsColumns,
  },
  (t) => [primaryKey({ columns: [t.lang, t.id] }), index().on(t.lang)],
)

export const vocab = pgTable(
  'vocab',
  {
    lang: text('lang').notNull(),
    id: text('id').notNull(),
    word: text('word').notNull(),
    reading: text('reading'),
    pos: text('pos').notNull(),
    thai: text('thai').notNull(),
    example: text('example').notNull(),
    tags: text('tags').array().notNull().default([]),
    favorite: boolean('favorite').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    ...srsColumns,
  },
  (t) => [primaryKey({ columns: [t.lang, t.id] }), index().on(t.lang)],
)

// ประวัติการทบทวน (append-only) — เลี้ยง dashboard/streak/accuracy/history ของการพูด/Dictation
// ไม่ได้ export ออกไฟล์ (derive ไม่ได้จาก snapshot เดียว และเก็ยไฟล์ backup กระทัดรัด)
export const reviews = pgTable(
  'reviews',
  {
    id: text('id').notNull().primaryKey(), // uid() สร้างฝั่ง server ใน action
    ts: timestamp('ts', { withTimezone: true }).notNull().defaultNow(),
    kind: text('kind').notNull(), // 'sentence' | 'vocab'
    lang: text('lang').notNull(),
    cardId: text('card_id').notNull(),
    mode: text('mode').notNull(), // 'recall' | 'speak' | 'dictation'
    grade: text('grade'), // 'again' | 'hard' | 'good' | 'easy' | null
    score: integer('score'), // 0-100 | null
    transcript: text('transcript'), // ข้อความที่พูด/พิมพ์ | null
  },
  (t) => [index().on(t.ts), index().on(t.lang, t.cardId)],
)
