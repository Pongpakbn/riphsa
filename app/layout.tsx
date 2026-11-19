import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Source_Serif_4 } from "next/font/google";
import "./globals.css";
import Toaster from "@/components/shared/Toaster";
import ServiceWorkerRegister from "@/components/shared/ServiceWorkerRegister";
import I18nProvider from "@/components/shared/I18nProvider";
import { WdsProvider } from "@pongpakbn/ui"
;
import { getLocale, getT } from "@/lib/i18n/server";

// ฟอนต์จริงของ design system "Language Atelier" — next/font ดาวน์โหลดตอน build แล้วเสิร์ฟ same-origin
// ที่ /_next/static/media/ (browser ไม่ยิงไป Google เลย = ไม่มี external request ตอน runtime)
// Fraunces: variable font (wght 100–900) → ไม่ต้องระบุ weight; latin-ext จำเป็นเพราะ pinyin มี tone mark (ǐ ǎ ǒ)
// preload: false ทั้งคู่ — default (true) จะ inject <link rel="preload"> ให้ทุกไฟล์ (ทุก weight×subset)
// ทั้งที่ browser ใช้จริงเฉพาะไฟล์ที่มี glyph ถูก render ตาม unicode-range → โหลดมาทิ้ง + warning
// "preloaded but not used" ใน console; ปิดแล้วโหลดตาม CSS ปกติ (same-origin + SW cache กันไว้อยู่แล้ว)
// Source Serif 4: serif ของข้อความภาษาเป้าหมาย (โทน Claude clean) — variable (wght + opsz) ไม่ต้องระบุ weight
// latin-ext จำเป็นเพราะ pinyin/ภาษายุโรปมีเครื่องหมายกำกับ (ǐ ǎ é ñ)
const serif = Source_Serif_4({
  subsets: ["latin", "latin-ext"],
  display: "swap",
  variable: "--font-serif",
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
  // nonce ของ CSP จาก proxy.ts — inline script ที่เราเขียนเองต้องใส่เอง (script ของ Next ได้ nonce อัตโนมัติ)
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang={locale} data-brand="mono" data-theme="light" suppressHydrationWarning className={`${serif.variable} h-full antialiased font-sans`}>
      <body className="min-h-full flex flex-col">
        {/* no-flash: ตั้ง class .dark บน <html> ก่อน paint ตามค่าที่เก็บ/ค่า system
            (suppressHydrationWarning บน <html> เพื่อไม่ให้ React ตือนเรื่อง className ถูกแก้ก่อน hydrate) */}
        {/* suppressHydrationWarning: browser ซ่อนค่า nonce จาก DOM หลังโหลด → ค่าฝั่ง client ว่างเสมอ */}
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var k='riphsa:theme';var t=localStorage.getItem(k);var d=window.matchMedia('(prefers-color-scheme: dark)').matches;if(t==='dark'||(t!=='light'&&d)){document.documentElement.classList.add('dark');document.documentElement.setAttribute('data-theme','dark')}}catch(e){}})()",
          }}
        />
        {/* ภาษา UI จาก cookie — SSR ส่ง initial ให้ provider จึงไม่มี flash ภาษาผิดตอนโหลด
            (Toaster อยู่ใน provider เพื่อใช้ aria-label ตามภาษาได้) */}
        <I18nProvider locale={locale}>
          <WdsProvider lang={locale}>
          {children}
          {/* Toast container — mount ครั้งเดียวที่ root (store เป็น singleton ฝั่ง client) */}
          <Toaster />
          {/* ลงทะเบียน service worker (offline PWA) — หลัง window load ไม่แย่ง startup */}
          <ServiceWorkerRegister />
          </WdsProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
