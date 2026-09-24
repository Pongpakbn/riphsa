// core กลางของระบบสองภาษา (client-safe — ห้าม import next/headers ที่นี่)
// ฝั่ง server ใช้ lib/i18n/server.ts / ฝั่ง client ใช้ผ่าน components/shared/I18nProvider.tsx
// ไม่พึ่ง lib i18n ภายนอก: dictionary typed + interpolate ~20 บรรทัดก็ครบตามที่แอปต้องการ

import { en } from "./en"
import { th } from "./th"

export const LOCALES = ["en", "th"] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = "en"

// cookie เก็บภาษา UI — root layout อ่านตอน SSR เพื่อ render ภาษาที่ถูกต้องตั้งแต่ paint แรก (ไม่มี flash)
export const UI_LANG_COOKIE = "riphsa-ui-lang"

type EnDict = typeof en
// คีย์ตาม en เป๊ะ แต่ค่าเป็น string ธรรมดา — ให้ th/thai ใส่ข้อความอะไรก็ได้ที่คีย์เดียวกัน
export type Dict = { [K in keyof EnDict]: string }
export type TKey = keyof EnDict

// ดึงชื่อ {var} ออกจาก template literal type ของสตริง EN → บังคับชนิด vars ตอนเรียก t()
// (t('vault.noMatch', { query }) พิมพ์ชื่อ var ผิด = compile error)
type Placeholders<S extends string> =
  S extends `${string}{${infer P}}${infer Rest}` ? P | Placeholders<Rest> : never
type VarsFor<S extends string> =
  [Placeholders<S>] extends [never] ? undefined : Record<Placeholders<S>, string | number>

export type TFunction = <K extends TKey>(key: K, vars?: VarsFor<EnDict[K]>) => string

// แทน {var} ด้วยค่าจาก vars — var ที่ไม่รู้จักปล่อยไว้ตามเดิม (เห็นชัดใน UI ตอน debug)
export function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  )
}

export function getDict(locale: Locale): Dict {
  return locale === "th" ? th : en
}

export function createTranslator(locale: Locale): TFunction {
  const dict = getDict(locale)
  return ((key: TKey, vars?: Record<string, string | number>) =>
    interpolate(dict[key], vars)) as TFunction
}

// ค่าดิบจาก cookie/ภายนอก → Locale ที่รองรับ ('th-TH' ก็นับเป็น th, นอกนั้น en ตามค่าเริ่มต้น)
export function parseLocale(raw: string | undefined | null): Locale {
  return raw?.trim().toLowerCase().startsWith("th") ? "th" : "en"
}
