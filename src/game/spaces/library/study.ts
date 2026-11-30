import { create } from "zustand";
import { ambience } from "@/game/core/ambience";
import { useGame } from "@/game/core/store";
import { useJournal } from "@/lib/journal";
import { createTimer } from "@/lib/timer";

/**
 * 창가 자리의 공부 타이머.
 * 타이머는 화면(패널)이 아니라 이 파일에 하나만 둔다. 패널을 접거나 화면 UI를 숨겨도,
 * 3D 대신 "글로 둘러보기"에서 쓰더라도 같은 시간이 계속 흐른다.
 */
export const studyTimer = createTimer();

/** 이보다 짧으면 기록하지 않는다(journal.addStudy와 같은 기준). */
export const MIN_RECORD_SECONDS = 5;

export const DURATIONS: { label: string; seconds: number | null }[] = [
  { label: "10분", seconds: 10 * 60 },
  { label: "25분", seconds: 25 * 60 },
  { label: "50분", seconds: 50 * 60 },
  { label: "자유", seconds: null },
];

export interface BookmarkDraft {
  title: string;
  author: string;
  sentence: string;
  memo: string;
}

/** 의자에서 하는 두 가지 일. 책 읽기는 쉬며 감상하는 일, 몰입하기(focus)는 공부와 업무를 위한 타이머다. */
export type SeatMode = "read" | "focus";
/** 책 읽기 안의 화면: 쉬는 중 / 문장 남기기 / 내 책갈피. */
export type ReadView = "rest" | "write" | "mine";

interface StudyUiState {
  /** 지금 창가 자리에서 하는 일. 그냥 앉으면 책 읽기다. */
  mode: SeatMode;
  readView: ReadView;
  /** 방금 일어난 일을 알리는 한 줄(패널 안에 보인다). */
  notice: string;
  /** 타이머가 도는 동안 화면이 꺼지지 않게 잡아 두었는지. */
  awake: boolean;
  /** 고른 공부 시간(초). null이면 자유 측정. */
  choice: number | null;
  /** 쓰다 만 문장. 자리에서 일어났다 다시 앉아도 남아 있다(저장 전에는 기기에 남기지 않는다). */
  draft: BookmarkDraft;
}

export const useStudyUi = create<StudyUiState>(() => ({
  mode: "read",
  readView: "rest",
  notice: "",
  awake: false,
  choice: 25 * 60,
  draft: { title: "", author: "", sentence: "", memo: "" },
}));

/** 초를 "25분", "12분 34초", "1시간 5분", "40초" 꼴로. */
export function formatSpan(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return m ? `${h}시간 ${m}분` : `${h}시간`;
  if (m > 0) return sec ? `${m}분 ${sec}초` : `${m}분`;
  return `${sec}초`;
}

function notify(notice: string, toast = false): void {
  useStudyUi.setState({ notice });
  if (toast) useGame.getState().showToast(notice);
}

function record(seconds: number, planned: number | null): void {
  const journal = useJournal.getState();
  // 기록을 아직 읽어 오지 않은 상태에서 쓰면 예전 기록을 덮어쓰게 된다.
  journal.hydrate();
  journal.addStudy(seconds, planned);
}

/**
 * 공부를 마친다. 5초 이상이면 기록한다.
 * - button: 방문자가 "마치기"를 눌렀다
 * - leave: 도서관을 떠났다
 * - unload: 창을 닫거나 다른 주소로 갔다(알릴 화면이 없다)
 */
export function finishStudy(reason: "button" | "leave" | "unload"): void {
  const timer = studyTimer.getState();
  if (timer.status === "idle") return;
  if (timer.status === "done") {
    // 다 채운 시간은 끝난 순간에 이미 기록했다.
    timer.reset();
    return;
  }
  const planned = timer.planned;
  const seconds = timer.stop();
  if (seconds >= MIN_RECORD_SECONDS) {
    record(seconds, planned);
    if (reason === "leave") notify(`도서관을 나서며 ${formatSpan(seconds)} 몰입한 시간을 기록했어요.`, true);
    else if (reason === "button") notify(`${formatSpan(seconds)} 몰입한 시간을 기록했어요.`);
  } else if (reason === "button") {
    notify(`${MIN_RECORD_SECONDS}초가 안 되는 시간은 기록하지 않았어요.`);
  }
}

/** 자리에서 일어나면 타이머를 잠시 멈춘다. 실수로 일어나도 다시 앉아 이어 갈 수 있다. */
export function pauseForAway(): void {
  const timer = studyTimer.getState();
  if (timer.status !== "running") return;
  timer.pause();
  notify("자리에서 일어나 몰입을 잠시 쉬어요. 다시 앉으면 이어서 할 수 있어요.", true);
}

// ---------- 화면 켜 두기 ----------
// 책을 읽는 동안에는 화면을 건드리지 않으므로, 타이머가 도는 동안 화면이 꺼지지 않게 한다.
// 지원하지 않는 브라우저에서는 아무 일도 하지 않는다.

let wakeLock: WakeLockSentinel | null = null;
let wakeWanted = false;

async function holdAwake(): Promise<void> {
  if (wakeLock || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
  try {
    const lock = await navigator.wakeLock.request("screen");
    if (!wakeWanted) {
      void lock.release();
      return;
    }
    wakeLock = lock;
    useStudyUi.setState({ awake: true });
    lock.addEventListener("release", () => {
      if (wakeLock === lock) wakeLock = null;
      useStudyUi.setState({ awake: false });
    });
  } catch {
    // 배터리 절약 모드 등으로 거절되면 그냥 넘어간다.
  }
}

function setAwake(on: boolean): void {
  wakeWanted = on;
  if (on) {
    void holdAwake();
  } else if (wakeLock) {
    const lock = wakeLock;
    wakeLock = null;
    void lock.release().catch(() => undefined);
  }
}

studyTimer.subscribe((state, prev) => {
  if (state.status === prev.status) return;
  setAwake(state.status === "running");
  if (state.status === "done") {
    // 고른 시간을 다 채웠다. 패널이 접혀 있거나 숨겨져 있어도 종소리와 알림으로 알린다.
    const planned = state.planned ?? Math.floor(state.elapsed);
    record(planned, state.planned);
    ambience.bell();
    notify(`${formatSpan(planned)}을 채웠어요. 기록해 두었습니다.`, true);
  }
});

if (typeof document !== "undefined") {
  // 다른 탭에 다녀오면 화면 켜 두기가 풀리므로 다시 잡는다.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && wakeWanted) void holdAwake();
  });
  // 타이머를 켜 둔 채 창을 닫아도 그때까지의 시간은 남긴다.
  window.addEventListener("pagehide", () => finishStudy("unload"));
}
