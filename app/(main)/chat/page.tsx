// หน้าคุยกับ AI (/chat?lang=ja) — server wrapper บาง ๆ ตาม pattern ของ app/article/page.tsx
// ไม่อ่าน DB และไม่เก็บประวัติแชท (state ของ client เท่านั้น) → ไม่ใส่ force-dynamic
// auth คุมโดย proxy.ts อยู่แล้ว (คุมทุก route) / ฟอนต์-ธีม-Toaster-SW ถูกห่อโดย app/layout.tsx อัตโนมัติ

import ChatSession from "@/components/ChatSession"
import { getT } from "@/lib/i18n/server"
import { LANG_BY_CODE } from "@/lib/languages"

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t("chat.metaTitle") }
}

// ?lang= ต้องเป็นภาษาที่เปิดใช้ (enabled) — ค่าแปลก/ไม่ส่งมา → en (เปิด /chat ตรงๆ ยังใช้ได้)
export default async function ChatPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const sp = await searchParams
  const raw = typeof sp.lang === "string" ? sp.lang : ""
  const lang = LANG_BY_CODE[raw]?.enabled ? raw : "en"
  return <ChatSession lang={lang} />
}
