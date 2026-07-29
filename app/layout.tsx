import type { Metadata } from "next";
import { Geist_Mono, Figtree } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";

const figtree = Figtree({subsets:['latin'],variable:'--font-sans'});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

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
    <html
      lang="th"
      suppressHydrationWarning
      className={cn("h-full", "antialiased", geistMono.variable, "font-sans", figtree.variable)}
    >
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
