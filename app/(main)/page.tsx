// Server Component (ไม่มี "use client") — preload เฉพาะคลังของภาษาเริ่มต้น (en) ตอน render ฝั่ง server
// ภาษาอื่นโหลดทีหลังผ่าน loadLangCorpus Server Action เมื่อผู้ใช้เลือก (กัน payload บวมตามจำนวนภาษา)
// รูปร่าง LangData เดียว (ไม่ใช่ Record) ส่งเข้า client app เป็น prop `seed` → อยู่ใน RSC payload/SSR HTML
// ใช้ getLangCorpusStrict (ไม่กลืน error) — DB ล่มตอนแรก → ส่ง seedFailed ให้ client โชว์ปุ่มลองใหม่
// แทน empty state ที่หลอนว่า "ยังไม่มีประโยค" (ดู lib/db/queries.ts)

import { getLangCorpusStrict, getReviewLogStrict } from "@/lib/db/queries"
import { compactCorpus } from "@/lib/compact-corpus"
import type { ReviewLogEntry } from "@/lib/streak"
import RiPhSaApp from "@/components/RiPhSaApp"
import type { LangData } from "@/lib/types"

// ภาษาเริ่มต้นที่จะ preload ฝั่ง server (ตรงกับ default activeCode ใน RiPhSaApp)
const DEFAULT_LANG = 'en'

// บังคับ dynamic — ไม่ใช่ static prerender เพราะข้อมูลต้องอ่านจาก DB ทุก request
// (Server Actions ที่เขียน DB เรียก revalidatePath('/') → refresh ที่นี่)
export const dynamic = 'force-dynamic'

export default async function Page() {
  // preload เฉพาะภาษาเริ่มต้น — ภาษาอื่นโหลด on-demand เมื่อผู้ใช้สลับ
  let seed: LangData
  let seedFailed = false
  try {
    seed = compactCorpus(await getLangCorpusStrict(DEFAULT_LANG))
  } catch (err) {
    console.error('[riphsa] โหลด seed ล้มเหลว:', err)
    seed = { sentences: [], vocab: [] }
    seedFailed = true
  }
  // ปูมทบทวน → streak บนแผง "วันนี้" — ล้มได้โดยไม่กระทบคลัง (แค่ไม่โชว์ streak)
  let reviewLog: ReviewLogEntry[] = []
  try {
    reviewLog = await getReviewLogStrict()
  } catch (err) {
    console.error('[riphsa] โหลด review_log บนหน้าคลังล้มเหลว:', err)
  }
  return <RiPhSaApp seed={seed} defaultLang={DEFAULT_LANG} seedFailed={seedFailed} reviewLog={reviewLog} />
}
