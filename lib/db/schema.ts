// สคีมาคลัง seed ใน Postgres — ที่เก็บคลังประโยค/คำศัพท์เริ่มต้นของทุกภาษา
// (ข้อมูลเคยฝังใน client bundle มาก่อน แล้วย้ายมาไว้ใน DB → bundle ไม่บวมตามจำนวนภาษา)
//
// id ในข้อมูลเป็น '1'..'12' ต่อภาษา (ซ้ำข้ามภาษา) จึงต้องใช้ composite key (lang, id)
// field optional ใน lib/types.ts แมปเป็น: reading → nullable, tags → text[], favorite → boolean default, createdAt → timestamptz default

import { pgTable, text, boolean, timestamp, primaryKey, index } from 'drizzle-orm/pg-core'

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
