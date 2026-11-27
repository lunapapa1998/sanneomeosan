"use client";

import { useGame } from "@/game/core/store";
import { BRAND } from "@/lib/brand";

/** 서울路. (작성 중: 다음 단계에서 채운다) */
export function SeoulloFlow() {
  const closeOverlay = useGame((s) => s.closeOverlay);
  return (
    <main className="page is-cover">
      <div className="page-inner">
        <h1>{BRAND.seoullo}</h1>
        <p>준비 중입니다.</p>
        <button type="button" className="button-quiet" onClick={closeOverlay}>
          돌아가기
        </button>
      </div>
    </main>
  );
}
