// รูปแบบช่อง note ของการ์ดที่เก็บจากคุยกับ AI: บรรทัดแรก = สิ่งที่ผู้เรียนพูดไว้ (ก่อนถูกแก้) ตามด้วยคำอธิบาย
// เก็บใน note เดิม (ไม่เพิ่มคอลัมน์) — คำนำหน้าคงที่เป็นไทยเสมอ ไม่ตามภาษา UI เพราะต้อง parse กลับตอนทบทวน
// pure ทั้งไฟล์ — ใช้ทั้งตอนเก็บ (ChatSession) และตอนเฉลย (ReviewSession)

export const SAID_PREFIX = 'เคยพูดว่า: '

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()

// original ว่าง/เป็นภาษาไทย (ผู้เรียนพิมพ์ไทยมาถาม ไม่ได้พูดผิด) → มีแต่คำอธิบาย
export function buildChatNote(original: string, explanation: string): string {
  const said = oneLine(original)
  const why = explanation.trim()
  if (!said || /[\u0E00-\u0E7F]/.test(said)) return why
  return why ? `${SAID_PREFIX}${said}\n${why}` : `${SAID_PREFIX}${said}`
}

// อ่าน "เคยพูดว่า" กลับจาก note — การ์ดอื่นที่ไม่มีคำนำหน้าคืน null
export function saidBefore(note: string | undefined): string | null {
  const first = (note ?? '').split('\n')[0]
  if (!first.startsWith(SAID_PREFIX)) return null
  return first.slice(SAID_PREFIX.length).trim() || null
}
