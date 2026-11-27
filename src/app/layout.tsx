import type { Metadata, Viewport } from "next";
import { Gowun_Dodum, Hahmlet } from "next/font/google";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import "./globals.css";
import "./features.css";
import "./seoullo.css";

// 제목은 문학적인 명조 계열, 본문은 부드러운 돋움 계열.
const display = Hahmlet({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-display",
  display: "swap",
});
const body = Gowun_Dodum({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-body",
  display: "swap",
});

export const metadata: Metadata = {
  title: "산넘어산 | 오늘, 남산 갈래?",
  description: "링크 하나로 걷는 온라인 남산. 새소리를 들으며 아침의 남산둘레길을 걸어 보세요.",
  applicationName: "산넘어산",
  appleWebApp: { capable: true, title: "산넘어산", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#E9EDDF",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${display.variable} ${body.variable}`}>
      <body>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
