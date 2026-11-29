"use client";

import { useEffect, useRef, useState } from "react";
import { useGame } from "@/game/core/store";
import { useDepart } from "./EntryScreen";
import { PlacePicker, type PlaceChoice } from "./PlacePicker";

/**
 * 장소 이동. 첫 화면의 장소 고르기를 그대로 쓴다.
 * 네 공간은 순서 없이 자유롭게 오가고, 남산 너머의 서울을 고르면 서울로의 지역 고르기로 이어진다.
 */
export function SpaceMenu({ can3D }: { can3D: boolean }) {
  const current = useGame((s) => s.spaceId);
  const playing = useGame((s) => s.phase === "playing");
  const closeOverlay = useGame((s) => s.closeOverlay);
  const { depart, label, stampCount } = useDepart();
  const [choice, setChoice] = useState<PlaceChoice>({ kind: "space", id: current === "beyond" ? "dullegil" : current });
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  const here = playing && choice.kind === "space" && choice.id === current;

  return (
    <div className="scrim is-soft" onClick={closeOverlay}>
      <div ref={ref} className="move-panel" role="dialog" aria-modal="true" aria-label="장소 이동" tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="move-head">
          <h2>장소 이동</h2>
          <button type="button" className="button-quiet is-small" onClick={closeOverlay}>
            닫기
          </button>
        </div>
        <PlacePicker name="move-place" value={choice} onChange={setChoice} stampCount={stampCount} current={playing ? current : null} can3D={can3D} />
        <button type="button" className="button-go" disabled={here} onClick={() => depart(choice)}>
          {here ? "지금 머무는 곳이에요" : choice.kind === "space" ? "이곳으로 이동하기" : label(choice)}
        </button>
      </div>
    </div>
  );
}
