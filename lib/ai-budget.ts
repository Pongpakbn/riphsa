"use client"

// ป้องกันเผาโควต้า Gemini โดยไม่ได้ตั้งใจ — จำกัดเรทฝั่ง client (soft cap)
// ไม่ใช่ security แท้จริง (quota จริงยังอยู่ที่ Google) — แค่กันกดรัว/ลูป/ลืมปิด
// ทำงานฝั่ง browser (อ่าน/เขียน localStorage) — เรียกก่อนการเรียก Gemini ทุกครั้ง
// ข้อความจาก dictionary (errors.*) — รับ t จากผู้เรียก (lib ห้าม import จาก components/)

import {
  AI_DAY_MS as DAY_MS,
  AI_MAX_PER_DAY as MAX_PER_DAY,
  AI_MAX_PER_WINDOW as MAX_PER_WINDOW,
  AI_WINDOW_MS as WINDOW_MS,
} from '@/lib/ai-budget-limits'
import type { TFunction } from '@/lib/i18n'

const KEY = 'riphsa:ai-calls'

type Outcome = { ok: true } | { ok: false; message: string }

function readTimes(): number[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(KEY)
    const arr = raw ? (JSON.parse(raw) as number[]) : []
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}

function writeTimes(ts: number[]) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(KEY, JSON.stringify(ts))
  } catch {
    /* ไม่สำคัญ — ล้มเงียบๆ */
  }
}

// เช็คว่าเรียก Gemini ได้อีกไหม — {ok:true} หรือ {ok:false, message}
export function checkAiBudget(t: TFunction): Outcome {
  if (typeof window === 'undefined') return { ok: true }
  const now = Date.now()
  const all = readTimes().filter((ts) => now - ts < DAY_MS)
  const inWindow = all.filter((ts) => now - ts < WINDOW_MS)
  if (inWindow.length >= MAX_PER_WINDOW) {
    const wait = Math.ceil((WINDOW_MS - (now - inWindow[0])) / 1000)
    return { ok: false, message: t('errors.rateWindow', { wait }) }
  }
  if (all.length >= MAX_PER_DAY) {
    return { ok: false, message: t('errors.rateDay') }
  }
  return { ok: true }
}

// จำนวนครั้งที่เรียก Gemini ใน 24 ชม.ล่าสุด (นับจากเครื่องนี้) + เพดานต่อวัน — ไว้โชว์ในแผงตั้งค่า
export function aiUsageToday(): { used: number; max: number } {
  const now = Date.now()
  return { used: readTimes().filter((ts) => now - ts < DAY_MS).length, max: MAX_PER_DAY }
}

// บันทึกว่าเรียก Gemini ไป 1 ครั้ง — เรียกหลังผ่าน checkAiBudget แล้ว (ก่อน/หลัง fetch ก็ได้)
export function recordAiCall() {
  if (typeof window === 'undefined') return
  const now = Date.now()
  const all = readTimes().filter((t) => now - t < DAY_MS)
  all.push(now)
  writeTimes(all)
}
