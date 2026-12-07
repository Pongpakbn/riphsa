"use client"

// ค่าตั้งของโหมดทบทวนที่ผู้เรียนเลือกเอง (จำนวนการ์ดใหม่ต่อวัน + เป้าทบทวนต่อวัน)
// เก็บใน localStorage ข้าม session — sync ข้ามแท็บอัตโนมัติผ่าน storage event ของ useLocalStorage

import { useCallback } from 'react'
import { useLocalStorage } from '@/lib/use-local-storage'
import {
  DEFAULT_DAILY_GOAL,
  DEFAULT_NEW_PER_DAY,
  DAILY_GOAL_KEY,
  NEW_PER_DAY_KEY,
  normalizeStoredDailyGoal,
  normalizeStoredNewPerDay,
  type DailyGoal,
  type NewPerDay,
} from '@/lib/review-settings'
import { REVIEW_MODE_KEY, normalizeReviewMode, type ReviewMode } from '@/lib/review-speak'

export function useNewPerDay(): [NewPerDay, (n: NewPerDay) => void] {
  // อ่านค่าแล้ว normalize — ค่าเพี้ยนจากการแก localStorage มือกลับเป็น default
  const [stored, setStored] = useLocalStorage<NewPerDay>(NEW_PER_DAY_KEY, DEFAULT_NEW_PER_DAY)
  const newPerDay = normalizeStoredNewPerDay(stored)

  const setNewPerDay = useCallback((next: NewPerDay) => setStored(next), [setStored])

  return [newPerDay, setNewPerDay] as const
}

// โหมดทบทวนที่เลือกล่าสุด (พลิก/พิมพ์/พูด) — จำข้าม session
export function useReviewMode(): [ReviewMode, (m: ReviewMode) => void] {
  const [stored, setStored] = useLocalStorage<ReviewMode>(REVIEW_MODE_KEY, 'flip')
  const setMode = useCallback((next: ReviewMode) => setStored(next), [setStored])
  return [normalizeReviewMode(stored), setMode] as const
}

export function useDailyGoal(): [DailyGoal, (n: DailyGoal) => void] {
  const [stored, setStored] = useLocalStorage<DailyGoal>(DAILY_GOAL_KEY, DEFAULT_DAILY_GOAL)
  const dailyGoal = normalizeStoredDailyGoal(stored)

  const setDailyGoal = useCallback((next: DailyGoal) => setStored(next), [setStored])

  return [dailyGoal, setDailyGoal] as const
}

// กด "เริ่มแบบฟัง" จากหน้าฝึก → รอบถัดไปเปิดโหมดฟังไว้ให้ (ใช้ครั้งเดียว ล้างตอนเริ่มรอบ)
export function useListenOnce() {
  return useLocalStorage<boolean>('riphsa:review-listen-once', false)
}
