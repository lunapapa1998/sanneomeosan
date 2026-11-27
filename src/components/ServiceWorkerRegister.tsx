"use client";

import { useEffect } from "react";

/**
 * 서비스 워커 등록. 배포 환경에서만 켠다.
 * 개발 중에는 오래된 파일이 캐시되어 혼란을 주지 않도록 등록하지 않는다.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // 등록에 실패해도 서비스 이용에는 지장이 없다.
    });
  }, []);
  return null;
}
