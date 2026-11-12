import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { LANGUAGES } from '@/lib/languages'

// public/sw.js ไม่ใช่ module (import ไม่ได้) — อ่านเป็นข้อความแล้วดึง FLAG_PRECACHE ออกมาเทียบ
// กันลืม: เปิดภาษาใหม่ใน lib/languages.ts แต่ไม่ precache ธง → ออฟไลน์แล้ว dropdown ขึ้นรูปเสีย
function flagPrecache(): string[] {
  const src = readFileSync(join(process.cwd(), 'public/sw.js'), 'utf8')
  const m = src.match(/const FLAG_PRECACHE = \[([^\]]*)\]/)
  if (!m) throw new Error('ไม่เจอ FLAG_PRECACHE ใน public/sw.js')
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1])
}

describe('service worker precache ธงภาษา', () => {
  it('precache ธงของทุกภาษาที่เปิดใช้ และไม่มีธงเกิน', () => {
    const expected = LANGUAGES.filter((l) => l.enabled).map((l) => `/flags/${l.cc}.svg`)
    expect([...flagPrecache()].sort()).toEqual([...expected].sort())
  })
})
