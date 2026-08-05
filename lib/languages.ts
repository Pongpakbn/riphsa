// คลังภาษา + สถานการณ์ รวมศูนย์ — ใช้ร่วมระหว่าง RiPhSaApp, การ์ด, ฟอร์ม และโหมดทบทวน

export type Language = {
  code: string
  label: string
  cc: string // รหัสประเทศ ISO alpha-2 สำหรับรูปธง
  tts: string // รหัส BCP-47 สำหรับ TTS/STT
}

// cc = รหัสประเทศสำหรับรูปธง, tts = รหัส BCP-47 สำหรับเสียง
export const LANGUAGES: Language[] = [
  { code: 'en', label: 'English',    cc: 'us', tts: 'en-US' },
  { code: 'ja', label: 'Japanese',   cc: 'jp', tts: 'ja-JP' },
  { code: 'ko', label: 'Korean',     cc: 'kr', tts: 'ko-KR' },
  { code: 'zh', label: 'Chinese',    cc: 'cn', tts: 'zh-CN' },
  { code: 'id', label: 'Indonesian', cc: 'id', tts: 'id-ID' },
  { code: 'de', label: 'German',     cc: 'de', tts: 'de-DE' },
  { code: 'fr', label: 'French',     cc: 'fr', tts: 'fr-FR' },
  { code: 'es', label: 'Spanish',    cc: 'es', tts: 'es-ES' },
  { code: 'it', label: 'Italian',    cc: 'it', tts: 'it-IT' },
  { code: 'pt', label: 'Portuguese', cc: 'pt', tts: 'pt-PT' },
  { code: 'ru', label: 'Russian',    cc: 'ru', tts: 'ru-RU' },
]

// lookup code → ภาษา (สำหรับ flag/label/tts ของภาษาที่กำลังดู)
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
