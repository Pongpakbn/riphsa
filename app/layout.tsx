import type { Metadata, Viewport } from "next";
import { Fraunces, IBM_Plex_Sans_Thai } from "next/font/google";
import "./globals.css";
import Toaster from "@/components/Toaster";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";

// ฟอนต์จริงของ design system "Language Atelier" — next/font ดาวน์โหลดตอน build แล้วเสิร์ฟ same-origin
// ที่ /_next/static/media/ (browser ไม่ยิงไป Google เลย = ไม่มี external request ตอน runtime)
// Fraunces: variable font (wght 100–900) → ไม่ต้องระบุ weight; latin-ext จำเป็นเพราะ pinyin มี tone mark (ǐ ǎ ǒ)
// IBM Plex Sans Thai: ไม่ใช่ variable → ระบุ weight ที่ใช้จริง (font-normal..font-bold)
const fraunces = Fraunces({
  subsets: ["latin", "latin-ext"],
  display: "swap",
  variable: "--font-fraunces",
});
const plexThai = IBM_Plex_Sans_Thai({
  weight: ["400", "500", "600", "700"],
  subsets: ["thai", "latin", "latin-ext"],
  display: "swap",
  variable: "--font-plex-thai",
});
export const metadata: Metadata = {
  title: "riphsa",
  description: "คลังประโยคและคำศัพท์หลายภาษาสำหรับจดจำ ทบทวน และฝึกออกเสียง",
  applicationName: "riphsa",
  appleWebApp: { capable: true, title: "riphsa", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

// themeColor/viewport ผ่าน viewport export (Next 16) — สีแถบสถานะ/Title bar ตอนเปิดเป็น PWA
// viewportFit cover ให้เนื้อหาขยายเต็มจอถึงขอบ/ร่องบนมือถือ standalone
export const viewport: Viewport = {
  themeColor: "#18181b",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" suppressHydrationWarning className={`${fraunces.variable} ${plexThai.variable} h-full antialiased font-sans`}>
      <body className="min-h-full flex flex-col">
        {/* no-flash: ตั้ง class .dark บน <html> ก่อน paint ตามค่าที่เก็บ/ค่า system
            (suppressHydrationWarning บน <html> เพื่อไม่ให้ React ตือนเรื่อง className ถูกแก้ก่อน hydrate) */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var k='riphsa:theme';var t=localStorage.getItem(k);var d=window.matchMedia('(prefers-color-scheme: dark)').matches;if(t==='dark'||(t!=='light'&&d)){document.documentElement.classList.add('dark')}}catch(e){}})()",
          }}
        />
        {children}
        {/* Toast container — mount ครั้งเดียวที่ root (store เป็น singleton ฝั่ง client) */}
        <Toaster />
        {/* ลงทะเบียน service worker (offline PWA) — หลัง window load ไม่แย่ง startup */}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
