/**
 * 작은 여행자의 옷과 머리 장식, 그리고 무엇으로 열리는지.
 * "서울을 여행할수록, 나만의 서울을 입게 됩니다."
 *
 * 지역별 보상은 이 파일 한 곳에서 관리한다. 지역이나 계절 장식을 더할 때는 목록에 한 줄을 더하면 된다.
 * 열림 여부는 언제나 받은 스탬프와 다녀온 공간에서 계산한다. 경험치, 재화, 상점, 따로 저장하는 보관함은 없다.
 *
 * 두 가지 조건(10차 지시서 14):
 * - 지역 스탬프: 일상에서 발견하고 기록해 받는다. 옷, 바게트(후암동), 남산 왕돈까스(남산), 눈 모양이 열린다. 스탬프 하나에 머리 장식은 하나다.
 * - 온라인 남산의 방문: 남산의 네 공간을 모두 다녀오면 남산 왕돈까스가 열린다.
 * 2026-12-03 기획자 결정: 남산 스탬프의 머리 장식을 남산타워에서 남산 왕돈까스로 바꾸고, 네 공간 방문 보상도 왕돈까스로 둔다.
 * 남산타워 장식은 뺐다. 그래서 왕돈까스는 두 길로 열린다. 방문으로 스탬프·옷·눈 모양이 열리지는 않는다(스탬프는 여전히 일상의 기록으로만).
 */

/** 두 지역을 모두 열었을 때의 보상에 쓰는 표시. */
export const ALL_REGIONS = "all";
/** 보상이 걸린 지역들. 이 지역의 스탬프를 모두 받으면 ALL_REGIONS 보상이 열린다. */
export const REWARD_REGION_IDS = ["huam", "namsan"] as const;
/** 남산의 네 공간. 모두 다녀오면 FOUR_SPACES 보상이 열린다. */
export const NAMSAN_SPACE_IDS = ["dullegil", "library", "summit", "cablecar"] as const;
export const FOUR_SPACES = "four-spaces";

/** word 는 티셔츠 앞에 한 줄로 적히는 글자의 지역 이름이다("I ♥ 남산"). 뒤에는 여행자의 이름이 적힌다(15차). */
export const OUTFITS = [
  { id: "white", name: "흰색", hex: "#FFFFFF", regionId: null, from: "처음부터", word: "남산" },
  { id: "sky", name: "스카이 블루", hex: "#91C3E7", regionId: "huam", from: "후암동 스탬프", word: "후암동" },
  { id: "forest", name: "포레스트 그린", hex: "#345443", regionId: "namsan", from: "남산 스탬프", word: "남산" },
  { id: "lavender", name: "라벤더", hex: "#B7A7D8", regionId: ALL_REGIONS, from: "후암동과 남산 스탬프 모두", word: "서울" },
] as const;

export const HATS = [
  { id: "baguette", name: "바게트", regionId: "huam", from: "후암동 스탬프", story: "바위위 by 따팡에서 영감을 받은 소품" },
  // 2026-12-03: 남산 스탬프 또는 네 공간 방문, 둘 중 하나로 열린다(남산타워 장식 대신).
  { id: "donkatsu", name: "남산 왕돈까스", regionId: ["namsan", FOUR_SPACES], from: "남산 스탬프 또는 남산의 네 공간을 모두 방문", story: "큼직한 돈까스에 양배추, 밥 한 덩어리, 옥수수콘, 청양고추 하나" },
] as const;

/** 티셔츠의 하트 색. 여행자가 자유롭게 고르고, 이 기기에 저장한다. */
export const DEFAULT_HEART = "#E4572E";

export type OutfitId = (typeof OUTFITS)[number]["id"];
export type HatId = (typeof HATS)[number]["id"];
/** 0 실눈, 1 조금 동그래진 눈, 2 동글동글한 눈. 서울에 대한 호기심과 발견의 즐거움을 뜻한다(시각 능력과는 무관하다). */
export type EyeStage = 0 | 1 | 2;

export interface Look {
  outfit: string;
  hat: HatId | null;
  eyes: EyeStage;
  /** 티셔츠 하트의 색. */
  heart: string;
  /** 티셔츠에 적히는 지역 이름. "I ♥ 남산"의 남산. */
  word: string;
}

/** 무엇이 열려 있는지 가리는 데 쓰는 두 가지: 스탬프를 받은 지역과 다녀온 공간. */
export interface Unlocks {
  regionIds: string[];
  visited: string[];
}

/** 열림 조건. 목록이면 그중 하나만 맞아도 열린다(남산 왕돈까스: 남산 스탬프 또는 네 공간 방문). */
function opened(regionId: string | readonly string[] | null, unlocks: Unlocks): boolean {
  if (regionId === null) return true;
  if (typeof regionId !== "string") return regionId.some((one) => opened(one, unlocks));
  if (regionId === ALL_REGIONS) return REWARD_REGION_IDS.every((id) => unlocks.regionIds.includes(id));
  if (regionId === FOUR_SPACES) return NAMSAN_SPACE_IDS.every((id) => unlocks.visited.includes(id));
  return unlocks.regionIds.includes(regionId);
}

export function isOutfitOpen(id: OutfitId, unlocks: Unlocks): boolean {
  const item = OUTFITS.find((o) => o.id === id);
  return !!item && opened(item.regionId, unlocks);
}

export function isHatOpen(id: HatId, unlocks: Unlocks): boolean {
  const item = HATS.find((h) => h.id === id);
  return !!item && opened(item.regionId, unlocks);
}

/** 눈 모양은 스탬프를 받은 지역의 수로 정한다. 어느 지역을 먼저 받았는지는 상관없다. */
export function eyeStage(regionIds: string[]): EyeStage {
  return regionIds.length >= 2 ? 2 : regionIds.length === 1 ? 1 : 0;
}

/**
 * 지금 실제로 입는 모습. 고른 옷이나 장식이 (기록을 지워서) 더는 열려 있지 않으면 기본 모습으로 돌아간다.
 */
export function resolveLook(choice: { outfit: OutfitId; hat: HatId | null; heart?: string }, unlocks: Unlocks): Look {
  const outfit = OUTFITS.find((o) => o.id === (isOutfitOpen(choice.outfit, unlocks) ? choice.outfit : "white"))!;
  const hat = choice.hat && isHatOpen(choice.hat, unlocks) ? choice.hat : null;
  return { outfit: outfit.hex, hat, eyes: eyeStage(unlocks.regionIds), heart: heartColor(choice.heart), word: outfit.word };
}

/** 저장된 하트 색이 올바른 색 값이 아니면 기본 색을 쓴다. */
export function heartColor(value: unknown): string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toUpperCase() : DEFAULT_HEART;
}

const ADJECTIVES = ["느긋한", "다정한", "조용한", "포근한", "산뜻한", "씩씩한", "말랑한", "새벽의", "노을의", "초록의"];
const NOUNS = ["여행자", "산책자", "다람쥐", "소나무", "구름", "바람", "달빛", "솔방울"];

/** 처음 온 여행자에게 붙여 주는 이름. 언제든 고칠 수 있다. */
export function randomNickname(): string {
  const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];
  return `${pick(ADJECTIVES)} ${pick(NOUNS)}`;
}

/** 받은 스탬프에서 열린 지역의 목록을 꺼낸다. */
export function regionIdsOf(stamps: { regionId: string }[]): string[] {
  return [...new Set(stamps.map((s) => s.regionId))];
}
