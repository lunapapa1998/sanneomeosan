import { create } from "zustand";
import { useGame } from "@/game/core/store";
import { DEFAULT_SEASON, isSeason, SEASON_ENV, type Season } from "./seasons";

/**
 * 남산케이블카의 상태: 고른 계절과 탑승 진행 단계.
 * 3D 장면(Scene)과 화면 UI(Overlay)가 함께 본다.
 * 매 프레임 바뀌는 값(위치, 문이 열린 정도)은 React 상태가 아니라 아래의 rideLive에 둔다.
 */

export type Station = "lower" | "upper";
/**
 * docked 승강장에 서서 문을 열고 기다림 / closing 문이 닫히는 중 / moving 이동 중 /
 * opening 도착해서 문이 열리는 중 / arrived 탑승자가 내리기를 기다림 / exiting 승강장으로 나가는 중
 */
export type RidePhase = "docked" | "closing" | "moving" | "opening" | "arrived" | "exiting";
export type RideStage = "depart" | "cruise" | "approach";
export type RideView = "inside" | "outside";

function readQuery(name: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return new URLSearchParams(window.location.search).get(name);
  } catch {
    return null;
  }
}

// 점검용 주소 옵션. 한 번만 읽는다.
// ?ride=fast 이동 시간을 8초쯤으로 줄인다 / ?season=spring|summer|autumn|winter 시작 계절 /
// ?spawn=upper|upperboard|bench 산 위 승강장에서 시작(케이블카도 위에서 기다린다)
const SPAWN = readQuery("spawn");
const QUERY_SEASON = readQuery("season");
export const INITIAL_STATION: Station = SPAWN === "upper" || SPAWN === "upperboard" || SPAWN === "bench" ? "upper" : "lower";
const INITIAL_SEASON: Season = isSeason(QUERY_SEASON) ? QUERY_SEASON : DEFAULT_SEASON;
/** 일정한 속도로 가는 구간만 따진 시간(초). 출발·도착의 느린 구간을 더하면 한 번에 1분쯤 걸린다. */
export const CRUISE_SECONDS = readQuery("ride") === "fast" ? 6 : 54;

interface CablecarState {
  season: Season;
  phase: RidePhase;
  /** 서 있는 승강장. 이동 중에는 떠나온 승강장이다. */
  station: Station;
  stage: RideStage;
  /** 방문자가 타고 있는지(빈 차로 건너오는 경우가 있다). */
  withRider: boolean;
  fast: boolean;
  /** 17차(지시 11-2): 이동 연출 건너뛰기. 순간이동하지 않고, 몇 초 만에 빠르게 건너가 도착한다. */
  skip: boolean;
  view: RideView;
  /** 도착 뒤 "내리기"를 눌렀는지. */
  exitRequested: boolean;

  setSeason: (season: Season) => void;
  setFast: (fast: boolean) => void;
  setSkip: (skip: boolean) => void;
  setView: (view: RideView) => void;
  requestExit: () => void;
  /** 장면의 탑승 진행 코드가 단계를 넘길 때 쓴다. */
  patch: (next: Partial<Pick<CablecarState, "phase" | "station" | "stage" | "withRider" | "exitRequested">>) => void;
  /** 공간을 떠날 때: 케이블카를 처음 자리로 돌려놓는다. 고른 계절은 그대로 둔다. */
  reset: () => void;
}

/** 매 프레임 바뀌는 값. */
export const rideLive = {
  /** 줄 위의 위치. 0 = 아래 승강장, 1 = 위 승강장. */
  u: INITIAL_STATION === "upper" ? 1 : 0,
  /** 이번 이동의 진행 정도 0..1. 화면의 진행 막대가 읽는다. */
  progress: 0,
  /** 승강장 쪽 문이 열린 정도 0..1. */
  door: 1,
  timer: 0,
  /** 내릴 때 승강장으로 걸어 나간 정도 0..1. */
  exit: 0,
  /** 내린 직후 바로 다시 타지 않도록 두는 틈(초). */
  cooldown: 0,
  /** 방문자가 케이블카 없는 승강장에 서 있던 시간(초). */
  away: 0,
  /** 지금 속도(평소 속도 = 1). 바퀴와 흔들림에 쓴다. */
  speed: 0,
};

export const useCablecar = create<CablecarState>((set, get) => ({
  season: INITIAL_SEASON,
  phase: "docked",
  station: INITIAL_STATION,
  stage: "depart",
  withRider: false,
  fast: false,
  skip: false,
  view: "outside",
  exitRequested: false,

  setSeason: (season) => {
    if (get().season === season) return;
    set({ season });
    // 하늘·안개·빛은 공통 시스템이 그리므로, 계절에 맞는 값으로 덮어써 달라고 알린다.
    useGame.getState().setEnvironment(SEASON_ENV[season]);
  },
  setFast: (fast) => set({ fast }),
  setSkip: (skip) => set({ skip }),
  setView: (view) => set({ view }),
  requestExit: () => {
    if (get().phase === "arrived") set({ exitRequested: true });
  },
  patch: (next) => set(next),
  reset: () => {
    rideLive.u = INITIAL_STATION === "upper" ? 1 : 0;
    rideLive.progress = 0;
    rideLive.door = 1;
    rideLive.timer = 0;
    rideLive.exit = 0;
    rideLive.cooldown = 0;
    rideLive.away = 0;
    rideLive.speed = 0;
    set({ phase: "docked", station: INITIAL_STATION, stage: "depart", withRider: false, fast: false, skip: false, view: "outside", exitRequested: false });
  },
}));
