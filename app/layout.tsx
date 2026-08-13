import type { Metadata, Viewport } from "next";
import "./globals.css";
import Toaster from "@/components/Toaster";

// ไม่โหลด custom font — ใช้ default ของระบบ (system font stack) ตามที่ผู้ใช้ต้องการ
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
    <html lang="th" suppressHydrationWarning className="h-full antialiased font-sans">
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
      </body>
    </html>
  );
}
