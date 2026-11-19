// rate limit ฝั่ง server สำหรับ action ที่เรียก Gemini (lookupOnline / rephrase)
// — บังคับจริงที่ server แทน cap ฝั่ง client (lib/ai-budget.ts) ที่ลบ/แก้ localStorage ก็ข้ามได้
//
// แยกเป็น module ต่างหากเพราะ lib/gemini.ts เป็น 'use server' — export อะไรจากที่นั่น
// กลายเป็น endpoint สาธารณะที่ใครก็เรียกได้ จึงห้ามเอา limiter ไป export ที่นั่น
//
// ข้อจำกัด (เหมือน login): state อยู่ใน process เดียว — บน serverless ที่ spawn หลาย instance
// ไม่ได้แชร์กัน = ป้องกันเบื้องต้น/ต่อ instance (defense in depth) โควต้าจริงยังอยู่ที่ Google

import 'server-only'
import { headers } from 'next/headers'
// งบร่วมของทั้ง lookupOnline + rephrase ต่อ IP — ค่าชุดเดียวกับ cap ฝั่ง client (lib/ai-budget.ts)
import {
  AI_DAY_MS as DAY_MS,
  AI_MAX_PER_DAY as MAX_PER_DAY,
  AI_MAX_PER_WINDOW as MAX_PER_WINDOW,
  AI_WINDOW_MS as WINDOW_MS,
} from '@/lib/ai-budget-limits'
import type { TFunction } from '@/lib/i18n'

const MAX_TRACKED_IPS = 100 // cap key กัน memory โต

type IpState = { times: number[] }
const states = new Map<string, IpState>()

function stateFor(key: string): IpState {
  let st = states.get(key)
  if (!st) {
    // ทิ้ง entry เก่าสุดก่อนสร้างใหม่ (Map เก็บ insertion order) — แบบเดียวกับ login limiter
    if (states.size >= MAX_TRACKED_IPS) {
      const oldest = states.keys().next().value
      if (oldest !== undefined) states.delete(oldest)
    }
    st = { times: [] }
    states.set(key, st)
  }
  return st
}

// key ตาม IP — เอา XFF ตัวสุดท้าย (ตัวที่ platform proxy append ท้าย ปลอมยากกว่าตัวหน้า)
// dev ในเครื่องไม่มี header → 'local' (logic เดียวกับ rateLimitKey ใน app/login/actions.ts)
async function ipKey(): Promise<string> {
  const fwd = (await headers()).get('x-forwarded-for')
  const parts = fwd?.split(',').map((s) => s.trim()).filter(Boolean)
  return parts?.[parts.length - 1] ?? 'local'
}

type Outcome = { ok: true } | { ok: false; message: string }

// ตรวจ + บันทึก 1 ครั้งในเรียกเดียว — ข้อความจาก dictionary เดียวกับฝั่ง client (errors.rateWindow/rateDay)
// (สองฝั่งคงคำเดียวกันเสมอโดยโครงสร้าง — คนที่ลบ localStorage ไปแก้ cap ฝั่ง client จะเจอของแท้ตรงนี้)
export async function checkGeminiBudget(t: TFunction): Promise<Outcome> {
  const st = stateFor(await ipKey())
  const now = Date.now()
  st.times = st.times.filter((ts) => now - ts < DAY_MS)
  const inWindow = st.times.filter((ts) => now - ts < WINDOW_MS)
  if (inWindow.length >= MAX_PER_WINDOW) {
    const wait = Math.ceil((WINDOW_MS - (now - inWindow[0])) / 1000)
    return { ok: false, message: t('errors.rateWindow', { wait }) }
  }
  if (st.times.length >= MAX_PER_DAY) {
    return { ok: false, message: t('errors.rateDay') }
  }
  st.times.push(now)
  return { ok: true }
}
