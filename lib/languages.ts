// คลังภาษารวมศูนย์ — ใช้ร่วมระหว่าง RiPhSaApp, การ์ด และโหมดทบทวน

export type Language = {
  code: string
  label: string
  cc: string // รหัสประเทศ ISO alpha-2 สำหรับรูปธง
  tts: string // รหัส BCP-47 สำหรับ TTS/STT
  enabled?: boolean // เปิดแสดงใน dropdown ไหม — ซ่อน stub ที่ยังไม่มีเนื้อหาจริง (เปิดที่นี่เมื่อมีเนื้อหา)
}

// cc = รหัสประเทศสำหรับรูปธง, tts = รหัส BCP-47 สำหรับเสียง
export const LANGUAGES: Language[] = [
  { code: 'en', label: 'English', cc: 'us', tts: 'en-US', enabled: true }, // amber/gold
  { code: 'ja', label: 'Japanese',   cc: 'jp', tts: 'ja-JP', enabled: true },   // ซากุระ
  { code: 'ko', label: 'Korean',     cc: 'kr', tts: 'ko-KR', enabled: true },  // เซลาดอน
  { code: 'zh', label: 'Chinese',    cc: 'cn', tts: 'zh-CN', enabled: true },   // ชินนาบาร์
  { code: 'id', label: 'Indonesian', cc: 'id', tts: 'id-ID', enabled: true },  // เขียวเขตร้อน
  { code: 'de', label: 'German',     cc: 'de', tts: 'de-DE', enabled: true },  // สเลต
  { code: 'fr', label: 'French',     cc: 'fr', tts: 'fr-FR' },  // โมฟโรส
  { code: 'es', label: 'Spanish',    cc: 'es', tts: 'es-ES' },   // คำฝอยทอง
  { code: 'it', label: 'Italian',    cc: 'it', tts: 'it-IT' },  // มะกอก
  { code: 'pt', label: 'Portuguese', cc: 'pt', tts: 'pt-PT' },  // ฟ้าคราม
  { code: 'ru', label: 'Russian',    cc: 'ru', tts: 'ru-RU' },  // ม่วง
]

// lookup code → ภาษา (สำหรับ flag/label/tts ของภาษาที่กำลังดู)
export const LANG_BY_CODE: Record<string, Language> = Object.fromEntries(
  LANGUAGES.map((l) => [l.code, l]),
)
