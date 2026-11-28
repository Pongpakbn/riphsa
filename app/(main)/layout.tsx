// โครงร่วมของหน้าหลัก (คลัง / ทบทวน / บทความ / คุย AI) — route group (main) ไม่เปลี่ยน URL
// แถบเมนูอยู่ที่นี่ที่เดียว: layout ไม่ re-render ตอนเปลี่ยนหน้า → เมนูค้างอยู่ มีแค่เนื้อหาที่สลับ
// (loading.tsx ในกลุ่มนี้จึงครอบเฉพาะเนื้อหา ไม่ใช่ทั้งจอ) — /login และ /offline อยู่นอกกลุ่ม ไม่มีเมนู

import { AppShell } from "@/components/layout/AppShell"

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>
}
