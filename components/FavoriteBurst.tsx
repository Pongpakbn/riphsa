"use client"

// ระเบิด sparkle สี indigo ออกจากจุดศูนย์กลาง ~0.55s — เอฟเฟกต์ดีใจเล็กๆ ตอนกดดาวโปรด
// mount/unmount คุมด้วย parent (prop `show`) — ทุกครั้งที่ show สลับ false→true particle จะรีเมาท์และเล่น animation ใหม่
// (keyframe `riphsa-spark` อยู่ใน globals.css — translate -50%/-50% เพื่อจัดกึ่งกลางที่จุดกำเนิด)

import type { CSSProperties } from "react"

type Particle = { dx: number; dy: number; delay: number; size: number }

// สุ่มทิศทาง/ระยะ ครั้งเดียวตอนโหลดโมดูล → burst ดูสดใสแต่ stable ไม่กระตุกตอน re-render
const PARTICLES: Particle[] = Array.from({ length: 8 }, (_, i) => {
  const angle = (i / 8) * Math.PI * 2 + (Math.random() - 0.5) * 0.5
  const dist = 14 + Math.random() * 8 // เล็กพอที่จะไม่โดน overflow-hidden ของการ์ดตัดเยอะ
  return {
    dx: Math.cos(angle) * dist,
    dy: Math.sin(angle) * dist,
    delay: Math.random() * 0.06,
    size: 4 + Math.random() * 3,
  }
})

export default function FavoriteBurst({ show }: { show: boolean }) {
  if (!show) return null
  return (
    <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 z-10">
      {PARTICLES.map((p, i) => {
        const style: CSSProperties = {
          width: p.size,
          height: p.size,
          animation: `riphsa-spark 0.55s ease-out ${p.delay}s both`,
        }
        // CSS custom property ไม่อยู่ใน type CSSProperties เลย assign ทีหลังเพื่อให้ TS ไม่บ่น
        Object.assign(style, { "--dx": `${p.dx}px`, "--dy": `${p.dy}px` })
        return <span key={i} className="absolute left-1/2 top-1/2 block rounded-[1px] bg-primary" style={style} />
      })}
    </span>
  )
}
