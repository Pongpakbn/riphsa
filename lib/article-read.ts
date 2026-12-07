// เครื่องหมาย "อ่านบทความวันนี้แล้ว" — เก็บวันที่ (Asia/Bangkok) ที่เปิดอ่านล่าสุดต่อภาษาใน localStorage
// ArticleReader เขียนเมื่อบทความโหลดขึ้นจอสำเร็จ / แผง "วันนี้" อ่านเพื่อติ๊กแถวบทความ
// ไม่ใช่ข้อมูลสำคัญ (หายก็แค่ติ๊กไม่ขึ้น) จึงไม่ต้องลง DB

export const articleReadKey = (lang: string) => `riphsa:article-read:${lang}`

export function isArticleReadToday(stored: unknown, today: string): boolean {
  return typeof stored === 'string' && stored === today
}
