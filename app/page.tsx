// Server Component (ไม่มี "use client") — อ่านคลังทั้งหมด (seed + ของที่ผู้ใช้เพิ่ม) จาก DB ตอน render ฝั่ง server
// แล้วส่งเข้า client app เป็น prop `seed` → seed อยู่ใน RSC payload/SSR HTML ไม่ได้ไปอยู่ใน client bundle
// ดู getAllCorpus() ใน lib/db/queries.ts (try/catch คืน {} ถ้า DB ล่ม)

import { getAllCorpus } from "@/lib/db/queries"
import RiPhSaApp from "@/components/RiPhSaApp"

// บังคับ dynamic — ไม่ใช่ static prerender เพราะข้อมูลต้องอ่านจาก DB ทุก request
// (Server Actions ที่เขียน DB เรียก revalidatePath('/') → refresh ที่นี่)
export const dynamic = 'force-dynamic'

export default async function Page() {
  // seed (คลัง) อ่านจาก DB → refresh ตอน revalidate ด้วย
  const seed = await getAllCorpus()
  return <RiPhSaApp seed={seed} />
}
