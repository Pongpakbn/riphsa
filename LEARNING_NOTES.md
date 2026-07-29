# 📓 riphsa — โน้ตเรียน Next.js

> บันทึกเรียน Next.js จากศูนย์ พร้อมทำแอป **riphsa** (คลังประโยค + คำศัพท์ภาษาอังกฤษ)
>
> **สแต็ค:** Next.js 16 · React 19 · Tailwind v4 · shadcn/ui · TypeScript

---

## 🗺️ Roadmap

| บท | สถานะ | เนื้อหาหลัก |
|---|---|---|
| 0 | ✅ | โครงสร้างไฟล์ + Server/Client Component |
| 1 | ✅ | หน้าเว็บแรก (JSX, component, `export default`) |
| 2 | ✅ | ข้อมูล + แสดงรายการ (`.map`, `key`) |
| 3 | ✅ | โต้ตอบได้ (`useState`, `onChange`, `.filter`) |
| 4 | ⬜ | แยก component + `props` (ใช้โฟลเดอร์ `components/`) |
| 5+ | ⬜ | ต่อยอด feature (Quiz Mode, TTS, ฟอร์มเพิ่ม, Sidebar/Bottom nav) |

---

## บทที่ 0 — โครงสร้างไฟล์ + Server/Client Component

### Next.js vs React
- **React** = ไลบรารีสำหรับ "วาด UI"
- **Next.js** = framework ที่ห่อ React ไว้ พร้อมระบบที่เว็บจริงต้องมี (routing, data fetching, SEO)

### โครงสร้างไฟล์ของโปรเจกต์
| ที่อยู่ | หน้าที่ |
|---|---|
| `app/` | โฟลเดอร์หลักของระบบ App Router — ทุกหน้าเว็บอยู่ในนี้ |
| `app/layout.tsx` | กรอบที่ทุกหน้าใช้ร่วม |
| `app/page.tsx` | เนื้อหาหน้าแรก (route `/`) |
| `app/globals.css` | CSS กลาง ใช้ทั้งเว็บ |
| `components/` | ชิ้นส่วน UI ที่ใช้ซ้ำ |
| `components/ui/` | ชิ้นส่วนสำเร็จรูปจาก shadcn/ui |
| `lib/utils.ts` | ฟังก์ชันช่วยเหลือ (เช่น `cn()`) |

### File conventions (ชื่อไฟล์ = หน้าที่พิเศษ)
- ไฟล์ชื่อ **`page.tsx`** → หน้าเว็บ 1 หน้า
- ไฟล์ชื่อ **`layout.tsx`** → กรอบคลุมหน้าต่างๆ ในโฟลเดอร์นั้น
- **โฟลเดอร์** → ช่วง URL (เช่น `app/about/page.tsx` = เว็บ `/about`)

### `layout` vs `page`
- **`layout`** = กรอบ รับ `children` คลุมทุกหน้า; root layout ต้องมี `<html>` และ `<body>`
- **`page`** = เนื้อหาเฉพาะหน้า จะกลายเป็น `children` ของ layout

### Server vs Client Component
- **default** = Server Component (ทำงานบนเซิร์ฟเวอร์ ส่ง HTML สำเร็จ)
- **`"use client"`** ที่บนสุดของไฟล์ = Client Component

| อยากได้... | ใช้ component แบบ |
|---|---|
| state, `onClick`/`onChange`, `window`/`localStorage` | **Client** (ใส่ `"use client"`) |
| ดึงข้อมูลจาก DB, เก็บความลับ, ส่ง HTML เร็ว | **Server** (default) |

---

## บทที่ 1 — หน้าเว็บแรก

```tsx
export default function Home() {
  return (
    <main>
      <h1>riphsa</h1>
      <p>คลังคำศัพท์ภาษาอังกฤษ</p>
    </main>
  )
}
```

### จุดสำคัญ
- **component** = ฟังก์ชันที่ `return` สิ่งที่จะแสดงผล
- **`export default`** = component หลักของไฟล์ (`page.tsx` ต้องมี)
- **JSX** = เขียน "HTML" อยู่ใน JavaScript (ไฟล์ `.tsx`)
- **`{ }` ใน JSX** = เปิดโหมด JavaScript
- ระวัง: ใช้ `className` ไม่ใช่ `class`, แท็กต้อง **ปิดครบ** (`<img />`, `<br />`)

---

## บทที่ 2 — ข้อมูล + แสดงรายการ

```tsx
const vocab = [
  { id: '1', word: 'Aesthetic', meaning: 'เกี่ยวกับความงาม สวยงาม' },
  { id: '2', word: 'Hydration', meaning: 'การเติมน้ำ ความชุ่มชื้น' },
  { id: '3', word: 'Admission', meaning: 'การรับเข้า การเข้าศึกษา' },
]

<ul>
  {vocab.map((item) => (
    <li key={item.id}>
      <strong>{item.word}</strong> — {item.meaning}
    </li>
  ))}
</ul>
```

### จุดสำคัญ
- **ข้อมูล** = array ของ object (mock data ชั่วคราว ภายหลังเปลี่ยนเป็น DB)
- **`{ }` ใน JSX** = แสดงค่าจากตัวแปร/ข้อมูล (`{item.word}`)
- **`.map()`** = แปลงของแต่ละชิ้นใน array เป็น element ใหม่
- **`key`** = บัตรประจำตัวของ React ต้อง **ไม่ซ้ำ + ไม่เปลี่ยน** (ใช้ `id` ดีกว่า `index`)

> 🔁 `.map()` = แปลงทุกตัว · `.filter()` = เลือกเฉพาะที่ต้องการ (เจอในบท 3)

---

## บทที่ 3 — `useState` + โต้ตอบ

```tsx
"use client"

import { useState } from 'react'

const vocab = [ /* ... */ ]

export default function Home() {
  const [search, setSearch] = useState('')

  const filtered = vocab.filter((item) =>
    item.word.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <main>
      <input
        type="text"
        placeholder="ค้นหาคำศัพท์..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <ul>
        {filtered.map((item) => (
          <li key={item.id}>
            <strong>{item.word}</strong> — {item.meaning}
          </li>
        ))}
      </ul>
    </main>
  )
}
```

### จุดสำคัญ
- **`"use client"`** ต้องใส่ทุกครั้งที่ใช้ state หรือ event handler
- **`useState`**: `const [ค่า, setค่า] = useState(ค่าเริ่มต้น)`
  - `search` = ค่าปัจจุบัน (อ่าน)
  - `setSearch` = ฟังก์ชันเปลี่ยนค่า (เขียน)
- **Controlled input**: มีทั้ง `value={search}` + `onChange` ผูกกับ state เดียวกัน → React คุมค่าในช่อง
- **`onChange={(e) => setSearch(e.target.value)}`**: `e.target.value` = ข้อความในช่องตอนนั้น
- **`.filter()`**: เลือกเฉพาะ item ที่คืน `true`
- **`.toLowerCase().includes()`**: ทำให้ค้นหาแบบไม่สนใจตัวพิมพ์เล็ก/ใหญ่

### Flow การ re-render (หัวใจของ React)
```
พิมพ์ "hy"
  → onChange เรียก setSearch("hy")
  → state เปลี่ยน → React วาด component ใหม่ (re-render)
  → รันบรรทัด filtered = vocab.filter(...) ใหม่
  → เหลือแค่ "Hydration"
  → หน้าจออัปเดตทันที
```

> 🎯 **Declarative:** คุณแค่เปลี่ยน state แล้วบอก *ผลลัพธ์ที่อยากได้* — React คำนวณและวาดให้เอง ไม่ต้องสั่ง "อัปเดตจอ" เอง

---

## 📖 Glossary ศัพท์

| คำ | ความหมาย |
|---|---|
| **component** | ชิ้นส่วน UI เขียนเป็นฟังก์ชันที่ return JSX |
| **JSX** | ไวยากรณ์เขียน HTML-like ใน JavaScript |
| **props** | ข้อมูลที่ส่งเข้า component (จะเรียนในบท 4) |
| **state** | ค่าที่เปลี่ยนได้ เก็บใน `useState` |
| **hook** | ฟังก์ชันพิเศษของ React ที่ขึ้นต้นด้วย `use` (เช่น `useState`) |
| **render** | การวาด component ออกมาเป็นหน้าจอ |
| **re-render** | วาดใหม่อัตโนมัติเมื่อ state เปลี่ยน |
| **directive** | คำสั่งพิเศษ เช่น `"use client"` |
| **controlled component** | input ที่ค่าผูกกับ state (มี `value` + `onChange`) |
| **mock data** | ข้อมูลจำลอง ชั่วคราวก่อนต่อ DB |
| **Server Component** | component ที่ทำงานบนเซิร์ฟเวอร์ (default) |
| **Client Component** | component ที่ทำงานบน browser (ใส่ `"use client"`) |

---

## 🚀 ถัดไป
- **บท 4:** แยก "การ์ดคำศัพท์" ออกเป็นไฟล์ component ของมันเอง → เรียนรู้ `props` + ใช้โฟลเดอร์ `components/`
- **บท 5+:** เพิ่ม feature ทีละอย่าง — Quiz Mode, ปุ่มอ่านเสียง (TTS), ฟอร์มเพิ่มข้อมูล, Sidebar/Bottom nav, ต่อ Supabase
