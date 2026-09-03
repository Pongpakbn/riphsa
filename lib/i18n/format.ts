// formatter วันที่/เวลาตาม locale ของ UI — th ได้ปฏิทินพุทธศักราช, en ได้ค.ศ.
// แทนการ hardcode "th-TH" ที่เคยอยู่ใน ArticleReader/OfflineBanner

import type { Locale } from "./index"

export function localeTag(locale: Locale): string {
  return locale === "th" ? "th-TH" : "en-US"
}

export function formatDate(locale: Locale, date: string | number | Date): string {
  return new Intl.DateTimeFormat(localeTag(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(date))
}

export function formatTime(locale: Locale, timestamp: number): string {
  return new Intl.DateTimeFormat(localeTag(locale), {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp))
}
