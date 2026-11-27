"use client";

import { useGame } from "@/game/core/store";
import { BRAND } from "@/lib/brand";

/** 남산탈출기. (작성 중: 다음 단계에서 채운다) */
export function EscapeFlow({ can3D }: { can3D: boolean }) {
  const closeOverlay = useGame((s) => s.closeOverlay);
  return (
    <main className="page is-cover" data-can3d={can3D}>
      <div className="page-inner">
        <h1>{BRAND.escape}</h1>
        <p>준비 중입니다.</p>
        <button type="button" className="button-quiet" onClick={closeOverlay}>
          돌아가기
        </button>
      </div>
    </main>
  );
}
