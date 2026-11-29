import type { Metadata, Viewport } from "next";
import { Jua, Noto_Sans_KR } from "next/font/google";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import "./globals.css";
import "./features.css";
import "./seoullo.css";
import "./magazine.css";
import "./play.css";
import "./shared.css";

// 통합 글꼴(10차): 서비스의 모든 화면이 같은 두 글꼴을 쓴다.
// 제목은 둥글고 부드러운 고딕(Jua), 본문은 읽기 편한 고딕(Noto Sans KR). 글꼴을 다섯 개에서 두 개로 줄여 처음 뜨는 시간도 줄었다.
const sansKr = Noto_Sans_KR({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-sans-kr",
  display: "swap",
});
const round = Jua({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-round",
  display: "swap",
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
    <html lang="ko" className={`${sansKr.variable} ${round.variable}`}>
      <body>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
