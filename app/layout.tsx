import type { Metadata, Viewport } from "next";
import { Fraunces, IBM_Plex_Sans_Thai } from "next/font/google";
import "./globals.css";
import Toaster from "@/components/shared/Toaster";
import ServiceWorkerRegister from "@/components/shared/ServiceWorkerRegister";
import I18nProvider from "@/components/shared/I18nProvider";
import { getLocale, getT } from "@/lib/i18n/server";

// ฟอนต์จริงของ design system "Language Atelier" — next/font ดาวน์โหลดตอน build แล้วเสิร์ฟ same-origin
// ที่ /_next/static/media/ (browser ไม่ยิงไป Google เลย = ไม่มี external request ตอน runtime)
// Fraunces: variable font (wght 100–900) → ไม่ต้องระบุ weight; latin-ext จำเป็นเพราะ pinyin มี tone mark (ǐ ǎ ǒ)
// IBM Plex Sans Thai: ไม่ใช่ variable → ระบุ weight ที่ใช้จริง (font-normal..font-bold); ไม่เอา latin-ext
//   (UI เป็นไทย+latin ธรรมดา — tone mark pinyin เป็นเรื่องของ Fraunces ฝั่ง display อยู่แล้ว)
// preload: false ทั้งคู่ — default (true) จะ inject <link rel="preload"> ให้ทุกไฟล์ (ทุก weight×subset)
// ทั้งที่ browser ใช้จริงเฉพาะไฟล์ที่มี glyph ถูก render ตาม unicode-range → โหลดมาทิ้ง + warning
// "preloaded but not used" ใน console; ปิดแล้วโหลดตาม CSS ปกติ (same-origin + SW cache กันไว้อยู่แล้ว)
const fraunces = Fraunces({
  subsets: ["latin", "latin-ext"],
  display: "swap",
  variable: "--font-fraunces",
  preload: false,
});
const plexThai = IBM_Plex_Sans_Thai({
  weight: ["400", "500", "600", "700"],
  subsets: ["thai", "latin"],
  display: "swap",
  variable: "--font-plex-thai",
  preload: false,
});
// description ตามภาษา UI ของผู้ใช้ (อ่าน cookie) — เหลือชื่อแอปเป็น brand เดิมทั้งสองภาษา
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: "riphsa",
    description: t("meta.description"),
    applicationName: "riphsa",
    appleWebApp: { capable: true, title: "riphsa", statusBarStyle: "default" },
    formatDetection: { telephone: false },
  };
}

// themeColor/viewport ผ่าน viewport export (Next 16) — สีแถบสถานะ/Title bar ตอนเปิดเป็น PWA
// viewportFit cover ให้เนื้อหาขยายเต็มจอถึงขอบ/ร่องบนมือถือ standalone
export const viewport: Viewport = {
  themeColor: "#18181b",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// async เพราะอ่าน cookie ภาษา UI (Next 16: cookies() เป็น Promise) —
// ทำให้ทุก route เป็น dynamic แทน static ซึ่งโอเคสำหรับแอป auth-gated แบบนี้อยู่แล้ว
export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  return (
    <html lang={locale} suppressHydrationWarning className={`${fraunces.variable} ${plexThai.variable} h-full antialiased font-sans`}>
      <body className="min-h-full flex flex-col">
        {/* no-flash: ตั้ง class .dark บน <html> ก่อน paint ตามค่าที่เก็บ/ค่า system
            (suppressHydrationWarning บน <html> เพื่อไม่ให้ React ตือนเรื่อง className ถูกแก้ก่อน hydrate) */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var k='riphsa:theme';var t=localStorage.getItem(k);var d=window.matchMedia('(prefers-color-scheme: dark)').matches;if(t==='dark'||(t!=='light'&&d)){document.documentElement.classList.add('dark')}}catch(e){}})()",
          }}
        />
        {/* ภาษา UI จาก cookie — SSR ส่ง initial ให้ provider จึงไม่มี flash ภาษาผิดตอนโหลด
            (Toaster อยู่ใน provider เพื่อใช้ aria-label ตามภาษาได้) */}
        <I18nProvider locale={locale}>
          {children}
          {/* Toast container — mount ครั้งเดียวที่ root (store เป็น singleton ฝั่ง client) */}
          <Toaster />
          {/* ลงทะเบียน service worker (offline PWA) — หลัง window load ไม่แย่ง startup */}
          <ServiceWorkerRegister />
        </I18nProvider>
      </body>
    </html>
  );
}
