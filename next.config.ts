import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactStrictMode: true,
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
