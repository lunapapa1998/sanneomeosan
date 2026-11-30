import type { EnvironmentPreset } from "@/game/core/types";

/**
 * 남산케이블카의 사계절.
 * 시간대는 언제나 노을로 같고, 계절마다 하늘빛·나무색·땅색·날리는 것(꽃잎, 낙엽, 눈)만 달라진다.
 * 색을 한 파일에 모아 두어, 계절을 고칠 때 이 파일만 보면 되게 했다.
 */

export type Season = "spring" | "summer" | "autumn" | "winter";

export const SEASONS: { id: Season; label: string; line: string }[] = [
  { id: "spring", label: "봄", line: "연둣빛 숲 사이로 벚꽃이 피고, 꽃잎이 바람에 날립니다." },
  { id: "summer", label: "여름", line: "짙은 초록이 산을 덮고, 맑고 따뜻한 빛이 오래 머뭅니다." },
  { id: "autumn", label: "가을", line: "붉고 노란 단풍이 노을빛과 겹쳐 산 전체가 물듭니다." },
  { id: "winter", label: "겨울", line: "눈이 내려앉은 숲 위로 차가운 빛이 번지고, 눈송이가 천천히 떨어집니다." },
];

/** 노을이 가장 또렷하게 어울리는 계절에서 시작한다. */
/** 17차(지시 11-1): 처음 고른 계절은 겨울(발표 시점에 맞춤). 계절은 이 기기의 화면에만 바뀌고 다른 여행자에게 보내지 않는다. */
export const DEFAULT_SEASON: Season = "winter";

export function isSeason(value: string | null | undefined): value is Season {
  return value === "spring" || value === "summer" || value === "autumn" || value === "winter";
}

/**
 * 해의 방향은 사계절 모두 같다(같은 노을 시각).
 * 올라가는 방향(-z)의 왼쪽 앞 40도쯤에서 낮게 비춘다. 타고 오르는 동안 해가 화면 안에 들어오게 하려는 것이다.
 * 너무 낮으면 평평한 바닥의 그림자가 거칠어져서 높이는 16도쯤으로 잡았다.
 */
export const SUN_DIRECTION: [number, number, number] = [-0.669, 0.287, -0.743];
/** 두 승강장이 모두 그림자 범위 안에 들어오는 최소 크기. */
const SHADOW_EXTENT = 142;

export const SEASON_ENV: Record<Season, EnvironmentPreset> = {
  spring: {
    skyTop: "#7B8CC6",
    skyMid: "#F0AFBC",
    skyHorizon: "#FBD8B7",
    sunColor: "#FFC49C",
    sunDirection: SUN_DIRECTION,
    sunIntensity: 2.3,
    hemiSky: "#E8DFEA",
    hemiGround: "#A6A082",
    hemiIntensity: 1.9,
    fogColor: "#FBD8B7",
    fogNear: 100,
    fogFar: 840,
    shadowExtent: SHADOW_EXTENT,
    clouds: 0.45,
    cloudColor: "#FFF1EA",
    shadowSoftness: 2.8,
    shadowStrength: 0.8,
  },
  summer: {
    skyTop: "#3F63A8",
    skyMid: "#F29C6C",
    skyHorizon: "#FFCD82",
    sunColor: "#FFB465",
    sunDirection: SUN_DIRECTION,
    sunIntensity: 2.6,
    hemiSky: "#BFC6E6",
    hemiGround: "#70805E",
    hemiIntensity: 1.7,
    fogColor: "#FFCD82",
    fogNear: 150,
    fogFar: 1050,
    shadowExtent: SHADOW_EXTENT,
    clouds: 0.5,
    cloudColor: "#FFE9D2",
    shadowSoftness: 2.8,
    shadowStrength: 0.8,
  },
  autumn: {
    skyTop: "#4F5E9A",
    skyMid: "#DE8F7E",
    skyHorizon: "#F7C48B",
    sunColor: "#FFAE6B",
    sunDirection: SUN_DIRECTION,
    sunIntensity: 2.5,
    hemiSky: "#C9B4D4",
    hemiGround: "#8A6A66",
    hemiIntensity: 1.7,
    fogColor: "#F7C48B",
    fogNear: 110,
    fogFar: 880,
    shadowExtent: SHADOW_EXTENT,
    clouds: 0.45,
    cloudColor: "#FFE8D8",
    shadowSoftness: 2.8,
    shadowStrength: 0.8,
  },
  winter: {
    skyTop: "#4C6296",
    skyMid: "#C3A8C8",
    skyHorizon: "#F3CEBB",
    sunColor: "#FFD0B0",
    sunDirection: SUN_DIRECTION,
    sunIntensity: 2.4,
    hemiSky: "#D3DBF0",
    hemiGround: "#B4B8CA",
    hemiIntensity: 2.1,
    fogColor: "#F3CEBB",
    fogNear: 70,
    fogFar: 640,
    shadowExtent: SHADOW_EXTENT,
    clouds: 0.5,
    cloudColor: "#FFF3EE",
    shadowSoftness: 2.8,
    shadowStrength: 0.8,
  },
};

export interface SeasonLook {
  /** 활엽수 잎(겨울에는 눈을 얹은 가지). */
  leaf: string[];
  /** 벚나무. 봄에만 분홍이다. */
  cherry: string[];
  /** 소나무·전나무처럼 늘 푸른 나무. */
  evergreen: string[];
  /** 겨울에 나무 꼭대기에 얹히는 눈. 없으면 비워 둔다. */
  cap: string[];
  /** 잎이 달린 정도. 여름에 가장 풍성하고 겨울에 가장 성기다. */
  canopy: number;
  trunk: string;
  groundA: string;
  groundB: string;
  /** 가파른 비탈에 드러나는 흙·바위. */
  steep: string;
  /** 산 아래 도시의 바닥. */
  cityGround: string;
  /** 건물에 곱하는 빛깔. */
  cityTint: string;
  river: string;
  /** 먼 산의 실루엣. */
  ridge: string;
  ridgeTop: string;
  cloudTop: string;
  cloudUnder: string;
  /** 지붕(겨울에는 눈이 쌓인다). */
  roof: string;
  cabinRoof: string;
  particles: {
    count: number;
    /** 알갱이 크기(m). */
    size: number;
    fall: number;
    drift: number;
    colorA: string;
    colorB: string;
    /** 1이면 동그란 눈송이, 0이면 마름모꼴 꽃잎·낙엽. */
    round: number;
  } | null;
}

export const SEASON_LOOK: Record<Season, SeasonLook> = {
  spring: {
    // 노을빛(분홍·보라)을 받으면 연두와 분홍이 탁해지므로, 바탕색을 실제보다 또렷하게 잡는다.
    leaf: ["#98D468", "#B2E079", "#84C862", "#C8E987"],
    cherry: ["#FFB3C8", "#FFC9D8", "#FF9FBA", "#FFDDE6"],
    evergreen: ["#4A8A58", "#5B9A62"],
    cap: [],
    canopy: 0.95,
    trunk: "#7A5D4C",
    groundA: "#8ECB6A",
    groundB: "#A8DA7E",
    steep: "#A7A070",
    cityGround: "#BDB6A8",
    cityTint: "#FFF6EE",
    river: "#FBE3CC",
    ridge: "#B3A9CE",
    ridgeTop: "#9D9AC6",
    cloudTop: "#F6DDE6",
    cloudUnder: "#F8B9A4",
    roof: "#4F6F78",
    cabinRoof: "#F1E7D2",
    particles: { count: 520, size: 0.1, fall: 0.85, drift: 1.3, colorA: "#F9CADA", colorB: "#FFEAEF", round: 0 },
  },
  summer: {
    leaf: ["#3D8E49", "#4EA052", "#327F44", "#62AC57"],
    cherry: ["#489A50", "#59A85A", "#3F8A48"],
    evergreen: ["#2C6846", "#38784E"],
    cap: [],
    canopy: 1.08,
    trunk: "#6E5444",
    groundA: "#4F9A4C",
    groundB: "#66AE58",
    steep: "#718A55",
    cityGround: "#AFB09F",
    cityTint: "#FFF4E2",
    river: "#FFDDA6",
    ridge: "#8D9AC4",
    ridgeTop: "#7586B8",
    cloudTop: "#F3DCCB",
    cloudUnder: "#FFB27C",
    roof: "#4F6F78",
    cabinRoof: "#F1E7D2",
    particles: null,
  },
  autumn: {
    leaf: ["#D9772E", "#E39A33", "#C9542B", "#E8B84A", "#B8452A"],
    cherry: ["#C4472E", "#D65F33", "#B33A2C"],
    evergreen: ["#3F6C4E", "#4C7A56"],
    cap: [],
    canopy: 1,
    trunk: "#6B5142",
    groundA: "#C99A4E",
    groundB: "#D9B25F",
    steep: "#A9814F",
    cityGround: "#BBAA96",
    cityTint: "#FFF0E0",
    river: "#FBD3A2",
    ridge: "#A791B8",
    ridgeTop: "#8E7FAE",
    cloudTop: "#EBCBD3",
    cloudUnder: "#F9A97E",
    roof: "#4F6F78",
    cabinRoof: "#F1E7D2",
    particles: { count: 150, size: 0.11, fall: 0.75, drift: 1.6, colorA: "#E08A2E", colorB: "#D9532B", round: 0 },
  },
  winter: {
    leaf: ["#9C8D88", "#8A7D7B", "#A89A93"],
    cherry: ["#93847F", "#A29590"],
    evergreen: ["#3E6552", "#4A735C"],
    cap: ["#F6F6F4", "#E8ECF2", "#DEE5EE"],
    canopy: 0.8,
    trunk: "#5D4A42",
    groundA: "#F1F3F6",
    groundB: "#E2E8F1",
    steep: "#BCC1CC",
    cityGround: "#E3E6EC",
    cityTint: "#F2F4FF",
    river: "#E9E2EA",
    ridge: "#BCC2DA",
    ridgeTop: "#E9ECF4",
    cloudTop: "#DDD6E4",
    cloudUnder: "#EDBFB2",
    roof: "#EEF1F5",
    cabinRoof: "#F7F8FA",
    particles: { count: 1000, size: 0.07, fall: 1.5, drift: 0.55, colorA: "#FFFFFF", colorB: "#EAF0FA", round: 1 },
  },
};
