import { create } from "zustand";

/**
 * 나의 서울로: 방문자가 남긴 모든 기록.
 * 개인 기록은 이 기기의 브라우저에만 저장한다. 브라우저 데이터를 지우거나 기기를 바꾸면 사라진다.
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
  /** 다른 여행자가 남긴 문장을 담아 온 것이면 그 여행자의 이름. 내가 쓴 문장에는 없다. */
  from?: string;
}

export interface LoveLock {
  id: string;
  at: string;
  color: string;
  nameA: string;
  nameB: string;
  message: string;
}

/** 허문 돌탑에 담았던 소원(15차). 나만의 기록으로 이 기기에 간직한다. 서버로 보내지 않는다. */
export interface PastWish {
  id: string;
  at: string;
  wish: string;
  /** 허물 때까지 쌓은 돌의 수. */
  stones: number;
}

export interface Companion {
  type: "cane" | "dog";
  /** 흰지팡이 손잡이 색. 본체는 언제나 흰색. */
  handle: string;
  /** 흰지팡이 끝부분 색. */
  tip: string;
}

/** 길에서 발견한 것을 나누는 네 가지 유형. 스탬프의 종류가 아니다. */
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
  /** 위치 확인 대신(또는 함께) 직접 적은 곳. 동네 이름 정도만 적는다. */
  label?: string;
}

/**
 * 신고 여부. 방문자가 스스로 표시한 값이다.
 * pending 아직 고르지 않음 / reported 직접 신고했다고 확인함 / not-needed 신고가 필요하지 않음 / skipped 신고를 진행하지 않음
 */
export type ReportState = "pending" | "reported" | "not-needed" | "skipped";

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
  /** 미션을 시작할 때 고른 지역. 기록을 마치면 이 지역의 스탬프로 이어진다. 10차 이전의 기록에는 없다(null). */
  regionId: string | null;
  /** 이 기록으로 받은 스탬프. 그 지역의 스탬프를 이미 가졌다면 기록만 남고 null이다. */
  stampId: string | null;
  /** 작성 중인 단계(외부 앱에 다녀와도 이어서 하기 위함). */
  step: number;
  /** 작성을 마친 기록인지. */
  done: boolean;
}

/**
 * 지역 스탬프. 그 지역의 이야기를 만나기 위해 나의 일상에서 발견하고 실천했다는 기록이다.
 * 그 지역에 다녀왔다는 인증이 아니다. 지역마다 한 번만 받는다. 이 기기에만 저장한다.
 */
export interface Stamp {
  id: string;
  regionId: string;
  acquiredAt: string;
  recordId: string;
  walk: WalkType;
  /** 발견한 곳(기록에 남은 자치구나 직접 적은 곳). 없으면 빈 글자. */
  district: string;
}

/** 10차 이전의 초대장. 저장된 것을 스탬프로 옮길 때만 쓴다. */
interface LegacyInvitation {
  id?: string;
  regionId?: string;
  issuedAt?: string;
  recordId?: string;
  walk?: WalkType;
  district?: string;
}

/** 서울로의 발자취: 발행된 장소에 남기는 방문 경험과 접근성 메모. 이 기기에만 저장되고 공개되지 않는다. */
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
  /** 허문 돌탑의 소원들(최근 것이 앞). */
  wishes: PastWish[];
  companion: Companion | null;
  /** 남산탈출기 도입부를 본 적이 있는지. */
  escapeSeen: boolean;
  /** 가고 싶다고 고른 남산 너머의 지역. 미션을 시작할 때 이 지역이 먼저 골라져 있다. */
  destination: string | null;
  /** 가상 튜토리얼에서 발견한 것들. 실제 참여로 치지 않는다. */
  tutorialFound: string[];
  records: SeoulloRecord[];
  stamps: Stamp[];
  /** 다녀온 온라인 남산의 공간들(공간 이름표). 남산의 네 공간을 모두 다녀오면 열리는 장식에 쓴다. */
  visited: string[];
  footprints: Footprint[];
}

const EMPTY: JournalData = {
  meditations: [],
  studies: [],
  bookmarks: [],
  locks: [],
  wishes: [],
  companion: null,
  escapeSeen: false,
  destination: null,
  tutorialFound: [],
  records: [],
  stamps: [],
  visited: [],
  footprints: [],
};

export type JournalMode = "real" | "demo";
const KEYS: Record<JournalMode, string> = {
  real: "sanneomeosan:v1:journal",
  demo: "sanneomeosan:v1:demo-journal",
};
export const JOURNAL_KEYS = KEYS;
/** 저장 형식의 판. 2부터 초대장 대신 스탬프를 쓴다. */
const SCHEMA = 2;
/** 스탬프로 옮기기 직전의 원본을 한 번 보관해 두는 곳(같은 기기 안). */
export const backupKey = (mode: JournalMode) => `${KEYS[mode]}:before-stamps`;

export const LIMITS = { title: 60, author: 40, sentence: 300, memo: 200, name: 12, message: 80, note: 300, alt: 300 };

function clip(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function list<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value.filter((v) => v && typeof v === "object") as T[]) : [];
}

const WALK_TYPES: WalkType[] = ["blocked", "broken", "narrow", "together"];

/**
 * 스탬프를 지역마다 하나로 간추린다. 같은 지역이 여러 번 있으면 가장 먼저 받은 것을 남긴다.
 * 몇 번을 돌려도 결과가 같으므로, 옮기는 일이 되풀이되어도 스탬프가 늘지 않는다.
 */
export function mergeStamps(...groups: Stamp[][]): Stamp[] {
  const byRegion = new Map<string, Stamp>();
  for (const stamp of groups.flat()) {
    if (!stamp || typeof stamp.regionId !== "string" || !stamp.regionId || typeof stamp.acquiredAt !== "string") continue;
    const kept = byRegion.get(stamp.regionId);
    if (!kept || stamp.acquiredAt < kept.acquiredAt) byRegion.set(stamp.regionId, stamp);
  }
  return [...byRegion.values()].sort((a, b) => a.acquiredAt.localeCompare(b.acquiredAt));
}

/** 예전 초대장 한 장을 스탬프로 옮긴다. 지역이 적혀 있지 않은 것은 옮기지 않는다(지역을 지어내지 않는다). */
function stampFromInvitation(inv: LegacyInvitation): Stamp | null {
  if (typeof inv.regionId !== "string" || !inv.regionId) return null;
  return {
    id: typeof inv.id === "string" && inv.id ? inv.id : `stamp-${inv.regionId}`,
    regionId: inv.regionId,
    acquiredAt: typeof inv.issuedAt === "string" && inv.issuedAt ? inv.issuedAt : new Date(0).toISOString(),
    recordId: typeof inv.recordId === "string" ? inv.recordId : "",
    walk: WALK_TYPES.includes(inv.walk as WalkType) ? (inv.walk as WalkType) : "together",
    district: typeof inv.district === "string" ? inv.district : "",
  };
}

function sanitize(raw: unknown): JournalData {
  if (!raw || typeof raw !== "object") return { ...EMPTY };
  const r = raw as Record<string, unknown>;
  const companion = r.companion as Companion | null | undefined;
  const moved = list<LegacyInvitation>(r.invitations)
    .map(stampFromInvitation)
    .filter((s): s is Stamp => !!s);
  const stamps = mergeStamps(list<Stamp>(r.stamps), moved);
  const meditations = list<MeditationLog>(r.meditations);
  const studies = list<StudyLog>(r.studies);
  const bookmarks = list<Bookmark>(r.bookmarks);
  const locks = list<LoveLock>(r.locks);
  // 다녀온 공간의 기록은 10차에 생겼다. 그 전의 방문은 남아 있는 활동 기록으로 알 수 있는 만큼만 채운다.
  const visited = Array.isArray(r.visited)
    ? r.visited.filter((v): v is string => typeof v === "string")
    : [meditations.length > 0 ? "dullegil" : "", studies.length + bookmarks.length > 0 ? "library" : "", locks.length > 0 ? "summit" : ""].filter(Boolean);
  const records = list<SeoulloRecord & { invitationId?: string | null }>(r.records).map((rec) => {
    const { invitationId, ...rest } = rec;
    const stampId = rest.stampId ?? invitationId ?? null;
    return { ...rest, stampId, regionId: rest.regionId ?? stamps.find((s) => s.recordId === rest.id)?.regionId ?? null } as SeoulloRecord;
  });
  return {
    meditations,
    studies,
    bookmarks,
    locks,
    // 15차에 생긴 기록이다. 그 전의 저장 데이터에는 없으므로 빈 목록으로 채운다(다른 기록은 그대로 둔다).
    wishes: list<PastWish>(r.wishes),
    companion: companion && (companion.type === "cane" || companion.type === "dog") ? companion : null,
    escapeSeen: r.escapeSeen === true,
    destination: typeof r.destination === "string" ? r.destination : null,
    tutorialFound: Array.isArray(r.tutorialFound) ? r.tutorialFound.filter((v): v is string => typeof v === "string") : [],
    records,
    stamps,
    visited: [...new Set(visited)],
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

function write(mode: JournalMode, data: JournalData): boolean {
  try {
    window.localStorage.setItem(KEYS[mode], JSON.stringify({ schema: SCHEMA, ...data }));
    return true;
  } catch {
    return false;
  }
}

/**
 * 저장된 기록을 읽는다. 10차 이전의 형식(초대장)이면 이때 한 번 스탬프로 옮겨 다시 저장한다.
 * 옮기기 전의 원본은 같은 기기에 따로 보관해 둔다. 옮기는 계산은 되풀이해도 결과가 같다.
 */
function read(mode: JournalMode): JournalData {
  try {
    const text = window.localStorage.getItem(KEYS[mode]);
    if (!text) return { ...EMPTY };
    const raw = JSON.parse(text) as Record<string, unknown> | null;
    const data = sanitize(raw);
    const old = !!raw && typeof raw === "object" && !(typeof raw.schema === "number" && raw.schema >= SCHEMA);
    if (old) {
      if (window.localStorage.getItem(backupKey(mode)) === null) window.localStorage.setItem(backupKey(mode), text);
      write(mode, data);
    }
    return data;
  } catch {
    return { ...EMPTY };
  }
}

interface JournalState extends JournalData {
  mode: JournalMode;
  loaded: boolean;
  hydrate: () => void;

  addMeditation: (seconds: number, planned: number | null, completed: boolean) => void;
  addStudy: (seconds: number, planned: number | null) => void;
  addBookmark: (input: Pick<Bookmark, "title" | "author" | "sentence" | "memo"> & { from?: string }) => Bookmark;
  removeBookmark: (id: string) => void;
  addLock: (input: Pick<LoveLock, "color" | "nameA" | "nameB" | "message">) => LoveLock;
  removeLock: (id: string) => void;
  /** 돌탑을 허물 때, 담았던 소원과 쌓은 돌의 수를 간직한다. */
  keepWish: (wish: string, stones: number) => void;

  setCompanion: (companion: Companion) => void;
  markEscapeSeen: () => void;
  setDestination: (regionId: string | null) => void;
  markTutorialFound: (id: string) => void;

  /** 새 기록을 시작하거나, 쓰던 기록이 있으면 그것을 돌려준다. 지역을 주면 그 지역을 향한 기록이 된다. */
  beginRecord: (regionId?: string | null) => SeoulloRecord;
  updateRecord: (id: string, patch: Partial<SeoulloRecord>) => void;
  removeRecord: (id: string) => void;
  /** 스탬프를 받는다. 그 지역의 스탬프가 이미 있으면 아무것도 하지 않고 false를 돌려준다. */
  addStamp: (stamp: Stamp) => boolean;
  /** 온라인 남산의 공간에 다녀왔음을 적는다. */
  markVisited: (spaceId: string) => void;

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
    wishes: state.wishes,
    companion: state.companion,
    escapeSeen: state.escapeSeen,
    destination: state.destination,
    tutorialFound: state.tutorialFound,
    records: state.records,
    stamps: state.stamps,
    visited: state.visited,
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
      if (input.from) bookmark.from = clip(input.from, 20).trim();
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
    keepWish: (wish, stones) => {
      const past: PastWish = { id: newId("wish"), at: new Date().toISOString(), wish: clip(wish, 40).trim(), stones: Math.max(0, Math.floor(stones)) };
      commit({ wishes: [past, ...get().wishes].slice(0, 60) });
    },

    setCompanion: (companion) => commit({ companion }),
    setDestination: (destination) => commit({ destination }),
    markEscapeSeen: () => {
      if (!get().escapeSeen) commit({ escapeSeen: true });
    },
    markTutorialFound: (id) => {
      if (!get().tutorialFound.includes(id)) commit({ tutorialFound: [...get().tutorialFound, id] });
    },

    beginRecord: (regionId) => {
      const open = get().records.find((r) => !r.done);
      if (open) {
        // 쓰던 기록이 있으면 이어 쓴다. 다른 지역에서 다시 시작했다면 향하는 지역만 바꾼다.
        if (regionId && open.regionId !== regionId) {
          const next = { ...open, regionId };
          commit({ records: get().records.map((r) => (r.id === open.id ? next : r)) });
          return next;
        }
        return open;
      }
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
        regionId: regionId ?? null,
        stampId: null,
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
      // 이미 받은 스탬프는 기록을 지워도 남는다(열린 지역은 다시 잠그지 않는다).
      commit({ records: get().records.filter((r) => r.id !== id) });
    },
    addStamp: (stamp) => {
      if (get().stamps.some((s) => s.regionId === stamp.regionId)) return false;
      commit({
        stamps: mergeStamps(get().stamps, [stamp]),
        records: get().records.map((r) => (r.id === stamp.recordId ? { ...r, stampId: stamp.id } : r)),
      });
      return true;
    },
    markVisited: (spaceId) => {
      if (!get().loaded || get().visited.includes(spaceId)) return;
      commit({ visited: [...get().visited, spaceId] });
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
        window.localStorage.removeItem(backupKey(get().mode));
      } catch {
        // 저장소를 쓸 수 없는 환경이면 메모리 안의 값만 비운다.
      }
      set({ ...EMPTY });
    },
  };
});
