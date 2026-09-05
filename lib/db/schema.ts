// สคีมาคลัง seed ใน Postgres — ที่เก็บคลังประโยค/คำศัพท์เริ่มต้นของทุกภาษา
// (ข้อมูลเคยฝังใน client bundle มาก่อน แล้วย้ายมาไว้ใน DB → bundle ไม่บวมตามจำนวนภาษา)
//
// id เป็นสตริงต่อภาษา เช่น '1'..'200' (en sentences), '1'..'194' (en vocab), 'mq-*' (movie quotes) — ซ้ำข้ามภาษา จึงต้องใช้ composite key (lang, id)
// field optional ใน lib/types.ts แมปเป็น: reading → nullable, tags → text[], favorite → boolean default, createdAt → timestamptz default

import { pgTable, text, boolean, timestamp, primaryKey, index, integer, jsonb } from 'drizzle-orm/pg-core'
import type { ArticleKeyVocab } from '@/lib/types'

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
    toReview: boolean('to_review').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.lang, t.id] }), index().on(t.lang)],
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
    keyVocab: jsonb('key_vocab').$type<ArticleKeyVocab[]>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.lang, t.id] }), index().on(t.lang, t.date)],
)
