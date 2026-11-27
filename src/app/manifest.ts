import type { MetadataRoute } from "next";

/** 홈 화면에 추가했을 때 앱처럼 열리도록 하는 PWA 설정. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "산넘어산",
    short_name: "산넘어산",
    description: "링크 하나로 걷는 온라인 남산",
    lang: "ko",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#E9EDDF",
    theme_color: "#E9EDDF",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
