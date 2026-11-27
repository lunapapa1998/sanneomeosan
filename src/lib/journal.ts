import { create } from "zustand";

/**
 * 나의 서울路: 방문자가 남긴 모든 기록.
 * 서버가 없으므로 이 기기의 브라우저에만 저장한다. 브라우저 데이터를 지우거나 기기를 바꾸면 사라진다.
 * 시연용 기록은 실제 기록과 다른 저장 공간을 쓴다(주소에 ?demo=1).
 */

export interface MeditationLog {
  id: string;
  at: string;
  /** 실제로 머문 시간(초). */
  seconds: number;
  /** 고른 시간(초). 자유 명상은 null. */
  planned: number | null;
  completed: boolean;
}

export interface StudyLog {
  id: string;
  at: string;
  seconds: number;
  planned: number | null;
}

export interface Bookmark {
  id: string;
  at: string;
  title: string;
  author: string;
  sentence: string;
  memo: string;
}

export interface LoveLock {
  id: string;
  at: string;
  color: string;
  nameA: string;
  nameB: string;
  message: string;
}

export interface Companion {
  type: "cane" | "dog";
  /** 흰지팡이 손잡이 색. 본체는 언제나 흰색. */
  handle: string;
  /** 흰지팡이 끝부분 색. */
  tip: string;
}

/** 서울路의 걸음 네 가지. */
export type WalkType = "blocked" | "broken" | "narrow" | "together";

export type LocationStatus =
  | "none"
  | "inside"
  | "outside"
  | "uncertain"
  | "denied"
  | "unavailable"
  | "timeout"
  | "unsupported";

export interface RecordLocation {
  status: LocationStatus;
  /** 확인된 자치구 이름. */
  district?: string;
  /** 소수 셋째 자리(약 100m)까지만 저장한다. */
  lat?: number;
  lng?: number;
  /** 기기가 알려 준 오차 반경(m). */
  accuracy?: number;
  checkedAt?: string;
}

export type ReportState = "pending" | "reported" | "not-needed";

export interface SeoulloRecord {
  id: string;
  /** 발견 시점. */
  createdAt: string;
  walk: WalkType | null;
  note: string;
  /** 사진이 있으면 기기 안의 사진 보관함(IndexedDB)에 같은 id로 들어 있다. */
  hasPhoto: boolean;
  /** 사진 대신 남기는 현장 묘사(대체 기록). */
  altText: string;
  location: RecordLocation;
  /** 공식 채널 신고 여부. 사용자가 스스로 확인한 값이며 검증된 것이 아니다. */
  report: ReportState;
  /** "실제로 현장에서 직접 확인했습니다"에 대한 자기 확인. */
  confirmed: boolean;
  /** 이 기록으로 받은 초대장. 한 기록은 초대장 한 장에만 쓸 수 있다. */
  invitationId: string | null;
  /** 작성 중인 단계(외부 앱에 다녀와도 이어서 하기 위함). */
  step: number;
  /** 작성을 마친 기록인지. */
  done: boolean;
}

export interface Invitation {
  id: string;
  regionId: string;
  issuedAt: string;
  recordId: string;
  walk: WalkType;
  district: string;
}

/** 서울路의 발자취: 발행된 장소에 남기는 방문 경험과 접근성 메모. 이 기기에만 저장되고 공개되지 않는다. */
export interface Footprint {
  id: string;
  placeId: string;
  /** 방문 날짜(YYYY-MM-DD). */
  visitedOn: string;
  /** 문화 및 미식 경험 */
  culture: string;
  /** 안내견 동반 경험 */
  guideDog: string;
  /** 출입구 및 이동환경 */
  entrance: string;
  /** 예약 편의 */
  booking: string;
  /** 직원의 안내와 환대 */
  hospitality: string;
  /** 개선되었으면 하는 부분 */
  improve: string;
  /** 자유 메모 */
  memo: string;
  updatedAt: string;
}

export type FootprintInput = Omit<Footprint, "id" | "updatedAt">;

export interface JournalData {
  meditations: MeditationLog[];
  studies: StudyLog[];
  bookmarks: Bookmark[];
  locks: LoveLock[];
  companion: Companion | null;
  /** 남산탈출기 도입부를 본 적이 있는지. */
  escapeSeen: boolean;
  /** 가고 싶다고 고른 남산 너머의 지역. 참여를 마치면 이 지역의 초대장으로 이어진다. */
  destination: string | null;
  /** 가상 튜토리얼에서 발견한 것들. 실제 참여로 치지 않는다. */
  tutorialFound: string[];
  records: SeoulloRecord[];
  invitations: Invitation[];
  footprints: Footprint[];
}

const EMPTY: JournalData = {
  meditations: [],
  studies: [],
  bookmarks: [],
  locks: [],
  companion: null,
  escapeSeen: false,
  destination: null,
  tutorialFound: [],
  records: [],
  invitations: [],
  footprints: [],
};

export type JournalMode = "real" | "demo";
const KEYS: Record<JournalMode, string> = {
  real: "sanneomeosan:v1:journal",
  demo: "sanneomeosan:v1:demo-journal",
};
export const JOURNAL_KEYS = KEYS;

export const LIMITS = { title: 60, author: 40, sentence: 300, memo: 200, name: 12, message: 80, note: 300, alt: 300 };

function clip(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function list<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value.filter((v) => v && typeof v === "object") as T[]) : [];
}

function sanitize(raw: unknown): JournalData {
  if (!raw || typeof raw !== "object") return { ...EMPTY };
  const r = raw as Record<string, unknown>;
  const companion = r.companion as Companion | null | undefined;
  return {
    meditations: list<MeditationLog>(r.meditations),
    studies: list<StudyLog>(r.studies),
    bookmarks: list<Bookmark>(r.bookmarks),
    locks: list<LoveLock>(r.locks),
    companion: companion && (companion.type === "cane" || companion.type === "dog") ? companion : null,
    escapeSeen: r.escapeSeen === true,
    destination: typeof r.destination === "string" ? r.destination : null,
    tutorialFound: Array.isArray(r.tutorialFound) ? r.tutorialFound.filter((v): v is string => typeof v === "string") : [],
    records: list<SeoulloRecord>(r.records),
    invitations: list<Invitation>(r.invitations),
    footprints: list<Footprint>(r.footprints),
  };
}

export function newId(prefix: string): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

function read(mode: JournalMode): JournalData {
  try {
    const text = window.localStorage.getItem(KEYS[mode]);
    return text ? sanitize(JSON.parse(text)) : { ...EMPTY };
  } catch {
    return { ...EMPTY };
  }
}

function write(mode: JournalMode, data: JournalData): boolean {
  try {
    window.localStorage.setItem(KEYS[mode], JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

interface JournalState extends JournalData {
  mode: JournalMode;
  loaded: boolean;
  hydrate: () => void;

  addMeditation: (seconds: number, planned: number | null, completed: boolean) => void;
  addStudy: (seconds: number, planned: number | null) => void;
  addBookmark: (input: Pick<Bookmark, "title" | "author" | "sentence" | "memo">) => Bookmark;
  removeBookmark: (id: string) => void;
  addLock: (input: Pick<LoveLock, "color" | "nameA" | "nameB" | "message">) => LoveLock;
  removeLock: (id: string) => void;

  setCompanion: (companion: Companion) => void;
  markEscapeSeen: () => void;
  setDestination: (regionId: string | null) => void;
  markTutorialFound: (id: string) => void;

  /** 새 기록을 시작하거나, 쓰던 기록이 있으면 그것을 돌려준다. */
  beginRecord: () => SeoulloRecord;
  updateRecord: (id: string, patch: Partial<SeoulloRecord>) => void;
  removeRecord: (id: string) => void;
  addInvitation: (invitation: Invitation) => void;

  /** 발자취를 새로 남기거나(id 없음) 고친다(id 있음). */
  saveFootprint: (input: FootprintInput, id?: string) => Footprint;
  removeFootprint: (id: string) => void;

  /** 이 기기에 저장된 기록을 모두 지운다(현재 모드만). */
  clearAll: () => void;
}

function pick(state: JournalState): JournalData {
  return {
    meditations: state.meditations,
    studies: state.studies,
    bookmarks: state.bookmarks,
    locks: state.locks,
    companion: state.companion,
    escapeSeen: state.escapeSeen,
    destination: state.destination,
    tutorialFound: state.tutorialFound,
    records: state.records,
    invitations: state.invitations,
    footprints: state.footprints,
  };
}

function detectMode(): JournalMode {
  try {
    return new URLSearchParams(window.location.search).get("demo") === "1" ? "demo" : "real";
  } catch {
    return "real";
  }
}

export const useJournal = create<JournalState>((set, get) => {
  const commit = (patch: Partial<JournalData>) => {
    set(patch);
    write(get().mode, pick(get()));
  };
  return {
    ...EMPTY,
    mode: "real",
    loaded: false,

    hydrate: () => {
      if (get().loaded) return;
      const mode = detectMode();
      set({ ...read(mode), mode, loaded: true });
    },

    addMeditation: (seconds, planned, completed) => {
      if (seconds < 5) return;
      const log: MeditationLog = { id: newId("med"), at: new Date().toISOString(), seconds, planned, completed };
      commit({ meditations: [log, ...get().meditations].slice(0, 200) });
    },
    addStudy: (seconds, planned) => {
      if (seconds < 5) return;
      const log: StudyLog = { id: newId("study"), at: new Date().toISOString(), seconds, planned };
      commit({ studies: [log, ...get().studies].slice(0, 200) });
    },
    addBookmark: (input) => {
      const bookmark: Bookmark = {
        id: newId("book"),
        at: new Date().toISOString(),
        title: clip(input.title, LIMITS.title).trim(),
        author: clip(input.author, LIMITS.author).trim(),
        sentence: clip(input.sentence, LIMITS.sentence).trim(),
        memo: clip(input.memo, LIMITS.memo).trim(),
      };
      commit({ bookmarks: [bookmark, ...get().bookmarks].slice(0, 200) });
      return bookmark;
    },
    removeBookmark: (id) => commit({ bookmarks: get().bookmarks.filter((b) => b.id !== id) }),
    addLock: (input) => {
      const lock: LoveLock = {
        id: newId("lock"),
        at: new Date().toISOString(),
        color: clip(input.color, 20),
        nameA: clip(input.nameA, LIMITS.name).trim(),
        nameB: clip(input.nameB, LIMITS.name).trim(),
        message: clip(input.message, LIMITS.message).trim(),
      };
      commit({ locks: [...get().locks, lock].slice(-60) });
      return lock;
    },
    removeLock: (id) => commit({ locks: get().locks.filter((l) => l.id !== id) }),

    setCompanion: (companion) => commit({ companion }),
    setDestination: (destination) => commit({ destination }),
    markEscapeSeen: () => {
      if (!get().escapeSeen) commit({ escapeSeen: true });
    },
    markTutorialFound: (id) => {
      if (!get().tutorialFound.includes(id)) commit({ tutorialFound: [...get().tutorialFound, id] });
    },

    beginRecord: () => {
      const open = get().records.find((r) => !r.done);
      if (open) return open;
      const record: SeoulloRecord = {
        id: newId("rec"),
        createdAt: new Date().toISOString(),
        walk: null,
        note: "",
        hasPhoto: false,
        altText: "",
        location: { status: "none" },
        report: "pending",
        confirmed: false,
        invitationId: null,
        step: 0,
        done: false,
      };
      commit({ records: [record, ...get().records] });
      return record;
    },
    updateRecord: (id, patch) => {
      commit({ records: get().records.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
    },
    removeRecord: (id) => {
      // 이미 받은 초대장은 기록을 지워도 남는다(해금한 지역은 다시 잠그지 않는다).
      commit({ records: get().records.filter((r) => r.id !== id) });
    },
    addInvitation: (invitation) => {
      commit({
        invitations: [...get().invitations, invitation],
        records: get().records.map((r) => (r.id === invitation.recordId ? { ...r, invitationId: invitation.id } : r)),
      });
    },

    saveFootprint: (input, id) => {
      const clean = (v: string) => clip(v, 400).trim();
      const footprint: Footprint = {
        id: id ?? newId("foot"),
        placeId: input.placeId,
        visitedOn: clip(input.visitedOn, 10),
        culture: clean(input.culture),
        guideDog: clean(input.guideDog),
        entrance: clean(input.entrance),
        booking: clean(input.booking),
        hospitality: clean(input.hospitality),
        improve: clean(input.improve),
        memo: clean(input.memo),
        updatedAt: new Date().toISOString(),
      };
      const others = get().footprints.filter((f) => f.id !== footprint.id);
      commit({ footprints: [footprint, ...others].slice(0, 300) });
      return footprint;
    },
    removeFootprint: (id) => commit({ footprints: get().footprints.filter((f) => f.id !== id) }),

    clearAll: () => {
      try {
        window.localStorage.removeItem(KEYS[get().mode]);
      } catch {
        // 저장소를 쓸 수 없는 환경이면 메모리 안의 값만 비운다.
      }
      set({ ...EMPTY });
    },
  };
});
