"use client";

import { useEffect, useRef } from "react";
import { HideUiButton } from "@/components/ActivityPanel";
import { useGame } from "@/game/core/store";
import { FramePhotos, SharedDoor, SharedOnly } from "@/features/shared/Entry";
import { PostcardView } from "@/features/shared/SharedScreen";
import { useMemoryRail } from "./MemoryRail";
import { CABLECAR_TEXT as T } from "./content";
import { SEASONS } from "./seasons";
import { rideLive, useCablecar } from "./state";
import { RIDE_ACTIVITY } from "./world";

/** 계절 고르기. 이 공간에 있는 동안 언제나 화면 왼쪽 위에 있다. */
function SeasonPicker() {
  const season = useCablecar((s) => s.season);
  const setSeason = useCablecar((s) => s.setSeason);
  return (
    <div className="cablecar-seasons" role="group" aria-label={T.seasons.groupLabel}>
      <span className="cablecar-seasons-label" aria-hidden="true">
        {T.seasons.label}
      </span>
      {SEASONS.map((s) => (
        <button key={s.id} type="button" className="choice cablecar-season" aria-pressed={season === s.id} onClick={() => setSeason(s.id)}>
          {s.label}
        </button>
      ))}
    </div>
  );
}

/**
 * 탑승 중의 작은 화면. 풍경이 주인공이므로 화면 아래에 얇게 둔다.
 * 진행 막대는 매 프레임 바뀌는 값이라 React 상태를 거치지 않고 직접 그린다.
 */
function RideBar() {
  const phase = useCablecar((s) => s.phase);
  const stage = useCablecar((s) => s.stage);
  const station = useCablecar((s) => s.station);
  const fast = useCablecar((s) => s.fast);
  const view = useCablecar((s) => s.view);
  const setFast = useCablecar((s) => s.setFast);
  const skip = useCablecar((s) => s.skip);
  const setSkip = useCablecar((s) => s.setSkip);
  const setView = useCablecar((s) => s.setView);
  const requestExit = useCablecar((s) => s.requestExit);
  const touch = useGame((s) => s.touch);
  const bar = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const p = useCablecar.getState().phase;
      const amount = p === "moving" ? rideLive.progress : p === "closing" || p === "docked" ? 0 : 1;
      if (bar.current) bar.current.style.transform = `scaleX(${amount.toFixed(3)})`;
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  let status: string;
  if (phase === "docked" || phase === "closing") status = T.ride.closing;
  else if (phase === "moving") {
    // 이동 중에는 station이 떠나온 승강장이다.
    status = stage === "depart" ? T.ride.depart : stage === "approach" ? T.ride.approach : station === "lower" ? T.ride.up : T.ride.down;
  } else if (phase === "opening") status = T.ride.opening;
  else if (phase === "arrived") status = T.ride.arrived;
  else status = T.ride.exiting;

  const starting = phase === "docked" || phase === "closing" || (phase === "moving" && stage === "depart");
  const underway = phase === "docked" || phase === "closing" || phase === "moving";

  return (
    <section className="cablecar-ride" aria-label={T.ride.title}>
      <p className="cablecar-ride-status" role="status" aria-live="polite">
        {status}
      </p>
      <div className="cablecar-progress" aria-hidden="true">
        <span ref={bar} />
      </div>
      {phase === "arrived" && <p className="note">{touch ? T.ride.arrivedHintTouch : T.ride.arrivedHint}</p>}
      {starting && <p className="note">{touch ? T.ride.lookHintTouch : T.ride.lookHint}</p>}
      {/*
        18차 후속(지시 15): 조작(조금 빨리·이동 건너뛰기·안에서 보기)은 언제나 한 줄에 같은 너비로 놓는다.
        예전에는 액자 사진·화면 UI 숨기기와 한 줄에 섞여 좁은 판에서 세로로 줄바꿈되었다. 도착하면 내리기가 같은 줄의 맨 앞에 온다.
      */}
      <div className="cablecar-ride-controls">
        {phase === "arrived" && (
          <button type="button" className="button-primary" onClick={requestExit}>
            {T.ride.exit}
          </button>
        )}
        {underway && (
          <button type="button" className="choice" aria-pressed={fast} onClick={() => setFast(!fast)}>
            {T.ride.faster}
          </button>
        )}
        {underway && !skip && (
          <button type="button" className="choice" onClick={() => setSkip(true)}>
            {T.ride.skip}
          </button>
        )}
        <button type="button" className="choice" onClick={() => setView(view === "inside" ? "outside" : "inside")}>
          {view === "inside" ? T.ride.viewOutside : T.ride.viewInside}
        </button>
      </div>
      <div className="cablecar-ride-tools">
        <FramePhotos />
        <HideUiButton />
      </div>
    </section>
  );
}

/** 남산케이블카의 화면 UI: 계절 고르기는 언제나, 탑승 화면은 타고 있는 동안만. 난간의 엽서를 누르면 크게 본다. */
export function CablecarOverlay() {
  const riding = useGame((s) => s.activity === RIDE_ACTIVITY);
  const opened = useMemoryRail((s) => s.opened);
  return (
    <>
      <SeasonPicker />
      {riding && <RideBar />}
      {opened && <PostcardView post={opened} onClose={() => useMemoryRail.setState({ opened: null })} />}
    </>
  );
}

/** 글로 둘러보기: 남산케이블카. 타는 과정과 사계절을 글로만 전한다. */
export function CablecarTour() {
  return (
    <>
      <p>{T.tour.intro}</p>
      <ol className="page-list">
        {T.tour.steps.map((step) => (
          <li key={step.place}>
            <h3>{step.place}</h3>
            <p>{step.text}</p>
          </li>
        ))}
      </ol>
      <SharedOnly>
        <h3>여행자의 사진 우체통</h3>
        {/* 17차: 우체통은 산 위 승강장으로 옮겼다. 문장은 자리만 고쳤다. */}
        <p>산 위 승강장에 우체통이 있습니다. 먼저 남산을 다녀온 여행자들이 건넨 사진을 보고, 내가 만난 남산을 건넬 수 있습니다. 객실 안의 작은 액자와 산 위 승강장의 서쪽 난간에도 그 사진들이 걸립니다.</p>
        <p>
          <SharedDoor kind="postcard" label="사진 우체통 열어 보기" />
        </p>
      </SharedOnly>
      <h3>{T.tour.seasonsTitle}</h3>
      <p>{T.tour.seasonsIntro}</p>
      <dl className="cablecar-tour-seasons">
        {SEASONS.map((s) => (
          <div key={s.id}>
            <dt>{s.label}</dt>
            <dd>{s.line}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
