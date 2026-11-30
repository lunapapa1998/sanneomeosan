import type { Metadata, Viewport } from "next";
import { Noto_Sans_KR } from "next/font/google";
import localFont from "next/font/local";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import "./globals.css";
import "./features.css";
import "./seoullo.css";
import "./magazine.css";
import "./play.css";
import "./shared.css";

// 통합 글꼴: 서비스의 모든 화면이 같은 두 글꼴을 쓴다.
// 제목과 강조는 서울알림체(14차, 기획자 확정. 서울남산체가 아니다), 본문은 얇은 고딕(Noto Sans KR).
// 서울알림체는 서울특별시가 배포한 원본 파일(SeoulAlrim-Bold.otf)을 고치지 않고 그대로 싣는다(README의 "외부 자원").
const sansKr = Noto_Sans_KR({
  subsets: ["latin"],
  // 300: 얇은 본문(16차의 선넘어선 본문, 걷는 화면의 시각), 500: 본문보다 한 단계 굵은 머리글.
  weight: ["300", "400", "500", "700"],
  variable: "--font-sans-kr",
  display: "swap",
});
// 제목용 한 굵기(Bold)만 싣는다. 화면의 제목이 요청하는 굵기(400~800)를 모두 이 파일이 맡아, 브라우저가 억지로 굵게 만들지 않는다.
const round = localFont({
  src: "./fonts/SeoulAlrim-Bold.otf",
  weight: "400 800",
  variable: "--font-round",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://sanneomeosan.vercel.app"),
  title: "산넘어산 | 일상 너머, 당신만의 남산으로",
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
