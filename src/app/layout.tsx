import type { Metadata, Viewport } from "next";
import { Gowun_Dodum, Hahmlet, Jua, Noto_Sans_KR, Noto_Serif_KR } from "next/font/google";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import "./globals.css";
import "./features.css";
import "./seoullo.css";
import "./magazine.css";
import "./play.css";
import "./shared.css";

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

// 온라인 남산의 제목 글꼴. 둥글고 부드러운 고딕.
const round = Jua({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-round",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL("https://sanneomeosan.vercel.app"),
  title: "산넘어산 | 작은 서울을 여행하고, 진짜 서울을 만나다",
  description: "일상 너머, 당신만의 남산으로. 숲길을 걷고, 창가에서 책을 읽고, 서울의 밤을 바라보세요.",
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
    <html lang="ko" className={`${display.variable} ${body.variable} ${serifKr.variable} ${sansKr.variable} ${round.variable}`}>
      <body>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
