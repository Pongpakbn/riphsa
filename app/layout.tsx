import type { Metadata } from "next";
import "./globals.css";

// ไม่โหลด custom font — ใช้ default ของระบบ (system font stack) ตามที่ผู้ใช้ต้องการ
export const metadata: Metadata = {
  title: "riphsa",
  description: "คลังประโยคและคำศัพท์หลายภาษาสำหรับจดจำ ทบทวน และฝึกออกเสียง",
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
      </body>
    </html>
  );
}
