"use client"

// ภาพประกอบหน้า 404 แบบโหลดทีหลัง — Next ฝัง not-found ของ root ไปกับ RSC ของทุกหน้า
// (เผื่อต้องแสดงตอนเรียก notFound()) ถ้า render <NotFoundIllustration /> ตรงๆ จาก server
// path SVG ราว 18 KB จะติดไปกับทุกการสลับหน้า → ห่อเป็น client component + next/dynamic
// ให้เหลือแค่ reference ใน RSC และโหลด chunk ของภาพเฉพาะตอนหน้า 404 แสดงจริง

import dynamic from "next/dynamic"

const NotFoundIllustration = dynamic(() => import("@pongpakbn/illustrations").then((m) => m.NotFoundIllustration))

export function NotFoundArt() {
  return <NotFoundIllustration />
}
