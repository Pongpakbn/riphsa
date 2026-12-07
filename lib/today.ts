// ข้อมูลของแผง "วันนี้" บนหน้าคลัง + สถานะความจำของการ์ด — pure ทั้งไฟล์ (ไม่มี React/DB) เทสต์ได้ตรง
// - memoryStatus: ใหม่ / กำลังจำ / จำได้แล้ว จากสถานะ SRS (เกณฑ์เดียวทั้งแอป: แผงวันนี้ ป้ายบนการ์ด กระเบื้องสถานการณ์)
// - todayQueueCount: จำนวนการ์ดที่รอบ "ค้างวันนี้" จะเสิร์ฟ (ตรงกับ scope "due" ของหน้าทบทวน)
// - situations: หมวดสถานการณ์จาก category ของประโยค พร้อม % ที่จำได้แล้ว
// - phraseOfDay: ประโยคเด่นประจำวัน — สุ่มแบบคงที่ตามวันที่ (ทั้งวันเห็นประโยคเดิม)

import { isDue } from '@/lib/srs'
import { unitNumber } from '@/lib/starter-path'
import type { TFunction } from '@/lib/i18n'
import type { LangData, Sentence, SrsState } from '@/lib/types'

export type MemoryStatus = 'new' | 'learning' | 'known'

// เว้นรอบทบทวนตั้งแต่ 21 วันขึ้นไป = "จำได้แล้ว" (เกณฑ์ mature card ของ Anki)
export const KNOWN_INTERVAL_DAYS = 21
// เวลาเฉลี่ยต่อการ์ดโดยประมาณ (วินาที) — ใช้บอก "~6 นาที" ให้ผู้เรียนกล้าเริ่ม
export const SECONDS_PER_CARD = 20

export function memoryStatus(item: { srs?: SrsState }): MemoryStatus {
  if (!item.srs) return 'new'
  return item.srs.intervalDays >= KNOWN_INTERVAL_DAYS ? 'known' : 'learning'
}

export function memoryCounts(data: LangData): Record<MemoryStatus, number> {
  const counts: Record<MemoryStatus, number> = { new: 0, learning: 0, known: 0 }
  for (const s of data.sentences) counts[memoryStatus(s)]++
  for (const v of data.vocab) counts[memoryStatus(v)]++
  return counts
}

// การ์ดถึงกำหนด + การ์ดใหม่ไม่เกิน cap ต่อวัน — สูตรเดียวกับ totalDue ใน ReviewSession / buildDeck scope "due"
export function todayQueueCount(data: LangData, newPerDay: number, now: Date = new Date()): number {
  const items = [...data.sentences, ...data.vocab]
  const due = items.filter((i) => isDue(i, now)).length
  const fresh = items.filter((i) => !i.srs).length
  return due + Math.min(fresh, Math.max(0, newPerDay))
}

export function estimateMinutes(cards: number): number {
  return cards <= 0 ? 0 : Math.max(1, Math.round((cards * SECONDS_PER_CARD) / 60))
}

export type Situation = { id: string; count: number; known: number }

// กลุ่มจาก category ของประโยค: หน่วยเรียงตามเลขหน่วย ที่เหลือเรียงตามจำนวนมาก→น้อย (เท่ากันเรียงตามชื่อ)
// ประโยคไม่มี category ไม่นับเป็นหมวด — ยังเห็นได้ในหมวด "ทั้งหมด"
export function situations(sentences: Sentence[]): Situation[] {
  const map = new Map<string, Situation>()
  for (const s of sentences) {
    const id = s.category?.trim()
    if (!id) continue
    const cur = map.get(id) ?? { id, count: 0, known: 0 }
    cur.count++
    if (memoryStatus(s) === 'known') cur.known++
    map.set(id, cur)
  }
  const rank = (id: string) => unitNumber(id) ?? Number.MAX_SAFE_INTEGER
  return [...map.values()].sort((a, b) => rank(a.id) - rank(b.id) || b.count - a.count || a.id.localeCompare(b.id))
}

// hash สตริงแบบ FNV-1a 32 บิต — แค่ต้องการเลขคงที่ต่อวันที่ ไม่ใช่ความปลอดภัย
function hash(str: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

// ประโยคประจำวัน: เลือกจากประโยคที่ยังไม่ "จำได้แล้ว" ก่อน (ได้เรียนจริง) — หมดแล้วค่อยเลือกจากทั้งหมด
// เรียงตาม id ก่อนเลือก ให้ผลไม่ขึ้นกับลำดับที่ DB ส่งมา
export function phraseOfDay(sentences: Sentence[], date: string): Sentence | undefined {
  const fresh = sentences.filter((s) => memoryStatus(s) !== 'known')
  const pool = [...(fresh.length ? fresh : sentences)].sort((a, b) => a.id.localeCompare(b.id))
  if (pool.length === 0) return undefined
  return pool[hash(date) % pool.length]
}

export type DayPart = 'morning' | 'afternoon' | 'evening'

// ช่วงของวันตามเวลาไทย (UTC+7) — ใช้เลือกคำทักทาย
export function dayPartBangkok(now: Date = new Date()): DayPart {
  const h = (now.getUTCHours() + 7) % 24
  return h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 17 ? 'afternoon' : 'evening'
}

// ป้ายชื่อหมวดสถานการณ์ — category ที่รู้จัก map เป็นคีย์แปล, ที่ไม่รู้จัก (ภาษาอื่น/ผู้ใช้ตั้งเอง) แสดงชื่อดิบ
const SITUATION_KEYS = {
  intro: 'situation.intro',
  daily: 'situation.daily',
  restaurant: 'situation.restaurant',
  shopping: 'situation.shopping',
  travel: 'situation.travel',
  hotel: 'situation.hotel',
  work: 'situation.work',
  phone: 'situation.phone',
  health: 'situation.health',
  weather: 'situation.weather',
} as const

export type SituationKey = (typeof SITUATION_KEYS)[keyof typeof SITUATION_KEYS]

export function situationKey(id: string): SituationKey | null {
  return (SITUATION_KEYS as Record<string, SituationKey>)[id] ?? null
}

// ป้ายของ category: หน่วย -> "หน่วย N", สถานการณ์ที่รู้จัก -> ชื่อแปล, อื่นๆ ชื่อดิบ
export function categoryLabel(id: string, t: TFunction): string {
  const n = unitNumber(id)
  if (n !== null) return t('path.unit', { n })
  const key = situationKey(id)
  return key ? t(key) : id
}

// ---- คำยาก (leech แบบ Anki) ----
// ลืมของที่เคยจำได้ตั้งแต่ 5 ครั้งขึ้นไป = วิธีจำปัจจุบันไม่เวิร์ก ควรแก้การ์ด (เพิ่มตัวอย่าง/คำแปลที่ชัดขึ้น)
// Anki ตั้ง 8 — คลังของเราเล็กและเน้นประโยคใช้จริง จึงเตือนเร็วกว่า
export const LEECH_LAPSES = 5
// ค่าพิเศษของตัวกรองหมวดในแถบซ้าย — ไม่ชนกับ category จริง (category ไม่มีขีดล่างนำหน้า)
export const LEECH_FILTER = '__leech'

export function isLeech(item: { srs?: SrsState }): boolean {
  return (item.srs?.lapses ?? 0) >= LEECH_LAPSES
}

export function leechCount(data: LangData): number {
  return data.sentences.filter(isLeech).length + data.vocab.filter(isLeech).length
}
