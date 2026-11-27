import type { Metadata, Viewport } from "next";
import { Gowun_Dodum, Hahmlet, Noto_Sans_KR, Noto_Serif_KR } from "next/font/google";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import "./globals.css";
import "./features.css";
import "./seoullo.css";
import "./magazine.css";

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

// 서울路(매거진, 초대장, 건네기)의 글꼴. 한자 路가 들어 있는 명조와 고딕이라, 이름의 한 글자만 다른 글꼴로 보이는 일이 없다.
const serifKr = Noto_Serif_KR({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-serif-kr",
  display: "swap",
  preload: false,
});
const sansKr = Noto_Sans_KR({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-sans-kr",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL("https://sanneomeosan.vercel.app"),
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
  openGraph: {
    type: "website",
    siteName: "산넘어산",
    locale: "ko_KR",
    images: [{ url: "/og/namsan.jpg", width: 1200, height: 630, alt: "노을 속 남산을 오르는 케이블카" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#E9EDDF",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${display.variable} ${body.variable} ${serifKr.variable} ${sansKr.variable}`}>
      <body>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
