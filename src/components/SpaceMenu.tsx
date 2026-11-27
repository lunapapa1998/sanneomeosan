"use client";

import { useEffect, useRef } from "react";
import { useGame } from "@/game/core/store";
import { PUBLIC_SPACES } from "@/game/spaces/registry";
import { BRAND } from "@/lib/brand";
import { useJournal } from "@/lib/journal";

/**
 * 공간 선택. 네 개의 공개 공간은 순서 없이 자유롭게 고를 수 있고, 언제든 다시 열 수 있다.
 * '남산 너머'는 잠긴 목적지로 보이지만, 공개 공간의 이동을 막지는 않는다.
 */
export function SpaceMenu({ can3D }: { can3D: boolean }) {
  const phase = useGame((s) => s.phase);
  const current = useGame((s) => s.spaceId);
  const enterSpace = useGame((s) => s.enterSpace);
  const openOverlay = useGame((s) => s.openOverlay);
  const closeOverlay = useGame((s) => s.closeOverlay);
  const escapeSeen = useJournal((s) => s.escapeSeen);
  const invitations = useJournal((s) => s.invitations.length);
  const nickname = useGame((s) => s.profile.nickname);
  const ref = useRef<HTMLDivElement>(null);
  const playing = phase === "playing";

  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <div className="scrim is-soft" onClick={playing ? closeOverlay : undefined}>
      <div
        ref={ref}
        className="space-menu"
        role="dialog"
        aria-modal="true"
        aria-label="공간 선택"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-menu-head">
          <div>
            <h2>{BRAND.world}</h2>
            <p>{nickname ? `${nickname} 님, ` : ""}어디부터 가도 좋습니다. 언제든 다시 고를 수 있어요.</p>
          </div>
          {playing && (
            <button type="button" className="button-quiet is-small" onClick={closeOverlay}>
              닫기
            </button>
          )}
        </div>

        <ul className="space-list">
          {PUBLIC_SPACES.map((space) => {
            const here = playing && current === space.id;
            const ready = space.available && can3D;
            return (
              <li key={space.id}>
                <button type="button" className="space-card" disabled={!ready} onClick={() => enterSpace(space.id)}>
                  <span className="space-verb">{space.verb}</span>
                  <span className="space-name">
                    {space.name}
                    <span className="space-time">{space.timeOfDay}</span>
                  </span>
                  <span className="space-copy">
                    {space.copy[0]}
                    <br />
                    {space.copy[1]}
                  </span>
                  <span className="space-feature">{space.feature}</span>
                  <span className="space-state">
                    {!space.available ? "준비 중" : !can3D ? "3D 화면이 필요해요" : here ? "지금 여기" : "들어가기"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <button
          type="button"
          className="space-card is-beyond"
          onClick={() => openOverlay(escapeSeen ? "seoullo" : "escape")}
        >
          <span className="space-verb">넓히다</span>
          <span className="space-name">
            남산 너머
            <span className="space-time">{invitations > 0 ? `초대장 ${invitations}장` : "잠긴 목적지"}</span>
          </span>
          <span className="space-copy">{BRAND.beforeCopy}</span>
          <span className="space-state">{escapeSeen ? `${BRAND.seoullo} 열기` : "남산 너머를 바라보기"}</span>
        </button>

        <div className="space-menu-foot">
          <button type="button" className="link-button" onClick={() => openOverlay("journey")}>
            {BRAND.journey}
          </button>
          {!can3D && <span>이 기기에서는 3D 공간 대신 글로 둘러보기를 쓸 수 있어요.</span>}
        </div>
      </div>
    </div>
  );
}
