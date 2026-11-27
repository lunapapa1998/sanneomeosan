/**
 * 작은 여행자의 옷과 머리 장식, 그리고 무엇으로 열리는지.
 * "서울을 여행할수록, 나만의 서울을 입게 됩니다."
 *
 * 지역별 보상은 이 파일 한 곳에서 관리한다. 지역이나 계절 장식을 더할 때는 목록에 한 줄을 더하면 된다.
 * 열림 여부는 언제나 받은 초대장에서 계산한다. 경험치, 재화, 상점, 따로 저장하는 보관함은 없다.
 */

/** 두 지역을 모두 열었을 때의 보상에 쓰는 표시. */
export const ALL_REGIONS = "all";
/** 보상이 걸린 지역들. 이 지역의 초대장을 모두 받으면 ALL_REGIONS 보상이 열린다. */
export const REWARD_REGION_IDS = ["huam", "namsan"] as const;

export const OUTFITS = [
  { id: "white", name: "화이트", hex: "#FFFFFF", regionId: null, from: "처음부터" },
  { id: "sky", name: "스카이 블루", hex: "#91C3E7", regionId: "huam", from: "후암동 VOL.01의 초대장" },
  { id: "forest", name: "포레스트 그린", hex: "#345443", regionId: "namsan", from: "남산 VOL.02의 초대장" },
  { id: "lavender", name: "라벤더", hex: "#B7A7D8", regionId: ALL_REGIONS, from: "후암동과 남산의 초대장 모두" },
] as const;

export const HATS = [
  { id: "baguette", name: "바게트", regionId: "huam", from: "후암동 VOL.01의 초대장", story: "바위위 by 따팡에서 영감을 받은 소품" },
  { id: "tower", name: "남산타워", regionId: "namsan", from: "남산 VOL.02의 초대장", story: "남산 위의 타워를 작게 줄인 소품" },
] as const;

export type OutfitId = (typeof OUTFITS)[number]["id"];
export type HatId = (typeof HATS)[number]["id"];
/** 0 실눈, 1 조금 동그래진 눈, 2 동글동글한 눈. 서울에 대한 호기심과 발견의 즐거움을 뜻한다(시각 능력과는 무관하다). */
export type EyeStage = 0 | 1 | 2;

export interface Look {
  outfit: string;
  hat: HatId | null;
  eyes: EyeStage;
}

function opened(regionId: string | null, regionIds: string[]): boolean {
  if (regionId === null) return true;
  if (regionId === ALL_REGIONS) return REWARD_REGION_IDS.every((id) => regionIds.includes(id));
  return regionIds.includes(regionId);
}

export function isOutfitOpen(id: OutfitId, regionIds: string[]): boolean {
  const item = OUTFITS.find((o) => o.id === id);
  return !!item && opened(item.regionId, regionIds);
}

export function isHatOpen(id: HatId, regionIds: string[]): boolean {
  const item = HATS.find((h) => h.id === id);
  return !!item && opened(item.regionId, regionIds);
}

/** 눈 모양은 받은 지역의 수로 정한다. 어느 지역을 먼저 받았는지는 상관없다. */
export function eyeStage(regionIds: string[]): EyeStage {
  return regionIds.length >= 2 ? 2 : regionIds.length === 1 ? 1 : 0;
}

/**
 * 지금 실제로 입는 모습. 고른 옷이나 장식이 (기록을 지워서) 더는 열려 있지 않으면 기본 모습으로 돌아간다.
 */
export function resolveLook(choice: { outfit: OutfitId; hat: HatId | null }, regionIds: string[]): Look {
  const outfit = isOutfitOpen(choice.outfit, regionIds) ? choice.outfit : "white";
  const hat = choice.hat && isHatOpen(choice.hat, regionIds) ? choice.hat : null;
  return { outfit: OUTFITS.find((o) => o.id === outfit)!.hex, hat, eyes: eyeStage(regionIds) };
}

const ADJECTIVES = ["느긋한", "다정한", "조용한", "포근한", "산뜻한", "씩씩한", "말랑한", "새벽의", "노을의", "초록의"];
const NOUNS = ["여행자", "산책자", "다람쥐", "소나무", "구름", "바람", "달빛", "솔방울"];

/** 처음 온 여행자에게 붙여 주는 이름. 언제든 고칠 수 있다. */
export function randomNickname(): string {
  const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];
  return `${pick(ADJECTIVES)} ${pick(NOUNS)}`;
}

/** 받은 초대장에서 열린 지역의 목록을 꺼낸다. */
export function regionIdsOf(invitations: { regionId: string }[]): string[] {
  return [...new Set(invitations.map((i) => i.regionId))];
}
