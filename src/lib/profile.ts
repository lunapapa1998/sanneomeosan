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
/** 17차: 새로 적는 이름은 8자까지. */
export const NICKNAME_MAX = 8;
/**
 * 예전 판(16차까지)은 10자까지 받았다. 이미 저장된 9~10자 이름은 지우거나 자르지 않고 그대로 읽는다(17차 2-2).
 * 이름을 고치기 시작하면 8자 안으로 줄여야 저장된다(acceptNickname).
 */
export const NICKNAME_STORED_MAX = 10;

/** 글자 수(한글 한 음절이 한 글자). */
export function nicknameLength(name: string): number {
  return Array.from(name).length;
}

/**
 * 입력한 이름을 받아들일지. 8자 이하면 받는다. 8자를 넘으면, 예전 이름을 줄이는 중(전보다 짧아짐)일 때만 받고
 * 새로 늘리는 것은 받지 않는다(이전 값을 그대로 둔다). 저장 단계(updateProfile, enter)도 이 함수를 거친다.
 */
export function acceptNickname(next: string, prev: string): string {
  if (nicknameLength(next) <= NICKNAME_MAX) return next;
  if (next === prev) return prev;
  if (nicknameLength(next) < nicknameLength(prev)) return next;
  return prev;
}
export const CAIRN_MAX = 9;
// 16차: 소원을 여러 줄로 편히 적도록 늘렸다(예전 40자 이하의 소원은 그대로 읽힌다).
export const WISH_MAX = 200;

function sanitize(raw: unknown): Profile {
  const p = { ...DEFAULT_PROFILE };
  if (!raw || typeof raw !== "object") return p;
  const r = raw as Record<string, unknown>;
  if (typeof r.nickname === "string") p.nickname = Array.from(r.nickname).slice(0, NICKNAME_STORED_MAX).join("");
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
