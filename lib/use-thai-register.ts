"use client"

// รูปผู้พูดของคำแปลไทย (ผู้ชาย ผม/ครับ ↔ ผู้หญิง ฉัน/ค่ะ) ที่ผู้ใช้เลือกทั้งแอป
// เก็บใน localStorage ข้าม session — sync ข้ามแท็บอัตโนมัติผ่าน storage event ของ useLocalStorage
// (ค่าเป็นแค่ "วิธีแสดงผล" — ข้อมูลในคลัง/DB ยังเป็นรูปผู้ชาย canonical เสมอ)

import { useCallback } from 'react'
import { useLocalStorage } from '@/lib/use-local-storage'
import {
  DEFAULT_THAI_REGISTER,
  THAI_REGISTER_KEY,
  normalizeStoredThaiRegister,
  type ThaiRegister,
} from '@/lib/thai-register'

export function useThaiRegister(): [ThaiRegister, (register: ThaiRegister) => void] {
  // อ่านค่าแล้ว normalize — ค่าเพี้ยนจากการแก localStorage มือกลับเป็น default
  // (แค่ normalize ตอนอ่าน ไม่เขียนกลับ — เขียนกลับจะเด้ง storage event ที่ตัวเองฟังอยู่ จน loop)
  const [stored, setStored] = useLocalStorage<ThaiRegister>(THAI_REGISTER_KEY, DEFAULT_THAI_REGISTER)
  const register = normalizeStoredThaiRegister(stored)

  const setRegister = useCallback((next: ThaiRegister) => setStored(next), [setStored])

  return [register, setRegister] as const
}
