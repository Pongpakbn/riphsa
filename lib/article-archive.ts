// ช่วงของ "ย้อนอ่านบทความ" — 7 วันล่าสุดนับรวมวันนี้ (วันที่เป็นข้อความ Asia/Bangkok ดู todayBangkok)

export const ARCHIVE_DAYS = 7

export type ArticleSummary = { id: string; date: string; title: string }

export function archiveSince(today: string, days: number = ARCHIVE_DAYS): string {
  return new Date(Date.parse(`${today}T00:00:00Z`) - (days - 1) * 86_400_000).toISOString().slice(0, 10)
}

// id จาก client ต้องเป็นรูป "YYYY-MM-DD-level" และอยู่ในช่วงที่เปิดให้ย้อนอ่าน
export function isArchiveId(id: string, today: string, level: string): boolean {
  const date = id.slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && id === `${date}-${level}` && date >= archiveSince(today) && date <= today
}
