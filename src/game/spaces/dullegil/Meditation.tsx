"use client";

import { useEffect, useState } from "react";
import { ActivityPanel, VolumeControl } from "@/components/ActivityPanel";
import { ambience } from "@/game/core/ambience";
import { live, MEDITATE_SPOT, useGame } from "@/game/core/store";
import type { FloorPose } from "@/game/core/types";
import { SharedDoor, SharedOnly } from "@/features/shared/Entry";
import { useJournal } from "@/lib/journal";
import { createTimer, formatClock, formatMinutes } from "@/lib/timer";
import { BedPanel, BedTour } from "./BedRest";
import { CairnBody, CairnPanel } from "./Cairn";
import { DULLEGIL_TEXT as T } from "./content";
import { useBedRest, useMeditate } from "./meditate";

/** 명상 타이머. 화면이 다시 그려져도 이어지도록 파일 단위로 하나만 둔다. */
export const meditationTimer = createTimer();

const CHOICES: { label: string; seconds: number | null }[] = [
  { label: "3분", seconds: 180 },
  { label: "5분", seconds: 300 },
  { label: "10분", seconds: 600 },
  { label: "자유", seconds: null },
];

/** 세 가지 명상 자세(16차, 기획자 확정). 처음부터 모두 쓸 수 있고, 잠금이나 획득 조건이 없다. */
const POSES: { id: FloorPose; name: string }[] = [
  { id: "relax", name: "편하게 앉기" },
  { id: "lotus", name: "가부좌 앉기" },
  { id: "hug", name: "무릎 감싸 안기" },
];

/** 하던 명상을 멈추고 기록한다(시간이 다 돼 이미 기록했으면 다시 기록하지 않는다). */
export function endMeditation(): void {
  const { status, planned } = meditationTimer.getState();
  if (status === "running" || status === "paused") {
    const seconds = meditationTimer.getState().stop();
    useJournal.getState().addMeditation(seconds, planned, false);
  } else {
    meditationTimer.getState().reset();
  }
}

/**
 * 17차: 명상하는 동안의 카메라. 여행자의 앞쪽 오른편 비스듬한 곳(정면 3/4)에서 약 5m 떨어져 전신을 본다.
 * 얼굴과 팔, 다리의 자세가 함께 보인다. 기준점은 앉은 자리와 방향이다(바닥이든 벤치든). 조금 둘러볼 수 있다.
 */
const MEDITATE_SHOT = { offset: [2.5, 1.55, 4.1] as [number, number, number], look: [0, 0.55, 0] as [number, number, number], fov: 46, yawRange: 0.7, pitchRange: 0.25 };

/** 명상이 이어지는 중인지(시간을 재는 중, 마친 인사, 더 머무는 중 모두). 이 동안에는 자세와 자리를 지킨다. */
function meditating(): boolean {
  const { status } = meditationTimer.getState();
  const { ended, staying } = useMeditate.getState();
  return status === "running" || status === "paused" || ended || staying;
}

/**
 * 명상을 모두 정리한다: 기록하고, 몰입 화면과 명상 구도를 거두고, 자세 고정을 풀고, 마무리 인사를 닫는다. 공간을 떠날 때도 부른다.
 * 17차: 타이머·자세·화면·이동 제한을 이 한 곳에서 함께 끈다(예전에는 화면이 다시 그려지며 창만 남는 일이 있었다).
 */
export function quitMeditation(): void {
  endMeditation();
  meditationTimer.getState().reset();
  useMeditate.setState({ setup: false, ended: false, staying: false, seat: null });
  live.focus = null;
  const game = useGame.getState();
  game.setPinned(false);
  game.setImmersive(false);
}

// 17차: 명상하던 자리가 사라지면(공간이 바뀌거나 자리 목록이 다시 정해짐) 명상도 함께 정리한다.
// 화면 부품 안이 아니라 여기서 지켜본다. 화면이 다시 그려지는 순간에도 놓치지 않는다.
useGame.subscribe((state, prev) => {
  if (state.seatedId === prev.seatedId) return;
  const seat = useMeditate.getState().seat;
  if (seat && state.seatedId !== seat && meditating()) quitMeditation();
});

// 정해 둔 시간이 다 되면 종을 울리고 한 번만 기록한다. 여행자를 일으키거나 옮기지 않고, 마무리 인사만 띄운다.
meditationTimer.subscribe((state, prev) => {
  if (state.status === "done" && prev.status !== "done" && state.planned !== null) {
    ambience.bell();
    useJournal.getState().addMeditation(state.planned, state.planned, true);
    useMeditate.setState({ ended: true });
  }
});

/** 자세를 고르는 작은 그림. 캐릭터의 실루엣을 선 몇 개로 그린다(새 미리보기 장치를 만들지 않는다). */
function PoseIcon({ pose }: { pose: FloorPose }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 44 40" width="44" height="40" aria-hidden="true">
      {pose === "relax" && (
        <g {...common}>
          <circle cx="15" cy="9" r="5.5" />
          <path d="M16.5 15 L20.5 29" />
          <path d="M20.5 30 L39 31.5" />
          <path d="M17.5 19 L9 30" />
          <path d="M4 35 H41" opacity="0.35" />
        </g>
      )}
      {pose === "lotus" && (
        <g {...common}>
          <circle cx="22" cy="8" r="5.5" />
          <path d="M22 14 V27" />
          <path d="M9 31 Q22 25 35 31 Q22 36 9 31 Z" />
          <path d="M21 18 L12 28 M23 18 L32 28" />
          <path d="M4 35 H40" opacity="0.35" />
        </g>
      )}
      {pose === "hug" && (
        <g {...common}>
          <circle cx="15" cy="8" r="5.5" />
          <path d="M16 14 L18.5 30" />
          <path d="M18.5 30 L29 19 L33 32" />
          <path d="M17 19 L28.5 21" />
          <path d="M4 35 H40" opacity="0.35" />
        </g>
      )}
    </svg>
  );
}

/**
 * 명상 설정(16차): 숲에 머물기. 자세 → 시간 → 숲의 소리 → 시작. 지금 선 자리에서 시작하고 침대로 옮기지 않는다.
 * standalone 은 3D 없이 쓰는 글로 둘러보기(자세를 바꾸지 않고 타이머와 소리만 쓴다).
 */
function MeditationSetup({ standalone }: { standalone?: boolean }) {
  const savedPose = useGame((s) => s.profile.meditationPose);
  const updateProfile = useGame((s) => s.updateProfile);
  const seatedId = useGame((s) => s.seatedId);
  const [choice, setChoice] = useState<number | null>(180);
  // 벤치·평상·침대에 이미 앉거나 누워 있으면 그 자세 그대로 명상한다.
  const resting = !standalone && !!seatedId && seatedId !== MEDITATE_SPOT;

  const start = () => {
    const game = useGame.getState();
    if (!standalone) {
      // 바닥에 앉을 수 없는 자리면(가까운 곳에도 평평한 데가 없으면) 시작하지 않는다. 알림은 sitHere 가 띄운다.
      if (!game.seatedId && !game.sitHere(savedPose)) return;
      game.setImmersive(true);
      game.setPinned(true);
      live.focus = MEDITATE_SHOT;
    }
    meditationTimer.getState().start(choice);
    useMeditate.setState({ setup: false, ended: false, staying: false, seat: standalone ? null : useGame.getState().seatedId });
  };

  return (
    <div className="meditate">
      <p className="meditate-copy">잠시, 숲에 마음을 누이세요.</p>
      <p>
        아무것도 하지 않아도 괜찮은 시간.{" "}
        <br />
        원하는 만큼 머물다 가세요.
      </p>

      {!standalone && (
        <fieldset className="meditate-step">
          <legend>어떤 자세로 명상할까요?</legend>
          <div className="pose-row">
            {POSES.map((p) => (
              <button key={p.id} type="button" className="pose-choice" aria-pressed={savedPose === p.id} onClick={() => updateProfile({ meditationPose: p.id })}>
                <PoseIcon pose={p.id} />
                <span>{p.name}</span>
              </button>
            ))}
          </div>
          {resting && <p className="note">지금 쉬고 있는 자리에서는 그 자세 그대로 명상해요.</p>}
        </fieldset>
      )}

      <fieldset className="meditate-step">
        <legend>얼마나 머물까요?</legend>
        <div className="choice-row" role="group" aria-label="명상 시간">
          {CHOICES.map((c) => (
            <button key={c.label} type="button" className="choice" aria-pressed={choice === c.seconds} onClick={() => setChoice(c.seconds)}>
              {c.label}
            </button>
          ))}
        </div>
        {choice === null && <p className="note">시간을 정하지 않고 자유롭게 머물러요.</p>}
      </fieldset>

      <div className="meditate-step">
        <p className="meditate-legend">숲의 소리</p>
        <VolumeControl id={standalone ? "meditation-volume-text" : "meditation-volume"} />
        <p className="note">숲의 소리(새소리와 바람 소리)는 이 기기에서 만든 소리입니다. 실제 남산의 현장음이 아닙니다.</p>
      </div>

      <div className="flow-actions">
        <button type="button" className="button-primary is-small" onClick={start}>
          명상 시작하기
        </button>
        {!standalone && (
          <button type="button" className="button-quiet is-small" onClick={() => useMeditate.setState({ setup: false })}>
            닫기
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * 명상하는 동안의 작은 조작과 마친 뒤의 인사. 위의 메뉴와 아래 메뉴는 몰입 상태(immersive)로 거둬져 있다.
 * 시간을 정했으면 남은 시간만 작게 보이고, 자유 명상에는 시계가 없다.
 */
function MeditationRun({ standalone }: { standalone?: boolean }) {
  const status = meditationTimer((s) => s.status);
  const planned = meditationTimer((s) => s.planned);
  const elapsed = meditationTimer((s) => s.elapsed);
  const ended = useMeditate((s) => s.ended);
  const staying = useMeditate((s) => s.staying);
  const onFloor = useGame((s) => s.seatedId === MEDITATE_SPOT);
  const active = status === "running" || status === "paused";

  const finish = () => {
    endMeditation();
    useMeditate.setState({ ended: true });
  };
  const stayMore = () => {
    meditationTimer.getState().reset();
    useMeditate.setState({ ended: false, staying: true });
  };
  // 일어나기: 바닥에서 명상했으면 일어서고, 벤치·침대에서 명상했으면 명상만 마치고 그 자리를 계속 쓴다.
  const rise = () => {
    quitMeditation();
    if (!standalone && onFloor) useGame.getState().standUp();
  };

  if (ended) {
    return (
      <div className="meditate-end" role="status">
        <p className="meditate-copy">조금은 가벼워졌나요?</p>
        <p>
          서두르지 않아도 괜찮아요.{" "}
          <br />
          조금 더 머물다 가도 좋습니다.
        </p>
        <div className="flow-actions">
          <button type="button" className="button-primary is-small" onClick={stayMore}>
            더 머물기
          </button>
          <button type="button" className="button-quiet is-small" onClick={rise}>
            {standalone || onFloor ? "일어나기" : "명상 마치기"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="meditate-run">
      {active && planned !== null && (
        <p className="meditate-clock" role="timer" aria-live="off">
          <span className="visually-hidden">남은 시간 </span>
          {formatClock(Math.max(0, planned - elapsed))}
        </p>
      )}
      <VolumeControl id={standalone ? "meditation-run-volume-text" : "meditation-run-volume"} />
      <div className="flow-actions">
        {active && (
          <button type="button" className="button-quiet is-small" onClick={finish}>
            명상 마치기
          </button>
        )}
        {(staying || onFloor) && (
          <button type="button" className="button-quiet is-small" onClick={rise}>
            {standalone || onFloor ? "일어나기" : "그만 머물기"}
          </button>
        )}
      </div>
    </div>
  );
}

/** 명상 기록(나의 여정과 같은 값). */
function MeditationLog() {
  const logs = useJournal((s) => s.meditations);
  if (logs.length === 0) return null;
  const total = logs.reduce((sum, log) => sum + log.seconds, 0);
  return (
    <p className="note">
      지금까지 명상 {logs.length}번, 모두 {formatMinutes(total)}.
    </p>
  );
}

/** 3D 화면에서 명상하는 동안: 풍경을 가리지 않는 아래쪽의 작은 띠. */
function MeditationOverlay() {
  return (
    <section className="meditate-overlay" aria-label="명상">
      <MeditationRun />
    </section>
  );
}

/** 남산둘레길의 화면 UI. */
export function DullegilOverlay() {
  const activity = useGame((s) => s.activity);
  const nearCairn = useGame((s) => s.nearbyId === "cairn" && !s.seatedId);
  const setup = useMeditate((s) => s.setup);
  const ended = useMeditate((s) => s.ended);
  const staying = useMeditate((s) => s.staying);
  const status = meditationTimer((s) => s.status);
  // 침대에서 일어나거나 공간을 떠나면 고른 휴식 방식과 바라보던 구도를 되돌린다.
  useEffect(() => {
    if (activity === "forest-bed" || useBedRest.getState().mode === "menu") return;
    useBedRest.setState({ mode: "menu" });
    live.gaze = null;
    useGame.getState().setImmersive(false);
  }, [activity]);
  if (status === "running" || status === "paused" || ended || staying) return <MeditationOverlay />;
  if (setup) {
    return (
      <ActivityPanel title="숲에 머물기" defaultOpen wide>
        <MeditationSetup />
        <MeditationLog />
      </ActivityPanel>
    );
  }
  // 16차: 숲의 침대는 명상과 떨어진 독립 휴식이다. 누우면 휴식 고르기가 뜬다.
  if (activity === "forest-bed") return <BedPanel />;
  // 돌탑 곁에 서 있는 동안에만 돌탑 창이 뜬다. 걸어서 멀어지면 사라진다.
  return nearCairn ? <CairnPanel /> : null;
}

/** 글로 둘러보기의 명상: 자세 없이 시간과 소리만. */
function MeditationTour() {
  const status = meditationTimer((s) => s.status);
  const ended = useMeditate((s) => s.ended);
  const staying = useMeditate((s) => s.staying);
  const busy = status === "running" || status === "paused" || ended || staying;
  return (
    <>
      {busy ? <MeditationRun standalone /> : <MeditationSetup standalone />}
      <MeditationLog />
    </>
  );
}

/** 글로 둘러보기: 남산둘레길. */
export function DullegilTour() {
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
          <CairnBody />
        </li>
      </ol>
      <SharedOnly>
        <h3>{T.watch.place}</h3>
        <p>{T.watch.text}</p>
        <p>
          <SharedDoor kind="forest" label={T.watch.label} />
        </p>
      </SharedOnly>
      <h3>숲에 머물기</h3>
      <MeditationTour />
      <h3>{T.bed.place}</h3>
      <BedTour />
    </>
  );
}
