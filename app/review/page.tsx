// หน้าทบทวน flashcard (/review?lang=ja) — server wrapper บางๆ ตาม pattern ของ app/page.tsx
// อ่านคลังของภาษาใน URL + ปูมทบทวนตอน render (คลังทั้งก้อนฝังมากับ RSC payload — deck สร้างฝั่ง client ใน ReviewSession)
// auth คุมโดย proxy.ts ทุก route / ฟอนต์-ธีม-Toaster-SW ห่อโดย app/layout.tsx อัตโนมัติ
// force-dynamic เพราะอ่าน DB ทุก request — applyReviewGrades เรียก revalidatePath('/review') ให้ค่า due สดหลังจบรอบ

import ReviewSession from "@/components/ReviewSession"
import { getT } from "@/lib/i18n/server"
import { getLangCorpusStrict, getReviewLogStrict } from "@/lib/db/queries"
import { compactCorpus } from "@/lib/compact-corpus"
import { LANG_BY_CODE } from "@/lib/languages"
import type { ReviewLogEntry } from "@/lib/streak"
import type { LangData } from "@/lib/types"

// whitelist ภาษาที่เปิดใช้งานจริง — ค่าอื่น (รวมไม่ส่ง ?lang=) กลับไป en เข้า /review ตรงๆ ได้
const DEFAULT_LANG = "en"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("review.metaTitle") }
}

export const dynamic = "force-dynamic"

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const sp = await searchParams
  const raw = typeof sp.lang === "string" ? sp.lang : ""
  const lang = LANG_BY_CODE[raw]?.enabled ? raw : DEFAULT_LANG

  // DB ล่มไม่ crash ทั้งหน้า — ส่ง loadFailed ไปโชว์การ์ด error + ลองใหม่ (เหมือน seedFailed ของหน้าคลัง)
  let corpus: LangData = { sentences: [], vocab: [] }
  let loadFailed = false
  try {
    corpus = compactCorpus(await getLangCorpusStrict(lang))
  } catch (err) {
    console.error("[riphsa] โหลดคลังสำหรับหน้าทบทวนล้มเหลว:", err)
    loadFailed = true
  }
  // ปูมล้ม = streak/เป้าวันนี้หายไป แต่รอบทบทวนยังเล่นได้ — ไม่ถือเป็น loadFailed
  let reviewLog: ReviewLogEntry[] = []
  try {
    reviewLog = await getReviewLogStrict()
  } catch (err) {
    console.error("[riphsa] โหลด review_log บนหน้าทบทวนล้มเหลว:", err)
  }

  return <ReviewSession lang={lang} corpus={corpus} reviewLog={reviewLog} loadFailed={loadFailed} />
}
