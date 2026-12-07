"use client"

import { useCallback } from 'react'
import { todayBangkok } from '@/lib/article'
import { estimatedMinutes, recordAttempt, SPEAKING_STATS_KEY, statsForDay, type SpeakingStats } from '@/lib/speaking-stats'
import { useLocalStorage } from '@/lib/use-local-storage'

// ค่าเริ่มต้นต้องเป็น reference เดิม ไม่งั้น useSyncExternalStore render วนไม่จบ
const EMPTY: SpeakingStats = { date: '', attempts: 0, passed: [] }

export function useSpeakingStats() {
  const [stored, setStored] = useLocalStorage<SpeakingStats>(SPEAKING_STATS_KEY, EMPTY)
  const today = statsForDay(stored, todayBangkok())
  const record = useCallback(
    (result?: { target: string; score: number }) => setStored((prev) => recordAttempt(prev, todayBangkok(), result)),
    [setStored],
  )
  return { attempts: today.attempts, passed: today.passed.length, minutes: estimatedMinutes(today.attempts), record }
}
