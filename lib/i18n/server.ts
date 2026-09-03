// ทางเข้า i18n ฝั่ง server (Server Component / generateMetadata)
// แยกจาก index.ts เพราะ cookies() ใช้ได้เฉพาะฝั่ง server (Next 16: เป็น async)

import "server-only"
import { cookies } from "next/headers"
import { UI_LANG_COOKIE, parseLocale, createTranslator, type Locale, type TFunction } from "./index"

export async function getLocale(): Promise<Locale> {
  return parseLocale((await cookies()).get(UI_LANG_COOKIE)?.value)
}

export async function getT(): Promise<{ locale: Locale; t: TFunction }> {
  const locale = await getLocale()
  return { locale, t: createTranslator(locale) }
}
