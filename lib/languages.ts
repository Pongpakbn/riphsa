// คลังภาษา + สถานการณ์ รวมศูนย์ — ใช้ร่วมระหว่าง RiPhSaApp, การ์ด, ฟอร์ม และโหมดทบทวน

export type Language = {
  code: string
  label: string
  cc: string // รหัสประเทศ ISO alpha-2 สำหรับรูปธง
  tts: string // รหัส BCP-47 สำหรับ TTS/STT
  accent: string // oklch — สี accent เฉพาะภาษา (โปรด/progress/ไฮไลต์) ฉีดเข้าเป็น CSS var --lang-accent
  enabled?: boolean // เปิดแสดงใน dropdown ไหม — ซ่อน stub ที่ยังไม่มีเนื้อหาจริง (เปิดที่นี่เมื่อมีเนื้อหา)
}

// cc = รหัสประเทศสำหรับรูปธง, tts = รหัส BCP-47 สำหรับเสียง
// accent = สีโทนภาษา (gimmick "Atelier") — เปลี่ยนสีดาวโปรด/แถบ progress/ไฮไลต์ selection ตามภาษาที่เลือก
export const LANGUAGES: Language[] = [
  { code: 'en', label: 'English', cc: 'us', tts: 'en-US', accent: 'oklch(0.77 0.15 75)', enabled: true }, // amber/gold
  { code: 'ja', label: 'Japanese',   cc: 'jp', tts: 'ja-JP', accent: 'oklch(0.78 0.11 10)' },   // ซากุระ
  { code: 'ko', label: 'Korean',     cc: 'kr', tts: 'ko-KR', accent: 'oklch(0.76 0.07 170)' },  // เซลาดอน
  { code: 'zh', label: 'Chinese',    cc: 'cn', tts: 'zh-CN', accent: 'oklch(0.65 0.17 32)' },   // ชินนาบาร์
  { code: 'id', label: 'Indonesian', cc: 'id', tts: 'id-ID', accent: 'oklch(0.72 0.11 195)' },  // เขียวเขตร้อน
  { code: 'de', label: 'German',     cc: 'de', tts: 'de-DE', accent: 'oklch(0.66 0.06 245)' },  // สเลต
  { code: 'fr', label: 'French',     cc: 'fr', tts: 'fr-FR', accent: 'oklch(0.72 0.12 355)' },  // โมฟโรส
  { code: 'es', label: 'Spanish',    cc: 'es', tts: 'es-ES', accent: 'oklch(0.76 0.15 65)' },   // คำฝอยทอง
  { code: 'it', label: 'Italian',    cc: 'it', tts: 'it-IT', accent: 'oklch(0.74 0.10 115)' },  // มะกอก
  { code: 'pt', label: 'Portuguese', cc: 'pt', tts: 'pt-PT', accent: 'oklch(0.68 0.13 250)' },  // ฟ้าคราม
  { code: 'ru', label: 'Russian',    cc: 'ru', tts: 'ru-RU', accent: 'oklch(0.66 0.14 300)' },  // ม่วง
]

// lookup code → ภาษา (สำหรับ flag/label/tts/accent ของภาษาที่กำลังดู)
export const LANG_BY_CODE: Record<string, Language> = Object.fromEntries(
  LANGUAGES.map((l) => [l.code, l]),
)

// รายการสถานการณ์ (scenarios) — กลุ่มประโยคตามบริบทการสื่อสารจริง
export type Scenario = { id: string; label: string }

export const SCENARIOS: Scenario[] = [
  { id: 'intro', label: 'แนะนำตัว' },
  { id: 'restaurant', label: 'ร้านอาหาร' },
  { id: 'work', label: 'ประชุม/งาน' },
  { id: 'travel', label: 'ท่องเที่ยว' },
  { id: 'shopping', label: 'ช้อปปิ้ง' },
  { id: 'daily', label: 'ทั่วไป' },
]

export const SCENARIO_BY_ID: Record<string, Scenario> = Object.fromEntries(
  SCENARIOS.map((s) => [s.id, s]),
)
