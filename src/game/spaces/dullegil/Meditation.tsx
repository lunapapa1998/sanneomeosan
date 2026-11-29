"use client";

import { useEffect, useState } from "react";
import { ActivityPanel, HideUiButton, VolumeControl } from "@/components/ActivityPanel";
import { ambience } from "@/game/core/ambience";
import { useGame } from "@/game/core/store";
import { ForestSounds, SharedDoor, SharedOnly } from "@/features/shared/Entry";
import { useJournal } from "@/lib/journal";
import { CAIRN_MAX } from "@/lib/profile";
import { createTimer, formatClock, formatMinutes } from "@/lib/timer";
import { SPACES } from "../info";
import { DULLEGIL_TEXT as T } from "./content";

/** 명상 타이머. 화면이 다시 그려져도 이어지도록 파일 단위로 하나만 둔다. */
export const meditationTimer = createTimer();

const CHOICES: { label: string; seconds: number | null }[] = [
  { label: "3분", seconds: 180 },
  { label: "5분", seconds: 300 },
  { label: "10분", seconds: 600 },
  { label: "자유", seconds: null },
];

/** 하던 명상을 멈추고 기록한다. 공간을 떠나거나 자리에서 일어날 때 부른다. */
export function endMeditation(): void {
  const { status, planned } = meditationTimer.getState();
  if (status === "running" || status === "paused") {
    const seconds = meditationTimer.getState().stop();
    useJournal.getState().addMeditation(seconds, planned, false);
  } else {
    meditationTimer.getState().reset();
  }
}

// 정해 둔 시간이 다 되면 종을 울리고 기록한다.
meditationTimer.subscribe((state, prev) => {
  if (state.status === "done" && prev.status !== "done" && state.planned !== null) {
    ambience.bell();
    useJournal.getState().addMeditation(state.planned, state.planned, true);
  }
});

/**
 * 숲의 침대에서 쓰는 명상 화면.
 * 타이머를 켜지 않아도 그냥 누워 쉴 수 있고, 켜더라도 언제든 마칠 수 있다.
 */
export function MeditationPanel({ standalone }: { standalone?: boolean }) {
  const status = meditationTimer((s) => s.status);
  const planned = meditationTimer((s) => s.planned);
  const elapsed = meditationTimer((s) => s.elapsed);
  const logs = useJournal((s) => s.meditations);
  const [choice, setChoice] = useState<number | null>(180);
  const space = SPACES.find((s) => s.id === "dullegil");

  // 3D 화면에서는 자리에서 일어나면 명상도 함께 끝난다.
  useEffect(() => {
    if (standalone) return;
    return () => endMeditation();
  }, [standalone]);

  const total = logs.reduce((sum, log) => sum + log.seconds, 0);
  const active = status === "running" || status === "paused";
  const clock = planned !== null ? Math.max(0, planned - elapsed) : elapsed;
  const collapsed = active ? `${planned !== null ? "남은 시간" : "흐른 시간"} ${formatClock(clock)}` : T.bed.place;

  return (
    <ActivityPanel title={T.bed.place} collapsedLabel={collapsed}>
      {status === "idle" && (
        <>
          {space && (
            <p>
              {space.copy[0]}
              <br />
              {space.copy[1]}
            </p>
          )}
          <p className="note">타이머 없이 그냥 누워 있어도 좋습니다.</p>
          <div className="choice-row" role="group" aria-label="명상 시간">
            {CHOICES.map((c) => (
              <button
                key={c.label}
                type="button"
                className="choice"
                aria-pressed={choice === c.seconds}
                onClick={() => setChoice(c.seconds)}
              >
                {c.label}
              </button>
            ))}
          </div>
          <button type="button" className="button-primary is-small" onClick={() => meditationTimer.getState().start(choice)}>
            명상 시작하기
          </button>
        </>
      )}

      {active && (
        <>
          <p className="note">{planned !== null ? "남은 시간" : "흐른 시간"}</p>
          <p className="clock" role="timer" aria-live="off">
            {formatClock(clock)}
          </p>
          <button type="button" className="button-quiet is-small" onClick={endMeditation}>
            명상 마치기
          </button>
        </>
      )}

      {status === "done" && (
        <>
          <p>{planned !== null ? `${formatMinutes(planned)}의 명상을 마쳤습니다.` : "명상을 마쳤습니다."}</p>
          <button type="button" className="button-quiet is-small" onClick={() => meditationTimer.getState().reset()}>
            한 번 더 하기
          </button>
        </>
      )}

      {logs.length > 0 && (
        <p className="note">
          지금까지 명상 {logs.length}번, 모두 {formatMinutes(total)}.
        </p>
      )}
      <ForestSounds />
      <VolumeControl id={standalone ? "meditation-volume-text" : "meditation-volume"} />
      <p className="note">기본 숲 소리(새소리와 바람 소리)는 이 기기에서 만든 소리입니다. 실제 남산의 현장음이 아닙니다.</p>
      {!standalone && <HideUiButton />}
    </ActivityPanel>
  );
}

/** 남산둘레길의 화면 UI: 침대의자에 누우면 명상 화면이 뜬다. */
export function DullegilOverlay() {
  const activity = useGame((s) => s.activity);
  return activity === "forest-bed" ? <MeditationPanel /> : null;
}

/** 글로 둘러보기: 남산둘레길. */
export function DullegilTour() {
  const stones = useGame((s) => s.profile.cairnStones);
  const updateProfile = useGame((s) => s.updateProfile);
  const places = [T.bed, T.seats.sun, T.seats.view, T.seats.rest, T.seats.peak];
  return (
    <>
      {T.sign.body.map((line) => (
        <p key={line} className={line.startsWith("※") ? "note" : "sheet-lines"}>
          {line}
        </p>
      ))}
      <ol className="page-list">
        {places.map((p) => (
          <li key={p.place}>
            <h3>{p.place}</h3>
            <p>{p.text}</p>
          </li>
        ))}
        <li>
          <h3>{T.cairn.place}</h3>
          <p>{T.cairn.text}</p>
          <p>
            <button
              type="button"
              className="button-quiet is-small"
              disabled={stones >= CAIRN_MAX}
              onClick={() => updateProfile({ cairnStones: Math.min(CAIRN_MAX, stones + 1) })}
            >
              {T.cairn.label}
            </button>{" "}
            <span role="status">{stones > 0 ? `지금까지 ${stones}개를 올렸어요.` : "아직 올린 돌이 없어요."}</span>
          </p>
        </li>
      </ol>
      <SharedOnly>
        <h3>{T.watch.place}</h3>
        <p>{T.watch.text}</p>
        <p>
          <SharedDoor kind="forest" label={T.watch.label} />
        </p>
      </SharedOnly>
      <h3>숲의 침대에서 명상하기</h3>
      <MeditationPanel standalone />
    </>
  );
}
