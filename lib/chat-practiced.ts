// เครื่องหมาย "คุยกับ AI แล้ววันนี้" — เก็บวันที่ (Asia/Bangkok) ต่อภาษาใน localStorage แบบเดียวกับ lib/article-read.ts
// ChatSession เขียนเมื่อผู้เรียนส่งข้อความ (ไม่นับแค่ให้ AI ทักก่อน) / หน้าฝึกอ่านเพื่อติ๊กขั้น "คุย"
export const chatPracticedKey = (lang: string) => `riphsa:chat-practiced:${lang}`
