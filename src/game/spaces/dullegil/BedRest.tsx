"use client";

import { useEffect, useState } from "react";
import { ActivityPanel, VolumeControl } from "@/components/ActivityPanel";
import { live, useGame } from "@/game/core/store";
import type { CameraShot } from "@/game/core/types";
import { useFeed } from "@/features/shared/api";
import { sharedContentOn } from "@/lib/travel";
import { clockLabel } from "@/lib/clock";
import { hhmm, seoulMinutes, seoulSun, skyTime, type SkyTime } from "@/lib/sun";
import { DULLEGIL_TEXT as T } from "./content";
import { useBedRest, type BedMode } from "./meditate";
import { seasonNow, TREE_SEASONS } from "./trees";

/**
 * 숲의 침대(16차): 명상과 떨어진 독립 휴식. 다가가 누운 뒤 네 가지 쉬는 방식 가운데 하나를 고른다.
 * 타이머, 횟수, 기록, 보상이 없다. 언제든 다른 방식으로 바꾸거나 일어날 수 있다. 새 3D 공간으로 옮겨 가지 않는다.
 */
type Mode = BedMode;

const MODES: { id: Exclude<Mode, "menu">; name: string; line: string }[] = [
  { id: "sky", name: "하늘 바라보기", line: "나뭇잎 사이로 보이는 남산의 하늘." },
  { id: "trees", name: "나무 바라보기", line: "바람에 흔들리는 나뭇잎과 숲의 풍경." },
  { id: "eyes", name: "눈 감고 쉬기", line: "눈을 감고 숲의 소리에 귀 기울이는 시간." },
  { id: "gallery", name: "누워서 만나는 숲", line: "다른 여행자들이 발견한 남산의 자연 이야기." },
];

/**
 * 누운 자리에서 바라보는 구도. 기준점(침대의자의 엉덩이 자리) 기준 [오른쪽, 위, 앞] 좌표다.
 * 하늘: 머리맡 가까이에서 위를 올려다본다. 나무: 누운 채 고개를 돌려 옆의 나무와 잎을 본다.
 */
const GAZE: Record<"sky" | "trees", CameraShot> = {
  sky: { offset: [0.15, 1.35, -0.9], look: [0.2, 9, 3.2], fov: 62, yawRange: 0.9, pitchRange: 0.35 },
  trees: { offset: [0.35, 1.25, -0.7], look: [5, 3.4, 4.5], fov: 58, yawRange: 1.1, pitchRange: 0.4 },
};

/** 시간대마다 하나만 보이는 한 줄(16차 확정 문구). */
const SKY_LINE: Record<SkyTime, string> = {
  morning: "나뭇잎 사이로 들어오는 아침 햇살을 만나보세요.",
  day: "구름이 어디로 흘러가는지 가만히 바라보세요.",
  dusk: "오늘 하루의 마지막 햇살을 배웅해 보세요.",
  night: "어두워진 하늘에서 달과 별을 찾아보세요.",
};

/** 1분마다 다시 그려 시간대와 날짜를 맞춘다. */
function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** 하늘 바라보기: 실제 서울의 해 뜨고 지는 시각과 노을을 보기 좋은 때. 가상 남산의 하늘은 바꾸지 않는다. */
export function SkyInfo() {
  const now = useMinute();
  const sun = seoulSun(now);
  return (
    <div className="bed-sky">
      <p className="bed-copy">하루에 한 번쯤, 하늘을 올려다보세요.</p>
      {sun && <p className="bed-sky-line">{SKY_LINE[skyTime(seoulMinutes(now), sun)]}</p>}
      <p className="bed-sky-date">{clockLabel(now).split(" · ")[0]}</p>
      {sun && (
        <dl className="bed-sky-times">
          <div>
            <dt>해 뜨는 시간</dt>
            <dd>{hhmm(sun.rise)}</dd>
          </div>
          <div>
            <dt>해 지는 시간</dt>
            <dd>{hhmm(sun.set)}</dd>
          </div>
          <div>
            <dt>오늘의 노을 추천 감상 시간</dt>
            <dd>
              {hhmm(sun.set - 30)} ~ {hhmm(sun.set + 20)}
            </dd>
          </div>
        </dl>
      )}
      <p className="note">해가 지기 전 30분부터 해가 진 뒤 20분까지, 하늘의 색이 어떻게 달라지는지 살펴보세요.</p>
      <p className="note">
        서울 기준으로 이 기기에서 계산한 시각이에요(한국천문연구원의 일출·일몰과 같은 기준). 노을은 구름과 날씨에 따라 날마다 달라요. 화면 속 남산의 하늘은 실제
        하늘과 다릅니다.
      </p>
    </div>
  );
}

/** 나무 바라보기: 지금 계절에 실제 남산에서 만나기 좋은 나무 넷. 다른 계절은 보여 주지 않는다. */
export function TreeInfo() {
  const now = useMinute();
  const season = TREE_SEASONS[seasonNow(now)];
  return (
    <div className="bed-trees">
      <p>{season.intro}</p>
      <p className="bed-season">{season.title}</p>
      {season.sample && <p className="note">기획 검토용 샘플: 이 계절의 나무와 설명은 기획자의 확인을 기다리고 있어요.</p>}
      <ul className="bed-tree-list">
        {season.trees.map((tree) => (
          <li key={tree.name}>
            <p className="bed-tree-name">{tree.name}</p>
            <p className="bed-tree-when">
              관찰 추천 시기: {tree.when}
              {tree.origin && <span className="bed-tree-origin"> · {tree.origin}</span>}
            </p>
            <p>{tree.note}</p>
          </li>
        ))}
      </ul>
      <p className="note">관찰 추천 시기는 해마다 날씨에 따라 조금씩 달라요. 지금 실제 남산의 모습을 알려 주는 것은 아닙니다.</p>
      <p className="bed-outro">다음에 남산을 걷게 된다면, 오늘 알게 된 나무를 찾아보는 건 어떨까요?</p>
    </div>
  );
}

/** 누워서 만나는 숲: 승인된 숲의 발견 사진을 한 장씩 크게. 자동으로 넘기지 않는다. 사진을 새로 받지 않는다. */
function BedGallery() {
  const list = useFeed((s) => s.lists.forest);
  const load = useFeed((s) => s.load);
  const on = sharedContentOn();
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (on) load("forest");
  }, [load, on]);
  const photos = (list ?? []).filter((p) => p.thumbUrl || p.photoUrl);
  if (on && list === undefined) return <p className="note">불러오는 중</p>;
  if (photos.length === 0) {
    return <p className="bed-empty">아직 여행자들의 발견이 도착하지 않았어요. 잠시 남산의 하늘을 바라보는 건 어떨까요?</p>;
  }
  const i = Math.min(index, photos.length - 1);
  const post = photos[i];
  return (
    <figure className="bed-photo">
      {/* 서버가 잠깐만 내어 주는 주소라 일반 img 를 쓴다. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={post.photoUrl ?? post.thumbUrl ?? ""} alt={post.body || `${post.nickname} 여행자가 남산에서 발견한 자연 사진`} />
      <figcaption>
        {/* 17차: 숲의 발견은 분류 없이 보여 준다(사진, 이야기, 건넨 여행자). */}
        {post.body && <span className="bed-photo-body">{post.body}</span>}
        <span className="bed-photo-from">{post.nickname}</span>
      </figcaption>
      <div className="bed-photo-nav">
        <button type="button" className="button-quiet is-small" disabled={i === 0} onClick={() => setIndex(i - 1)}>
          이전 사진
        </button>
        <span aria-live="polite">
          {i + 1} / {photos.length}
        </span>
        <button type="button" className="button-quiet is-small" disabled={i >= photos.length - 1} onClick={() => setIndex(i + 1)}>
          다음 사진
        </button>
      </div>
    </figure>
  );
}

/** 누운 동안의 화면. 휴식 방식을 고르면 몰입 상태가 되어 위아래 메뉴가 잠시 거둬진다. */
export function BedPanel() {
  const mode = useBedRest((s) => s.mode);
  const setMode = (next: Mode) => useBedRest.setState({ mode: next });
  const setImmersive = useGame((s) => s.setImmersive);
  const standUp = useGame((s) => s.standUp);

  useEffect(() => {
    live.gaze = mode === "sky" || mode === "trees" ? GAZE[mode] : null;
    setImmersive(mode !== "menu");
  }, [mode, setImmersive]);

  const back = (
    <div className="flow-actions">
      <button type="button" className="button-quiet is-small" onClick={() => setMode("menu")}>
        다른 휴식 고르기
      </button>
      <button type="button" className="button-quiet is-small" onClick={standUp}>
        일어나기
      </button>
    </div>
  );

  if (mode === "eyes") {
    // 화면이 천천히 어두워진다. 어두운 화면에서도 조작을 잃지 않도록 글자와 버튼을 밝게 남긴다.
    return (
      <div className="bed-eyes" role="dialog" aria-label="눈 감고 쉬기">
        <p className="bed-eyes-line">잠시 눈을 감아보세요.</p>
        <div className="bed-eyes-tools">
          <VolumeControl id="bed-eyes-volume" />
          <div className="flow-actions">
            <button type="button" className="button-quiet is-small" onClick={() => setMode("menu")} autoFocus>
              눈 뜨기
            </button>
            <button type="button" className="button-quiet is-small" onClick={standUp}>
              일어나기
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (mode === "gallery") {
    return (
      <section className="bed-gallery" aria-label="누워서 만나는 숲">
        <p className="bed-copy">누워서 만나는 숲</p>
        <p className="note">다른 여행자들이 발견한 남산의 자연 이야기.</p>
        <BedGallery />
        {back}
      </section>
    );
  }

  if (mode === "sky" || mode === "trees") {
    return (
      <ActivityPanel title={mode === "sky" ? "하늘 바라보기" : "나무 바라보기"} defaultOpen>
        {mode === "sky" ? <SkyInfo /> : <TreeInfo />}
        {back}
      </ActivityPanel>
    );
  }

  return (
    <ActivityPanel title={T.bed.place} defaultOpen>
      <p className="bed-copy">오늘은 나무와 하늘 사이에 누워보세요.</p>
      <p>
        잠시 모든 것을 내려놓고,{" "}
        <br />
        당신만의 방식으로 숲을 느껴보세요.
      </p>
      <ul className="bed-modes">
        {MODES.map((m) =>
          m.id === "gallery" && !sharedContentOn() ? null : (
            <li key={m.id}>
              <button type="button" className="bed-mode" onClick={() => setMode(m.id)}>
                <span className="bed-mode-name">{m.name}</span>
                <span className="bed-mode-line">{m.line}</span>
              </button>
            </li>
          ),
        )}
      </ul>
    </ActivityPanel>
  );
}

/** 글로 둘러보기의 숲의 침대: 하늘과 나무의 안내만(누워서 보는 구도와 사진 화보는 3D 화면에서). */
export function BedTour() {
  return (
    <>
      <p>오늘은 나무와 하늘 사이에 누워보세요.</p>
      <h4>하늘 바라보기</h4>
      <SkyInfo />
      <h4>나무 바라보기</h4>
      <TreeInfo />
    </>
  );
}
