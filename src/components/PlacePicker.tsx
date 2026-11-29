"use client";

import { useSyncExternalStore } from "react";
import type { SpaceId } from "@/game/core/types";
import { PUBLIC_SPACES } from "@/game/spaces/info";
import { BRAND } from "@/lib/brand";

const noSubscribe = () => () => undefined;
/** "11월 30일 월요일" 꼴의 오늘 날짜. */
function todayLabel(): string {
  const now = new Date();
  return `${now.getMonth() + 1}월 ${now.getDate()}일 ${"일월화수목금토"[now.getDay()]}요일`;
}

/** 고른 곳: 온라인 남산의 공간, 또는 남산 너머의 서울. */
export type PlaceChoice = { kind: "space"; id: SpaceId } | { kind: "beyond" };

/**
 * 장소 고르기. 첫 화면과 "장소 이동"이 같은 모양을 쓴다.
 * 네 개의 공간은 조건 없이 고를 수 있다.
 * 남산 너머의 지역들은 여기에 늘어놓지 않는다. "남산 너머의 서울로" 카드 하나만 두고, 고르면 지역을 고르는 화면이 따로 열린다
 * (지역이 늘어나도 이 목록이 길어지지 않게 하기 위함이다).
 */
export function PlacePicker({
  value,
  onChange,
  current,
  can3D = true,
  name,
}: {
  value: PlaceChoice;
  onChange: (choice: PlaceChoice) => void;
  /** 지금 머무는 공간(장소 이동에서만). */
  current?: SpaceId | null;
  can3D?: boolean;
  name: string;
}) {
  const beyond = value.kind === "beyond";
  // 오늘 날짜(이 기기의 날짜). 시간은 적지 않는다. 서버가 미리 그린 화면에는 비워 두고, 기기에서 뜬 뒤에 채운다.
  const today = useSyncExternalStore(noSubscribe, todayLabel, () => "");
  return (
    <div className="picker">
      <fieldset className="picker-group">
        <legend>{BRAND.placeQuestion}</legend>
        <div className="picker-places">
          {PUBLIC_SPACES.map((space) => {
            const on = value.kind === "space" && value.id === space.id;
            return (
              <label key={space.id} className={`place-card2${on ? " is-on" : ""}`}>
                <input type="radio" name={name} checked={on} disabled={!can3D} onChange={() => onChange({ kind: "space", id: space.id })} />
                {/* 장소 그림은 그 공간을 직접 찍은 화면이다. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/places/${space.id}.jpg`} alt="" loading="lazy" />
                {/* 15차: 카드에는 그림과 이름, 오늘 날짜만 둔다. 공간의 성격은 들어가서 겪는다. */}
                <span className="place-card2-text">
                  <span className="place-card2-name">{space.name}</span>
                  <span className="place-card2-date">{today || "\u00a0"}</span>
                </span>
                {current === space.id && <span className="place-card2-here">지금 여기</span>}
              </label>
            );
          })}
        </div>
        {!can3D && <p className="note">이 기기에서는 3D 공간을 열 수 없어요. 글로 둘러보기는 그대로 쓸 수 있습니다.</p>}
        <label className={`region-card2 is-beyond${beyond ? " is-on" : ""}`}>
          <input type="radio" name={name} checked={beyond} onChange={() => onChange({ kind: "beyond" })} />
          {/* 14차: 이 카드는 지역을 고르는 다음 화면으로 들어가는 문이다. 동네 이름은 여기에 늘어놓지 않는다. */}
          <span className="region-card2-name">{BRAND.beyondCard}</span>
          <span className="region-card2-state">{BRAND.seoulloPhilosophy}</span>
        </label>
      </fieldset>
    </div>
  );
}
