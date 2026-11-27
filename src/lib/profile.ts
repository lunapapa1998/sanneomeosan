/**
 * 방문자 설정과 흔적을 기기 안(LocalStorage)에만 저장한다.
 * 서버로 보내는 정보는 없다.
 */

export const OUTFIT_COLORS = [
  { id: "sage", name: "쑥빛", hex: "#8EAD91" },
  { id: "apricot", name: "살구빛", hex: "#EDBE9C" },
  { id: "sky", name: "하늘빛", hex: "#9FC3DA" },
  { id: "lilac", name: "라일락빛", hex: "#BDB0D9" },
  { id: "butter", name: "버터빛", hex: "#EFD98F" },
] as const;

export type OutfitId = (typeof OUTFIT_COLORS)[number]["id"];

export interface Profile {
  nickname: string;
  outfit: OutfitId;
  soundOn: boolean;
  /** 소리 크기 0..1. */
  volume: number;
  /** 돌탑에 올린 돌의 수. */
  cairnStones: number;
  /** 입장한 횟수. */
  visits: number;
}

export const DEFAULT_PROFILE: Profile = {
  nickname: "",
  outfit: "sage",
  soundOn: true,
  volume: 0.8,
  cairnStones: 0,
  visits: 0,
};

const KEY = "sanneomeosan:v1:profile";
export const NICKNAME_MAX = 10;
export const CAIRN_MAX = 9;

export function outfitHex(id: OutfitId): string {
  return OUTFIT_COLORS.find((c) => c.id === id)?.hex ?? OUTFIT_COLORS[0].hex;
}

function sanitize(raw: unknown): Profile {
  const p = { ...DEFAULT_PROFILE };
  if (!raw || typeof raw !== "object") return p;
  const r = raw as Record<string, unknown>;
  if (typeof r.nickname === "string") p.nickname = r.nickname.slice(0, NICKNAME_MAX);
  if (typeof r.outfit === "string" && OUTFIT_COLORS.some((c) => c.id === r.outfit)) {
    p.outfit = r.outfit as OutfitId;
  }
  if (typeof r.soundOn === "boolean") p.soundOn = r.soundOn;
  if (typeof r.volume === "number" && Number.isFinite(r.volume)) p.volume = Math.max(0, Math.min(1, r.volume));
  if (typeof r.cairnStones === "number" && Number.isFinite(r.cairnStones)) {
    p.cairnStones = Math.max(0, Math.min(CAIRN_MAX, Math.floor(r.cairnStones)));
  }
  if (typeof r.visits === "number" && Number.isFinite(r.visits)) {
    p.visits = Math.max(0, Math.floor(r.visits));
  }
  return p;
}

/** 저장소를 쓸 수 없는 환경(사생활 보호 모드 등)에서도 기본값으로 동작한다. */
export function loadProfile(): Profile {
  try {
    const text = window.localStorage.getItem(KEY);
    return text ? sanitize(JSON.parse(text)) : { ...DEFAULT_PROFILE };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveProfile(profile: Profile): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(profile));
  } catch {
    // 저장에 실패해도 이번 방문은 그대로 이어 간다.
  }
}
