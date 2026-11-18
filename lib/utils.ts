import { clsx, type ClassValue } from "clsx"
import { cn as wdsCn } from "@pongpakbn/ui"

// merge ผ่าน cn ของ design system (tailwind-merge ที่รู้จัก token) — ตัวมาตรฐานเข้าใจผิดว่า text-caption (ขนาดตัวอักษร)
// กับ text-text-secondary (สี) เป็นกลุ่มเดียวกัน แล้วทิ้ง text-caption เงียบๆ → ตัวอักษรกลับเป็น 16px
export function cn(...inputs: ClassValue[]) {
  return wdsCn(clsx(inputs))
}

// range ของ "Combining Diacritical Marks" ของอักษรละติน/กรีก (U+0300 – U+036F)
// สร้างจาก char code ตรงๆ เพื่อให้ source เป็น ASCII อ่านง่าย (เทียบเท่า /[̀-ͯ]/g)
// ใช้ตัดสระมีอักขระ (é→e, ñ→n, ç→c, è→e) หลังจาก normalize('NFD') แยกอักขระฐานออกจากเครื่องหมาย
const LATIN_DIACRITICS = new RegExp(
  `[${String.fromCharCode(0x300)}-${String.fromCharCode(0x36f)}]`,
  'g',
)

/**
 * normalize ข้อความสำหรับ "ค้นหา/จับคู่แบบยืดหยุ่น" โดยเฉพาะการค้นด้วยเสียง
 * (speech recognition มักไม่ส่งเครื่องหมายวรรคตอน และไม่แม่นยำเรื่องสระมีอักขระ)
 *
 * ทำ:
 * - lowercase
 * - ลบ diacritic ของอักษรละติน/กรีก (é→e, ñ→n, ç→c, è→e)
 * - ลบเครื่องหมายวรรคตอนทุกชนิด (? ! ¿ . , ' " …) ด้วย \p{P}
 * - ย่อช่องว่าง + trim
 *
 * สำคัญ: ภาษาไทยคงสมบูรณ์ — สระ/วรรณยุกต์ไทยเป็น \p{M} และอยู่ช่วงอื่น (ไม่ใช่ U+0300–U+036F)
 * จึงไม่ถูกตัด และ \p{P} ก็ไม่ลบ \p{M}
 */
export function searchNorm(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(LATIN_DIACRITICS, '') // Latin/Greek diacritics → อักษรฐาน
    .replace(/\p{P}/gu, '') // ลบเครื่องหมายวรรคตอนทุกชนิด
    .replace(/\s+/g, ' ')
    .trim()
}

// coerce เป็น string + clamp ความยาว (กันค่าผิด type / ยาวเกินจริง)
// อยู่ไฟล์กลาง (ไม่ใช่ lib/gemini-client) เพื่อไม่ให้ client component ที่แค่ต้องการ clamp
// ถูกลากเอา callGemini/endpoint เข้า client bundle ไปด้วย
export function clamp(v: unknown, max: number): string {
  return String(v ?? '').slice(0, max)
}
