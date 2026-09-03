// หน้าอ่านบทความรายวัน (/article) — server wrapper บาง ๆ ตาม pattern ของ app/page.tsx
// ไม่อ่าน DB ตอน render (บทความดึงผ่าน ensureTodayArticle action ฝั่ง client) → ไม่ใส่ force-dynamic
// และเป็นไปตามกฎ docs: ห้ามเจนบทความ (side-effect + quota) ระหว่าง render — เจนเมื่อผู้ใช้เปิดหน้าเท่านั้น
// auth คุมโดย proxy.ts อยู่แล้ว (คุมทุก route) / ฟอนต์-ธีม-Toaster-SW ถูกห่อโดย app/layout.tsx อัตโนมัติ

import ArticleReader from "@/components/ArticleReader"
import { getT } from "@/lib/i18n/server"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("article.metaTitle") }
}

export default function ArticlePage() {
  return <ArticleReader />
}
