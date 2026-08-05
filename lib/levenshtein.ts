// ระยะแก้ไข (Levenshtein) + การให้คะแนนการพูด — pure function ไม่มี dependency
// (fast-levenshtein ที่อยู่ใน node_modules เป็น transitive dev-only ของ ESLint → ใช้ตรงๆ ไม่ได้ จึงเขียนเอง)
//
// ใช้กับ: โหมดฝึกพูด (scoreSpeech) และ Dictation — แทน word-overlap เดิมที่จับคำพูดผิดไม่ได้

import { searchNorm } from "@/lib/utils"

// ระยะแก้ไขระดับตัวอักษร — iterative DP เก็บแค่ 2 แถว (O(n*m) เวลา, O(min) หน่วยกลาง)
// เทียบ "code point" (spread) ไม่ใช่ UTF-16 code unit — อักษรหายาก/emoji จะได้สมบูรณ์
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  const aa = [...a]
  const bb = [...b]
  if (!aa.length) return bb.length
  if (!bb.length) return aa.length

  let prev = new Array<number>(bb.length + 1)
  let curr = new Array<number>(bb.length + 1)
  for (let j = 0; j <= bb.length; j++) prev[j] = j

  for (let i = 1; i <= aa.length; i++) {
    curr[0] = i
    for (let j = 1; j <= bb.length; j++) {
      const cost = aa[i - 1] === bb[j - 1] ? 0 : 1
      curr[j] = Math.min(
        prev[j] + 1,        // ลบตัวอักษรของ a (deletion)
        curr[j - 1] + 1,    // เพิ่มตัวอักษรของ b (insertion)
        prev[j - 1] + cost, // แทนที่ (substitution)
      )
    }
    ;[prev, curr] = [curr, prev] // สลับบทบาทแถวเก่า/ใหม่ (หลีก realloc)
  }
  return prev[bb.length]
}

// ความคล้ายกันเป็นสัดส่วน 0–1 — 1 = เหมือนกันทุกตัว; ทั้งคู่ว่าง → 1
export function similarity(a: string, b: string): number {
  const max = Math.max(a.length, b.length)
  if (max === 0) return 1
  return 1 - levenshtein(a, b) / max
}

// token ของ diff ระดับคำ — 'ok' = ตรง, 'miss' = คำเป้าหมายที่พูดไม่ถึง/พูดผิด, 'extra' = คำที่พูดเกินมา
export type DiffToken = { value: string; type: "ok" | "miss" | "extra" }

// จับคู่คำสองชุดแบบ Levenshtein (ระดับคำ) แล้วคืน token ตามลำดับที่อ่านได้
// match/sub กินทั้งสองฝั่ง, deletion → คำเป้าหมายถูกปล่อย (miss), insertion → คำที่พูดเกิน (extra)
export function wordDiff(target: string[], spoken: string[]): DiffToken[] {
  const m = target.length
  const n = spoken.length
  if (m === 0 && n === 0) return []

  // dp[i][j] = ระยะแก้ไขระหว่าง target[0..i) กับ spoken[0..j)
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0))
  for (let i = 0; i <= m; i++) dp[i][0] = i
  for (let j = 0; j <= n; j++) dp[0][j] = j
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = target[i - 1] === spoken[j - 1] ? 0 : 1
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,        // deletion
        dp[i][j - 1] + 1,        // insertion
        dp[i - 1][j - 1] + cost, // match / substitution
      )
    }
  }

  // ย้อนกลับจาก (m,n) สร้าง token — เก็บกลับด้านแล้ว reverse ตอนท้าย
  const tokens: DiffToken[] = []
  let i = m
  let j = n
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const cost = target[i - 1] === spoken[j - 1] ? 0 : 1
      if (dp[i][j] === dp[i - 1][j - 1] + cost) {
        tokens.push({ value: target[i - 1], type: cost === 0 ? "ok" : "miss" })
        i--
        j--
        continue
      }
    }
    if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      tokens.push({ value: target[i - 1], type: "miss" }) // deletion → คำเป้าหมายหายไป
      i--
      continue
    }
    tokens.push({ value: spoken[j - 1], type: "extra" }) // insertion → คำเกิน
    j--
  }
  return tokens.reverse()
}

// ให้คะแนน "ความถูกต้องของคำที่พูด" (word accuracy) เทียบกับประโยคเป้าหมาย — ไม่ใช่คะแนนการออกเสียง
// (STT แปลงเสียง→ตัวอักษร แล้วเทียบตัวอักษร; มักทนต่อการออกเสียงผิดเล็กน้อย)
// normalize ด้วย searchNorm ก่อน (Thai-safe, ลบวรรคตอน)
// คะแนน 0–100 = (unit ที่ตรง / max(unit เป้าหมาย, unit ที่พูด)) × 100
// แทน word-overlap เดิม: unit ที่พูดผิด (substitution) จะนับเป็น miss ทำคะแนนตก ตามที่ควรจะเป็น
//
// หน่วยเทียบขึ้นกับภาษา วินิจฉัยจากสคริปต์ของประโยคเป้าหมาย:
// - สคริปต์ CJK (จีน/ญี่ปุ่น/เกาหลี) → ระดับ "ตัวอักษร/พยางค์"
//   ไม่งั้นทั้งประโยคจะกลายเป็น token เดียว → พูดผิดแค่ 1 ตัวก็กลายเป็น 0% ทั้งประโยค
// - อื่นๆ (อังกฤษ/ฝรั่งเศส/เยอรมัน/...) → ระดับ "คำ"
// (เดิมดูจาก "มีช่องว่างไหม" แต่พลาดประโยคผสมละติน เช่น "iPhone 很好用" ที่มีช่องว่าง)
//
// สำคัญ: searchNorm ใช้ NFD (เพื่อลบ diacritic ละติน é→e) แต่ NFD จะแตกพยางค์ฮันกึล
//   시간 → 시간 (jamo แยก) → diff โชว์พัง + แต่ละ jamo อยู่คนละ span shape ตัวอักษรไม่ได้
//   เลยต้อง .normalize('NFC') compose กลับเป็นพยางค์ก่อน — ละตินไม่กระทบ (accent ถูกลบไปแล้ว)
export function scoreSpeech(target: string, spoken: string): { score: number; diff: DiffToken[] } {
  const nt = searchNorm(target).normalize('NFC')
  const ns = searchNorm(spoken).normalize('NFC')
  // charMode เมื่อมีอักษร CJK (จีน/ญี่ปุ่น/เกาหลี) — ใช้สคริปต์ตรวจ ไม่ใช่การมีช่องว่าง
  const charMode = /\p{sc=Han}|\p{sc=Hiragana}|\p{sc=Katakana}|\p{sc=Hangul}/u.test(nt)
  // charMode: แยกเป็น code point ([...]) และทิ้งช่องว่างที่ STT อาจแทรกเข้ามาในภาษาไร้ช่องว่าง
  const t = charMode ? [...nt].filter((c) => c !== ' ') : nt.split(' ').filter(Boolean)
  const s = charMode ? [...ns].filter((c) => c !== ' ') : ns.split(' ').filter(Boolean)
  const diff = wordDiff(t, s)
  const denom = Math.max(t.length, s.length)
  if (denom === 0) return { score: 100, diff }
  const matches = diff.filter((d) => d.type === "ok").length
  const score = Math.round((matches / denom) * 100)
  return { score, diff }
}
