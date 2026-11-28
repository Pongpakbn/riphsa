// หน้าอ่านบทความรายวัน (/article?lang=ja) — server wrapper บาง ๆ ตาม pattern ของ app/page.tsx
// ไม่อ่าน DB ตอน render (บทความดึงผ่าน ensureTodayArticle action ฝั่ง client) → ไม่ใส่ force-dynamic
// และเป็นไปตามกฎ docs: ห้ามเจนบทความ (side-effect + quota) ระหว่าง render — เจนเมื่อผู้ใช้เปิดหน้าเท่านั้น
// auth คุมโดย proxy.ts อยู่แล้ว (คุมทุก route) / ฟอนต์-ธีม-Toaster-SW ถูกห่อโดย app/layout.tsx อัตโนมัติ

import ArticleReader from "@/components/ArticleReader"
import { getT } from "@/lib/i18n/server"
import { isArticleLang } from "@/lib/article"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("article.metaTitle") }
}

// searchParams เป็น Promise ใน Next 16 — ภาษาบทความมาจาก ?lang= (ลิงก์จากหน้าหลักส่งภาษาที่เลือกอยู่มาเสมอ)
// ค่าที่ไม่ผ่าน whitelist (รวมไม่ส่งมาเลย) → en — เปิด /article ตรงๆ ยังอ่านได้ ไม่ต้องพังหน้า
export default async function ArticlePage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const sp = await searchParams
  const raw = typeof sp.lang === "string" ? sp.lang : ""
  const lang = isArticleLang(raw) ? raw : "en"
  return <ArticleReader lang={lang} />
}
