// สคีมาคลัง seed ใน Postgres — ที่เก็บคลังประโยค/คำศัพท์เริ่มต้นของทุกภาษา
// (ข้อมูลเคยฝังใน client bundle มาก่อน แล้วย้ายมาไว้ใน DB → bundle ไม่บวมตามจำนวนภาษา)
//
// id เป็นสตริงต่อภาษา เช่น '1'..'200' (en sentences), '1'..'194' (en vocab), 'mq-*' (movie quotes) — ซ้ำข้ามภาษา จึงต้องใช้ composite key (lang, id)
// field optional ใน lib/types.ts แมปเป็น: reading → nullable, tags → text[], favorite → boolean default, createdAt → timestamptz default

import { pgTable, text, boolean, real, timestamp, primaryKey, index, integer, jsonb } from 'drizzle-orm/pg-core'
import type { ArticleKeyVocab, ArticleTurn } from '@/lib/types'

// คอลัมน์สถานะทบทวน (SRS) ทั้ง 5 ตัว — nullable ทั้งชุด: ค่าว่างทั้งแถว = การ์ดใหม่ ยังไม่เคยให้คะแนน
// (เหมือน favorite/toReview ตรงที่ upsert เนื้อหาต้อง NOT set คอลัมน์พวกนี้ใน ON CONFLICT — กันแก้เนื้อหาแล้วล้างตารางทบทวน)
// แยกเป็น 5 คอลัมน์แบนแทน jsonb เพื่อ index (lang, srs_due_at) ได้ตรงๆ
function srsColumns() {
  return {
    srsIntervalDays: real('srs_interval_days'),
    srsEase: real('srs_ease'),
    srsDueAt: timestamp('srs_due_at', { withTimezone: true }),
    srsLapses: integer('srs_lapses'),
    srsLastReviewedAt: timestamp('srs_last_reviewed_at', { withTimezone: true }),
  }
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
    toReview: boolean('to_review').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    level: integer('level'), // 1=ง่าย 2=กลาง 3=ยาก — nullable: รายการที่ยังไม่ประเมินระดับ (ดู lib/level.ts)
    ...srsColumns(),
  },
  (t) => [primaryKey({ columns: [t.lang, t.id] }), index().on(t.lang), index('sentences_due_idx').on(t.lang, t.srsDueAt)],
)

export const vocab = pgTable(
  'vocab',
  {
    lang: text('lang').notNull(),
    id: text('id').notNull(),
    word: text('word').notNull(),
    // searchNorm(word) เก็บคู่กับ word ทุกครั้ง — ให้ vocabWordExists จับคู่แบบ normalized
    // ใน SQL ตรงๆ ได้ (แทนโหลด id+word ทั้งตารางมาเทียบใน JS) — nullable: แถวเก่าก่อน migration
    // (backfill ด้วย npm run db:backfill-norm)
    wordNorm: text('word_norm'),
    reading: text('reading'),
    pos: text('pos').notNull(),
    thai: text('thai').notNull(),
    example: text('example').notNull(),
    exampleThai: text('example_thai'), // คำแปลไทยของประโยคตัวอย่าง — nullable: ของเก่า/ที่ยังไม่เติม (รูปแบบเดียวกับ ArticleKeyVocab.exampleThai)
    tags: text('tags').array().notNull().default([]),
    favorite: boolean('favorite').notNull().default(false),
    toReview: boolean('to_review').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    level: integer('level'), // 1=ง่าย 2=กลาง 3=ยาก — nullable: รายการที่ยังไม่ประเมินระดับ (ดู lib/level.ts)
    ...srsColumns(),
  },
  (t) => [primaryKey({ columns: [t.lang, t.id] }), index().on(t.lang), index('vocab_norm_idx').on(t.lang, t.wordNorm), index('vocab_due_idx').on(t.lang, t.srsDueAt)],
)

// บันทึกการทบทวนรายวันต่อภาษา — เขียน (สะสม) ใน action เดียวกับ applyReviewGrades
// เอาไว้ตอบ "วันนี้ทบทวนไปกี่ใบ/ตัวเลขใหม่กี่ใบ" + ต่อยอด streak ในอนาคต (PR ถัดไปของ roadmap)
// date = "YYYY-MM-DD" เวลา Asia/Bangkok เก็บเป็นข้อความ (ตามธรรมเนียม articles.date กันบั๊ก timezone)
export const reviewLog = pgTable(
  'review_log',
  {
    lang: text('lang').notNull(),
    date: text('date').notNull(),
    reviewCount: integer('review_count').notNull().default(0), // การ์ดที่ให้คะแนนรวม
    newCount: integer('new_count').notNull().default(0), // ในจำนวนนั้น เป็นการ์ดใหม่ (เพิ่งเข้าระบบ) กี่ใบ
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.lang, t.date] })],
)

// บทความอ่านรายวัน — Gemini เขียนวันละ 1 เรื่อง (ภาษาอังกฤษระดับ easy) เก็บถาวรให้อ่านซ้ำได้ฟรี
// id = `${date}-${level}` เช่น "2026-09-02-easy" (ตัวคั่นเป็น "-" เพราะ assertKey ห้าม ":")
// → PK (lang, id) คือกลไก "1 เรื่อง/วัน/ระดับ" โดยตัวมันเอง ไม่ต้องมี unique แยก
// date/level แยกเป็น column (denormalize) เพื่อ order by date ตอนดึงเรื่องล่าสุดกันซ้ำ และรองรับหลายระดับในอนาคต
// paragraphs/keyVocab เป็น jsonb — เนื้อหามาจากโมเดล โครงสร้างถูก clamp แล้วฝั่ง lib/article.ts ก่อนเขียน
export const articles = pgTable(
  'articles',
  {
    lang: text('lang').notNull(),
    id: text('id').notNull(),
    date: text('date').notNull(), // "2026-09-02" — เวลา Asia/Bangkok เก็บเป็นข้อความ กันบั๊ก timezone
    level: text('level').notNull().default('easy'),
    title: text('title').notNull(),
    topic: text('topic').notNull().default(''),
    type: text('type').notNull(),
    wordCount: integer('word_count').notNull().default(0),
    paragraphs: jsonb('paragraphs').$type<string[]>().notNull(),
    // บทพูดแบบโครงสร้างของ dialogue รุ่นใหม่ — nullable: row เก่า/prose = NULL → render เป็นย่อหน้า
    turns: jsonb('turns').$type<ArticleTurn[]>(),
    keyVocab: jsonb('key_vocab').$type<ArticleKeyVocab[]>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.lang, t.id] }), index().on(t.lang, t.date)],
)
