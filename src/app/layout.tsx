import type { Metadata } from "next";
import localFont from "next/font/local";
import ToastProvider from "@/components/toast-provider";
import "./globals.css";

// Committed font files, so the build never downloads from Google Fonts.
// Sources, subsets and licences: ./fonts/README.md
const notoSansThai = localFont({
  src: "./fonts/NotoSansThai.woff2",
  variable: "--font-noto-sans-thai",
  weight: "400 800",
  display: "swap",
});

const archivo = localFont({
  src: "./fonts/Archivo.woff2",
  variable: "--font-archivo",
  weight: "400 800",
  display: "swap",
});

export const metadata: Metadata = {
  title: "มะพร้าวหอม · Backoffice",
  description: "ระบบดูยอดขายและออกบิลมะพร้าวสำหรับเจ้าของร้าน",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="th"
      className={`${notoSansThai.variable} ${archivo.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-frame">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
