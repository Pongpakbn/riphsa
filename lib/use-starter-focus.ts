"use client"

// บทที่ผู้เรียนเลือกเองต่อภาษา — ค่าว่าง = อัตโนมัติ

import { useLocalStorage } from '@/lib/use-local-storage'

export function useStarterFocus(lang: string) {
  const [stored, setFocus] = useLocalStorage<string>(`riphsa:starter-focus:${lang}`, '')
  return [typeof stored === 'string' ? stored : '', setFocus] as const
}
