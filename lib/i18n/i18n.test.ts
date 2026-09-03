// ตรวจความถูกต้องของ dictionary ทั้งสองภาษา — สิ่งที่ type system ตรวจไม่ได้:
// 1) {var} ใน th/en ต้องชื่อเดียวกันทุกคีย์ (type เห็นแค่คีย์ ไม่เห็นชื่อ var ในสตริงไทย)
// 2) interpolate / parseLocale ทำงานถูก

import { describe, expect, it } from "vitest"
import { en } from "./en"
import { th } from "./th"
import { interpolate, parseLocale } from "./index"

function placeholders(s: string): Set<string> {
  return new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))
}

describe("i18n dictionaries", () => {
  it("th มีคีย์ครบเท่ากับ en ทุกคีย์", () => {
    expect(Object.keys(th).sort()).toEqual(Object.keys(en).sort())
  })

  it("ชื่อ {var} ใน th ตรงกับ en ทุกคีย์", () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(placeholders(th[key]), `key: ${key}`).toEqual(placeholders(en[key]))
    }
  })
})

describe("interpolate", () => {
  it("แทนที่ {var} ด้วยค่าที่ส่งมา", () => {
    expect(interpolate("พบ {n} รายการ", { n: 5 })).toBe("พบ 5 รายการ")
    expect(interpolate("No {kind} matching “{query}”", { kind: "sentences", query: "cat" })).toBe(
      'No sentences matching “cat”',
    )
  })

  it("var ที่ไม่รู้จักปล่อยไว้ตามเดิม", () => {
    expect(interpolate("keep {x} intact", { n: 1 })).toBe("keep {x} intact")
  })

  it("ไม่มี vars → คืน template เดิม", () => {
    expect(interpolate("hello")).toBe("hello")
  })
})

describe("parseLocale", () => {
  it("รับ th และ th-TH", () => {
    expect(parseLocale("th")).toBe("th")
    expect(parseLocale("th-TH")).toBe("th")
  })

  it("ค่าอื่น/ว่าง → en ตามค่าเริ่มต้น", () => {
    expect(parseLocale("en")).toBe("en")
    expect(parseLocale("fr")).toBe("en")
    expect(parseLocale("")).toBe("en")
    expect(parseLocale(undefined)).toBe("en")
    expect(parseLocale(null)).toBe("en")
  })
})
