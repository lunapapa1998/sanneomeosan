"use client";

import type { CSSProperties } from "react";
import type { SpaceId } from "@/game/core/types";
import { PUBLISHED_REGIONS } from "@/features/regions/content";
import { PUBLIC_SPACES } from "@/game/spaces/info";
import { BRAND } from "@/lib/brand";

/** 고른 곳: 온라인 남산의 공간, 또는 남산 너머의 지역. */
export type PlaceChoice = { kind: "space"; id: SpaceId } | { kind: "region"; id: string };

/**
 * 장소 고르기. 첫 화면과 "장소 이동"이 같은 모양을 쓴다.
 * 네 개의 공간은 조건 없이 고를 수 있다. 남산 너머의 지역은 잠겨 있어도 고를 수 있고,
 * 잠긴 지역을 고르면 남산탈출기로 이어진다.
 */
export function PlacePicker({
  value,
  onChange,
  unlocked,
  current,
  can3D = true,
  name,
}: {
  value: PlaceChoice;
  onChange: (choice: PlaceChoice) => void;
  /** 초대장으로 열린 지역. */
  unlocked: string[];
  /** 지금 머무는 공간(장소 이동에서만). */
  current?: SpaceId | null;
  can3D?: boolean;
  name: string;
}) {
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
                <span className="place-card2-text">
                  <span className="place-card2-verb">{space.verb}</span>
                  <span className="place-card2-name">{space.name}</span>
                  <span className="place-card2-intro">{space.intro}</span>
                </span>
                {current === space.id && <span className="place-card2-here">지금 여기</span>}
              </label>
            );
          })}
        </div>
        {!can3D && <p className="note">이 기기에서는 3D 공간을 열 수 없어요. 글로 둘러보기는 그대로 쓸 수 있습니다.</p>}
      </fieldset>

      <fieldset className="picker-group">
        <legend>{BRAND.beyondTitle}</legend>
        <div className="picker-regions">
          {PUBLISHED_REGIONS.map((region) => {
            const on = value.kind === "region" && value.id === region.id;
            const open = unlocked.includes(region.id);
            return (
              <label key={region.id} className={`region-card2${on ? " is-on" : ""}${open ? " is-open" : ""}`} style={{ "--tone": region.color ?? "#345443" } as CSSProperties}>
                <input type="radio" name={name} checked={on} onChange={() => onChange({ kind: "region", id: region.id })} />
                <span className="region-card2-vol">{region.volume}</span>
                <span className="region-card2-name">{region.pickerName ?? region.name}</span>
                <span className="region-card2-state">{open ? "초대장으로 열림" : "잠겨 있어요"}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}
