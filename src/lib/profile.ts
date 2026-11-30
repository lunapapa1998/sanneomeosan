/**
 * 방문자 설정과 흔적을 기기 안(LocalStorage)에 저장한다.
 * 함께 걷기를 켜 둔 동안에는 이름과 옷차림만 같은 공간의 여행자에게 전해진다(game/core/together.ts).
 */

import { DEFAULT_HEART, HATS, heartColor, OUTFITS, type HatId, type OutfitId } from "./traveler";

export interface Profile {
  nickname: string;
  /** 고른 티셔츠. 열려 있는지는 받은 스탬프로 따로 확인한다(traveler.ts). */
  outfit: OutfitId;
  /** 고른 머리 장식. 없으면 null. */
  hat: HatId | null;
  /** 티셔츠 하트의 색(#RRGGBB). 여행자가 자유롭게 고른다. */
  heart: string;
  soundOn: boolean;
  /** 소리 크기 0..1. */
  volume: number;
  /** 돌탑에 올린 돌의 수. */
  cairnStones: number;
  /** 지금 쌓는 돌탑에 담은 소원(15차). 이 기기에만 있고 서버로 보내지 않는다. */
  cairnWish: string;
  /** 입장한 횟수. */
  visits: number;
  /** 함께 걷기: 같은 공간의 다른 여행자와 서로 보인다. 끄면 혼자 걷는다. */
  together: boolean;
  /** 마지막으로 고른 명상 자세(16차). 이 기기에만 저장한다. */
  meditationPose: "relax" | "lotus" | "hug";
}

export const DEFAULT_PROFILE: Profile = {
  nickname: "",
  outfit: "white",
  hat: null,
  heart: DEFAULT_HEART,
  soundOn: true,
  volume: 0.8,
  cairnStones: 0,
  cairnWish: "",
  visits: 0,
  together: true,
  meditationPose: "relax",
};

const KEY = "sanneomeosan:v1:profile";
export const NICKNAME_MAX = 10;
export const CAIRN_MAX = 9;
// 16차: 소원을 여러 줄로 편히 적도록 늘렸다(예전 40자 이하의 소원은 그대로 읽힌다).
export const WISH_MAX = 200;

function sanitize(raw: unknown): Profile {
  const p = { ...DEFAULT_PROFILE };
  if (!raw || typeof raw !== "object") return p;
  const r = raw as Record<string, unknown>;
  if (typeof r.nickname === "string") p.nickname = r.nickname.slice(0, NICKNAME_MAX);
  // 예전 판의 옷 색(쑥빛 등)은 더 쓰지 않는다. 모르는 값이면 기본 화이트로 둔다.
  if (typeof r.outfit === "string" && OUTFITS.some((c) => c.id === r.outfit)) p.outfit = r.outfit as OutfitId;
  if (typeof r.hat === "string" && HATS.some((h) => h.id === r.hat)) p.hat = r.hat as HatId;
  p.heart = heartColor(r.heart);
  if (typeof r.soundOn === "boolean") p.soundOn = r.soundOn;
  if (typeof r.volume === "number" && Number.isFinite(r.volume)) p.volume = Math.max(0, Math.min(1, r.volume));
  if (typeof r.cairnStones === "number" && Number.isFinite(r.cairnStones)) {
    p.cairnStones = Math.max(0, Math.min(CAIRN_MAX, Math.floor(r.cairnStones)));
  }
  if (typeof r.cairnWish === "string") p.cairnWish = r.cairnWish.slice(0, WISH_MAX);
  if (typeof r.together === "boolean") p.together = r.together;
  if (r.meditationPose === "relax" || r.meditationPose === "lotus" || r.meditationPose === "hug") p.meditationPose = r.meditationPose;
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
