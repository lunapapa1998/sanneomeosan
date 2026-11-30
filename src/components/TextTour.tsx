"use client";

import { useEffect } from "react";
import { useGame } from "@/game/core/store";
import { useJournal } from "@/lib/journal";
import { getSpaceModule, PUBLIC_SPACES } from "@/game/spaces/registry";
import { BRAND } from "@/lib/brand";
import { STORY_LABEL } from "@/features/escape/labels";
import { VolumeControl } from "./ActivityPanel";

/**
 * 글로 둘러보기: 3D 탐색이 어려운 방문자를 위한 대체 경로.
 * 공간마다 같은 내용을 글과 버튼으로 제공하고, 남산 너머(서울로)로 가는 길도 똑같이 열려 있다.
 */
export function TextTour({ onBack, backLabel }: { onBack?: () => void; backLabel?: string }) {
  const openOverlay = useGame((s) => s.openOverlay);
  const loaded = useJournal((s) => s.loaded);

  // 글로 네 공간을 둘러본 것도 그 공간에 다녀온 것으로 적는다(3D를 쓰지 못해도 같은 것을 누릴 수 있게).
  useEffect(() => {
    if (!loaded) return;
    for (const space of PUBLIC_SPACES) useJournal.getState().markVisited(space.id);
  }, [loaded]);

  return (
    <main className="page">
      <div className="page-inner">
        <p className="page-brand">{BRAND.service}</p>
        <h1>{BRAND.world}, 글로 걷기</h1>
        <p className="page-lead">
          3D 화면 없이 네 개의 공간을 글과 버튼으로 둘러봅니다. 타이머와 기록 같은 기능은 여기서도 그대로 쓸 수 있습니다.
        </p>
        <VolumeControl id="tour-volume" />

        {PUBLIC_SPACES.map((space) => {
          const Tour = getSpaceModule(space.id).Tour;
          return (
            <section key={space.id} aria-labelledby={`tour-${space.id}`} className="tour-space">
              <h2 id={`tour-${space.id}`}>
                {space.name} <span className="tour-verb">{space.verb}</span>
              </h2>
              <p className="tour-copy">
                {space.copy[0]}
                <br />
                {space.copy[1]}
              </p>
              {Tour ? <Tour /> : <p>이 공간의 글 안내는 준비 중입니다.</p>}
            </section>
          );
        })}

        <section aria-labelledby="tour-beyond" className="tour-space">
          <h2 id="tour-beyond">
            남산 너머 <span className="tour-verb">넓히다</span>
          </h2>
          <p className="tour-copy">{BRAND.beforeCopy}</p>
          <p className="page-actions">
            <button type="button" className="button-quiet" onClick={() => openOverlay("escape")}>
              {/* 18차 후속(18h 5): 예전 이름(남산탈출기)을 쓰지 않는다. */}
              {STORY_LABEL} 읽기
            </button>
            <button type="button" className="button-quiet" onClick={() => openOverlay("seoullo")}>
              {BRAND.seoullo} 열기
            </button>
            <button type="button" className="button-quiet" onClick={() => openOverlay("journey")}>
              {BRAND.journey}
            </button>
          </p>
        </section>

        {onBack && (
          <p className="page-actions">
            <button type="button" className="button-primary" onClick={onBack}>
              {backLabel ?? "3D 남산으로 돌아가기"}
            </button>
          </p>
        )}
      </div>
    </main>
  );
}
