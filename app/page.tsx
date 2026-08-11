// Server Component (ไม่มี "use client") — preload เฉพาะคลังของภาษาเริ่มต้น (en) ตอน render ฝั่ง server
// ภาษาอื่นโหลดทีหลังผ่าน loadLangCorpus Server Action เมื่อผู้ใช้เลือก (กัน payload บวมตามจำนวนภาษา)
// รูปร่าง LangData เดียว (ไม่ใช่ Record) ส่งเข้า client app เป็น prop `seed` → อยู่ใน RSC payload/SSR HTML
// ดู getLangCorpus() ใน lib/db/queries.ts (try/catch คืน empty ถ้า DB ล่ม)

import { getLangCorpus } from "@/lib/db/queries"
import RiPhSaApp from "@/components/RiPhSaApp"

// ภาษาเริ่มต้นที่จะ preload ฝั่ง server (ตรงกับ default activeCode ใน RiPhSaApp)
const DEFAULT_LANG = 'en'

// บังคับ dynamic — ไม่ใช่ static prerender เพราะข้อมูลต้องอ่านจาก DB ทุก request
// (Server Actions ที่เขียน DB เรียก revalidatePath('/') → refresh ที่นี่)
export const dynamic = 'force-dynamic'

export default async function Page() {
  // preload เฉพาะภาษาเริ่มต้น — ภาษาอื่นโหลด on-demand เมื่อผู้ใช้สลับ
  const seed = await getLangCorpus(DEFAULT_LANG)
  return <RiPhSaApp seed={seed} defaultLang={DEFAULT_LANG} />
}
