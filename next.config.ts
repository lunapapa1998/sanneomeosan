import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 18차(운영 서버 보호): 서버 점검용 앱은 시험용 환경 값으로 따로 띄운다(playwright.config.ts). 운영 설정으로 켜 둔
  // 로컬 서버와 빌드 폴더가 겹치지 않게, 그때만 다른 폴더를 쓴다. 평소와 운영 배포에는 영향이 없다(값이 없으면 .next).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  cacheComponents: true,
  partialPrefetching: true,
  reactStrictMode: true,
  // 개발 서버가 화면 왼쪽 아래에 띄우는 둥근 표시를 끈다(운영 화면에는 원래 없다).
  // 휴대전화 크기에서 아래 메뉴의 첫 버튼 위에 얹혀, 로컬에서 써 볼 때와 자동 점검에서 그 버튼을 누르지 못하게 했다. 오류 안내는 그대로 뜬다.
  devIndicators: false,
  // 건네기 기능은 10차에 없앴다. 이미 건네진 링크가 끊기지 않도록, 누구나 볼 수 있는 지역 미리보기로 잇는다.
  async redirects() {
    return [
      { source: "/share/huam", destination: "/?open=seoullo:region:huam", permanent: false },
      { source: "/share/namsan", destination: "/?open=seoullo:region:namsan", permanent: false },
      { source: "/share/journey", destination: "/?open=seoullo:exhibition:romance-under-namsan", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          // X-Frame-Options는 넣지 않는다: 포트폴리오 페이지나 편집기 미리보기에 끼워 넣어 볼 수 있어야 한다.
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      {
        // 서비스 워커는 항상 최신 파일을 받도록 캐시하지 않는다.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
