import { create, type StoreApi, type UseBoundStore } from "zustand";

/**
 * 명상·공부에 함께 쓰는 타이머.
 * 탭이 뒤로 가도 시간이 틀어지지 않도록 "시작한 시각"을 기준으로 계산한다.
 */
export type TimerStatus = "idle" | "running" | "paused" | "done";

export interface TimerState {
  status: TimerStatus;
  /** 목표 시간(초). null이면 자유 측정. */
  planned: number | null;
  /** 지금까지 흐른 시간(초). */
  elapsed: number;
  start: (plannedSeconds: number | null) => void;
  pause: () => void;
  resume: () => void;
  /** 멈추고 흐른 시간(초)을 돌려준다. */
  stop: () => number;
  reset: () => void;
}

export type TimerStore = UseBoundStore<StoreApi<TimerState>>;

export function createTimer(): TimerStore {
  let startedAt = 0;
  let carried = 0;
  let handle: ReturnType<typeof setInterval> | null = null;

  const clear = () => {
    if (handle) clearInterval(handle);
    handle = null;
  };

  const store = create<TimerState>((set, get) => {
    const tick = () => {
      const s = get();
      if (s.status !== "running") return;
      const elapsed = carried + (Date.now() - startedAt) / 1000;
      if (s.planned !== null && elapsed >= s.planned) {
        clear();
        set({ elapsed: s.planned, status: "done" });
      } else {
        set({ elapsed });
      }
    };
    const run = () => {
      clear();
      startedAt = Date.now();
      handle = setInterval(tick, 250);
    };
    return {
      status: "idle",
      planned: null,
      elapsed: 0,
      start: (planned) => {
        carried = 0;
        set({ status: "running", planned, elapsed: 0 });
        run();
      },
      pause: () => {
        if (get().status !== "running") return;
        carried += (Date.now() - startedAt) / 1000;
        clear();
        set({ status: "paused", elapsed: carried });
      },
      resume: () => {
        if (get().status !== "paused") return;
        set({ status: "running" });
        run();
      },
      stop: () => {
        const s = get();
        const elapsed = s.status === "running" ? carried + (Date.now() - startedAt) / 1000 : s.elapsed;
        clear();
        carried = 0;
        set({ status: "idle", elapsed: 0, planned: null });
        return Math.floor(elapsed);
      },
      reset: () => {
        clear();
        carried = 0;
        set({ status: "idle", elapsed: 0, planned: null });
      },
    };
  });
  return store;
}

/** 초를 "3:05" 또는 "1:02:03" 꼴로. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return `${h > 0 ? `${h}:` : ""}${mm}:${String(sec).padStart(2, "0")}`;
}

/** 초를 "12분", "1시간 5분" 꼴로. */
export function formatMinutes(totalSeconds: number): string {
  const minutes = Math.max(0, Math.round(totalSeconds / 60));
  if (minutes < 60) return `${minutes}분`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}시간 ${m}분` : `${h}시간`;
}
