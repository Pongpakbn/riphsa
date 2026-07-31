// ระยะแก้ไข (Levenshtein) + การให้คะแนนการพูด — pure function ไม่มี dependency
// (fast-levenshtein ที่อยู่ใน node_modules เป็น transitive dev-only ของ ESLint → ใช้ตรงๆ ไม่ได้ จึงเขียนเอง)
//
// ใช้กับ: โหมดฝึกพูด (scoreSpeech) และ Dictation — แทน word-overlap เดิมที่จับคำพูดผิดไม่ได้

import { searchNorm } from "@/lib/utils"

// ระยะแก้ไขระดับตัวอักษร — iterative DP เก็บแค่ 2 แถว (O(n*m) เวลา, O(min) หน่วยกลาง)
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length

  let prev = new Array<number>(b.length + 1)
  let curr = new Array<number>(b.length + 1)
  for (let j = 0; j <= b.length; j++) prev[j] = j

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1
      curr[j] = Math.min(
        prev[j] + 1,        // ลบตัวอักษรของ a (deletion)
        curr[j - 1] + 1,    // เพิ่มตัวอักษรของ b (insertion)
        prev[j - 1] + cost, // แทนที่ (substitution)
      )
    }
    ;[prev, curr] = [curr, prev] // สลับบทบาทแถวเก่า/ใหม่ (หลีก realloc)
  }
  return prev[b.length]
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

// ให้คะแนนการพูดเทียบกับประโยคเป้าหมาย — normalize ด้วย searchNorm ก่อน (Thai-safe, ลบวรรคตอน)
// คะแนน 0–100 = (คำที่ตรง / max(คำเป้าหมาย, คำที่พูด)) × 100 — เหมาะกับสถานการณ์จริง
// แทน word-overlap เดิม: คำที่พูดผิด (substitution) จะนับเป็น miss ทำคะแนนตก ตามที่ควรจะเป็น
export function scoreSpeech(target: string, spoken: string): { score: number; diff: DiffToken[] } {
  const t = searchNorm(target).split(" ").filter(Boolean)
  const s = searchNorm(spoken).split(" ").filter(Boolean)
  const diff = wordDiff(t, s)
  const denom = Math.max(t.length, s.length)
  if (denom === 0) return { score: 100, diff }
  const matches = diff.filter((d) => d.type === "ok").length
  const score = Math.round((matches / denom) * 100)
  return { score, diff }
}
