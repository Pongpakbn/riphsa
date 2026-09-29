// bulk insert แบบทนแถวเสีย — chunk ล้ม → ลองซ้ำทั้ง chunk หนึ่งครั้งก่อน (เน็ตสะดุดชั่วครู่พบบ่อยกว่า
// แถวเสียจริง — ไม่งั้นโดนนับเป็น skipped ทั้งที่ข้อมูลดี ซ้ำปลอดภัยเพราะ statement ล้ม = rollback ทั้ง chunk
// และ ON CONFLICT ทำให้ insert ซ้ำ idempotent) แล้วค่อย bisect: แบ่งครึ่งลงไปจนเหลือแถวเดียว
// (ล้มสองรอบ = ข้อมูลแถวนั้นเสีย ตัดทิ้ง) — คืนจำนวนแถวที่ลงสำเร็จ
//
// เร็วกว่า per-item มากบน Neon HTTP: 1 แถวเสียใน chunk 200 ≈ 16 bulk statements แทน 200×2 round trips
// ล้วน ไม่มี 'use server' — importCorpus (lib/db/actions.ts) กับ scripts/merge-import.ts ใช้ร่วมกัน
// (เดิมสองไฟล์ copy กันไว้) และเทสต์ได้ตรงๆ (ดู ./bisect.test.ts)

export async function bisectInsert<T>(items: T[], bulk: (rows: T[]) => Promise<void>): Promise<number> {
  if (items.length === 0) return 0
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await bulk(items)
      return items.length
    } catch {
      /* ครั้งแรก = ลองซ้ำอีก / ครั้งที่สอง = ไป bisect หรือตัดทิ้งข้างล่าง */
    }
  }
  if (items.length === 1) return 0 // แถวเดียวล้มสองรอบ → ข้อมูลแถวนี้เสีย ตัดทิ้ง
  const mid = Math.floor(items.length / 2)
  return (await bisectInsert(items.slice(0, mid), bulk)) + (await bisectInsert(items.slice(mid), bulk))
}
