// ป้ายวัน/เดือนแบบย่อที่ "ตายตัว" ต่อภาษา UI — ไม่ใช้ Intl เพราะ ICU ของ Node (server) กับเบราว์เซอร์ให้ตัวย่อไม่ตรงกัน
// (เช่น วันพุธภาษาไทย: server "พ." / browser "พุธ") ทำให้ hydration mismatch ใน client component ที่ render บน server
// pure + deterministic: รับวันที่ "YYYY-MM-DD" (เวลา Asia/Bangkok — ดู todayBangkok ใน lib/article.ts) ไม่อ่านนาฬิกาเครื่อง

import type { Locale } from "@/lib/i18n"

const WEEKDAYS: Record<Locale, string[]> = {
  th: ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."],
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
}
const MONTHS: Record<Locale, string[]> = {
  th: ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
}

// วันในสัปดาห์แบบย่อ (0 = อาทิตย์) ของวันที่ "YYYY-MM-DD"
export function weekdayShort(locale: Locale, date: string): string {
  return WEEKDAYS[locale][new Date(`${date}T00:00:00Z`).getUTCDay()]
}

// "พ. 18 พ.ย." / "Wed 18 Nov"
export function dayMonthLabel(locale: Locale, date: string): string {
  const [, m, d] = date.split("-").map(Number)
  return `${weekdayShort(locale, date)} ${d} ${MONTHS[locale][m - 1]}`
}
