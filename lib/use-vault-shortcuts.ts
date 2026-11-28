"use client"

// คีย์ลัดหน้าคลัง: "/" = โฟกัสช่องค้นหา, "n" = เพิ่มรายการใหม่ (ตามคลังที่กำลังดู)
// ข้ามตอนกำลังพิมพ์ หรือมี dialog เปิดอยู่ (blocked) — กัน n// ไปสั่งอะไรที่อยู่หลัง modal
// useEffectEvent: handler อ่าน blocked/onAdd ล่าสุดเสมอ ผูก listener ครั้งเดียว (ไม่ถอด/ผูกใหม่ทุก render)

import { useEffect, useEffectEvent } from 'react'

export function useVaultShortcuts({ blocked, searchInputId, onAdd }: { blocked: boolean; searchInputId: string; onAdd: () => void }) {
  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (blocked) return
    // dialog/แผงของ AppShell (ตั้งค่า, จดด่วน ฯลฯ) ไม่ได้อยู่ใน state ของหน้า → ดูจาก DOM ว่ามี dialog เปิดอยู่ไหม
    if (document.querySelector('[role="dialog"][data-state="open"]')) return
    const target = e.target as HTMLElement | null
    const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    if (typing) return
    if (e.key === '/') {
      e.preventDefault()
      document.getElementById(searchInputId)?.focus()
    } else if (e.key === 'n' || e.key === 'N') {
      e.preventDefault()
      onAdd()
    }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => onKeyDown(e)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
