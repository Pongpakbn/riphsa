// Service worker ของ riphsa — ทำให้ "ใช้กลางบทสนทนา" ได้แม้เน็ตมือถือตายกลางคัน
// Next 16 ไม่มี built-in offline (docs: 01-app/02-guides/progressive-web-apps.md) และ Serwist
// ต้องการ webpack (โปรเจกต์นี้ build ด้วย Turbopack) → hand-rolled SW เป็นทางที่ docs รับรอง
//
// กลยุทธ์:
// - /_next/static/** และ .svg/.png (ไอคอน, โลโก้, ธง — ไฟล์นิ่งใน public/) → cache-first
//   (asset เป็น content-hash = cache ยาวได้, รวม woff2 ของ next/font ที่เสิร์ฟ same-origin
//   → ออฟไลน์ก็ยังได้ฟอนต์จริงและ header โลโก้ครบ)
// - navigation → network-first มี timeout 4 วิ (กัน lie-fi: ต่อ wifi ไว้แต่เน็ตไม่ออก)
//   → fallback ไปหน้าเดียวกันที่เก็บไว้ล่าสุด ("/" มีคลัง embed ใน RSC, "/article" เป็น shell บทความ
//   ที่จะไปดึงเนื้อหาจาก localStorage cache ของ ArticleReader, "/review?lang=" เก็บแยกตาม URL เต็ม
//   เพราะคลังของแต่ละภาษาฝังใน RSC ของ URL นั้น) → fallback "/" (ยกเว้น /review — คนละชนิดหน้า
//   กับคลัง) → fallback /offline
// - ไม่แตะ: non-GET (Server Action), cross-origin, /login
//
// invalidate ตอน deploy: next.config.ts เสิร์ฟไฟล์นี้ด้วย no-store → browser revalidate
// ทุก navigation; เปลี่ยน logic = bump VERSION → activate ลบ cache ทุกก้อนที่ไม่ตรง prefix
//
// ความเป็นส่วนตัว: cache "/" และ "/review?lang=" เก็บ RSC payload ที่มีคลังของเราใน Cache Storage
// ของอุปกรณ์นี้ (same-origin) — โอเคสำหรับแอป single-user บนเครื่องตัวเอง / ส่วน "/article" เป็น shell
// เปล่า (ข้อมูลบทความมาจาก action ไม่ได้ฝังในหน้า — เนื้อหา offline อยู่ใน localStorage ที่ logout ลบให้)

const VERSION = 'riphsa-v10'
const STATIC = `${VERSION}-static` // /_next/static/** + icons — cache-first (prod) / network-first (dev)
const PAGES = `${VERSION}-pages` // "/" ที่ดีที่สุดล่าสุด — fallback ตอน offline
const PRECACHE = `${VERSION}-precache` // /offline + icons — ใส่ตอน install
const NAV_TIMEOUT_MS = 4_000

// dev (localhost) — chunk ของ Turbopack อยู่ใต้ /_next/static/ เหมือนกันแต่ url ไม่มี content-hash
// → cache-first จะเสิร์ฟ JS เก่าทับ HTML ใหม่จนเป็น hydration mismatch
// สลับเป็น network-first เฉพาะ dev: online ได้ของใหม่เสมอ, offline ยังมี cache รองรับ (ทดสอบออฟไลน์ใน dev ได้)
const IS_DEV = location.hostname === 'localhost' || location.hostname === '127.0.0.1'

// ธงของภาษาที่ "เปิดใช้" (lib/languages.ts) — ต้อง precache เพราะเป็น <img loading="lazy">
// ที่จะถูกดึงก็ต่อเมื่อเปิด dropdown ถึงแถวนั้น ออฟไลน์แล้ว cache-first ไม่เคยมี = broken image ตอนสลับภาษา
// (เปิดใช้ภาษาใหม่ → เพิ่มธงของภาษานั้นใน list นี้ด้วย ไฟล์อยู่ที่ public/flags/)
const FLAG_PRECACHE = ['/flags/us.svg', '/flags/jp.svg', '/flags/kr.svg', '/flags/cn.svg', '/flags/id.svg', '/flags/de.svg']

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(PRECACHE)
      .then((c) => c.addAll(['/offline', '/logo.png', '/logo-dark.png', '/icon.png', '/maskable-icon.png', ...FLAG_PRECACHE]))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) {
        if (!k.startsWith(VERSION)) await caches.delete(k)
      }
      await self.clients.claim()
    })(),
  )
})

// logout → หน้าเว็บ (lib/clear-local-data.ts) ส่ง message มาให้ลบ cache ที่มีข้อมูลผู้ใช้
// ลบทั้งก้อน PAGES ("/" และ "/review?lang=" ฝังคลังใน RSC payload) — STATIC/PRECACHE เป็น app shell
// ไม่มีข้อมูลจึงเหลือไว้ (cache จะกลับมาเองตอน online: navigation ถัดไปที่สำเร็จก็เก็บใหม่)
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'riphsa:clear-caches') return
  e.waitUntil(
    (async () => {
      await caches.delete(PAGES)
      e.ports[0]?.postMessage(true)
    })(),
  )
})

async function cacheFirst(cacheName, req) {
  const cache = await caches.open(cacheName)
  const hit = await cache.match(req)
  if (hit) return hit
  const res = await fetch(req)
  if (res.ok) await cache.put(req, res.clone())
  return res
}

// dev: ลอง network ก่อน (ได้ chunk ใหม่เสมอ) พังค่อยใช้ cache — กัน stale chunk ใน dev ที่ url ไม่มี hash
async function networkFirstWithCacheFallback(cacheName, req) {
  try {
    const res = await fetch(req)
    if (res.ok) {
      const cache = await caches.open(cacheName)
      await cache.put(req, res.clone())
    }
    return res
  } catch {
    const cache = await caches.open(cacheName)
    return (await cache.match(req)) ?? Response.error()
  }
}

async function networkFirstNavigation(req) {
  // abort จริงตอน timeout — ไม่ปล่อย fetch วิ่งต่อในเบื้องหลัง (response ที่มาช้ากว่า timeout ไม่มีค่าใช้แล้ว)
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), NAV_TIMEOUT_MS)
  const { pathname: path, search } = new URL(req.url)
  // "/review" ฝังคลังตาม ?lang= ใน RSC → เก็บ/ค้นด้วย URL เต็ม (pathname+search) ให้แต่ละภาษา
  // มีฉบับของตัวเอง ส่วนหน้าอื่นใช้ pathname เปล่า (RSC ไม่ต่างกันตาม query)
  const key = path === '/review' ? path + search : path
  try {
    const res = await fetch(req, { signal: ctrl.signal })
    // เก็บหน้าที่ต้อง fallback ตอน offline: "/" (มีคลัง embed มาด้วย), "/article" (shell —
    // เนื้อหาบทความจะมาจาก localStorage cache ของ ArticleReader), "/review" (คลังรายภาษา)
    if (res.ok && (path === '/' || path === '/article' || path === '/review')) {
      const cache = await caches.open(PAGES)
      await cache.put(key, res.clone())
    }
    return res
  } catch {
    const pages = await caches.open(PAGES)
    // /review ต้องเจอ URL เดิมเท่านั้น (ภาษาเดิม) — ห้ามยืม "/" เพราะเป็นคนละหน้ากับคลัง
    const hit = path === '/review'
      ? await pages.match(key)
      : (await pages.match(path)) ?? (await pages.match('/'))
    if (hit) return hit
    const pre = await caches.open(PRECACHE)
    return (await pre.match('/offline')) ?? Response.error()
  } finally {
    clearTimeout(timer)
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return // Server Action — ไม่ยุ่ง
  const url = new URL(req.url)
  if (url.origin !== location.origin) return // cross-origin ไม่มีแล้ว (ฟอนต์ same-origin ผ่าน next/font)
  if (url.pathname === '/login') return // หน้า auth ไม่ cache
  if (url.pathname.startsWith('/_next/static/') || url.pathname.endsWith('.svg') || url.pathname.endsWith('.png')) {
    e.respondWith(IS_DEV ? networkFirstWithCacheFallback(STATIC, req) : cacheFirst(STATIC, req))
    return
  }
  if (req.mode === 'navigate') {
    e.respondWith(networkFirstNavigation(req))
  }
  // ที่เหลือ (RSC payload, manifest, ฯลฯ) → ปล่อยผ่าน network อย่างเดียว
})
