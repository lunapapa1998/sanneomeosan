"use client";

import { useEffect, useState } from "react";
import { useGame } from "@/game/core/store";
import type { ReactNode } from "react";
import { forestLabel, sharedContentOn, type TravelKind, type TravelPost } from "@/lib/travel";
import { useFeed } from "./api";
import { PostcardView } from "./SharedScreen";
import { SoundPlayer } from "./Sound";

/** 공간 속의 사물이나 메뉴에서 공동 콘텐츠 화면을 연다. */
export function openShared(kind: TravelKind): void {
  useGame.getState().openOverlay("shared", kind);
}

/** 공동 콘텐츠가 열려 있을 때에만 보이는 안내(글로 둘러보기의 소개 등). */
export function SharedOnly({ children }: { children: ReactNode }) {
  return sharedContentOn() ? <>{children}</> : null;
}

/** 글로 둘러보기나 활동 화면에 놓는 들어가는 문. */
export function SharedDoor({ kind, label, small }: { kind: TravelKind; label: string; small?: boolean }) {
  if (!sharedContentOn()) return null;
  return (
    <button type="button" className={small ? "link-button" : "button-quiet is-small"} onClick={() => openShared(kind)}>
      {label}
    </button>
  );
}

/**
 * 숲의 침대에서 듣는 소리 고르기. "오늘은 어떤 숲에 머물까요?"
 * 기기가 만들어 내는 기본 숲 소리와, 여행자가 남산에서 녹음해 건넨 소리를 분명히 나눠 보여 준다.
 * 녹음을 듣는 동안에는 기본 숲 소리가 멈춰 두 소리가 겹치지 않는다.
 * 13차에서도 이 고르기는 그대로 둔다(기획자 지시). 다만 숲의 발견이 사진만 받게 되어 새 녹음은 들어오지 않는다.
 * 서버에 남아 있는 녹음은 지워질 때까지 여기에서 고를 수 있다.
 */
export function ForestSounds() {
  const list = useFeed((s) => s.lists.forest);
  const load = useFeed((s) => s.load);
  const [chosen, setChosen] = useState<string | null>(null);
  const on = sharedContentOn();

  useEffect(() => {
    if (on) load("forest");
  }, [load, on]);
  if (!on) return null;

  const recordings = (list ?? []).filter((p) => p.audioUrl);
  const playing = recordings.find((p) => p.id === chosen) ?? null;
  const name = (p: TravelPost) => forestLabel(p);

  return (
    // 누워서 쉬는 화면을 가리지 않도록 접어 두고, 고르고 싶을 때만 편다.
    <details className="forest-sounds">
      <summary>오늘은 어떤 숲에 머물까요?</summary>
      <label className="forest-sound">
        <input type="radio" name="forest-sound" checked={!playing} onChange={() => setChosen(null)} />
        <span>
          기본 숲 소리 <small>이 기기에서 만든 소리</small>
        </span>
      </label>
      {recordings.slice(0, 6).map((p) => (
        <label key={p.id} className="forest-sound">
          <input type="radio" name="forest-sound" checked={chosen === p.id} onChange={() => setChosen(p.id)} />
          <span>
            {name(p)} <small>{p.nickname} 님이 남산에서 녹음해 건넨 소리</small>
          </span>
        </label>
      ))}
      {playing?.audioUrl && <SoundPlayer key={playing.id} src={playing.audioUrl} seconds={playing.audioSeconds} label={`${playing.nickname}의 녹음`} loopByDefault />}
      {list && recordings.length === 0 && <p className="note">지금은 여행자가 건넨 숲의 소리가 없어요.</p>}
    </details>
  );
}

/**
 * 케이블카 객실의 액자에 걸린 사진을 엽서로 크게 본다.
 * 큰 화면을 띄우지 않으므로 케이블카는 그대로 움직인다. 도착한 사진이 없으면 아무것도 보이지 않는다.
 */
export function FramePhotos() {
  const list = useFeed((s) => s.lists.postcard);
  const [opened, setOpened] = useState<TravelPost | null>(null);
  const photos = (list ?? []).filter((p) => p.photoUrl);
  if (!sharedContentOn() || photos.length === 0) return null;
  return (
    <>
      <button type="button" className="choice" onClick={() => setOpened(photos[0])}>
        액자 속 사진 보기
      </button>
      {opened && (
        <PostcardView
          post={opened}
          onClose={() => setOpened(null)}
          onNext={photos.length > 1 ? () => setOpened(photos[(photos.indexOf(opened) + 1) % photos.length]) : undefined}
        />
      )}
    </>
  );
}
