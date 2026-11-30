import type { SpaceId, SpaceInfo } from "@/game/core/types";

/**
 * 온라인 남산의 공간 목록. 공개 공간 4개와 숨겨진 공간 1개.
 * 5차 최종 지시에서 전망대(만나다)와 케이블카(남기다)의 이름과 동사가 확정되었다.
 * 이름·동사·카피는 기획자가 확정한 브랜드 언어다. 임의로 고치지 않는다.
 * (공간 코드가 이 정보를 가져다 쓸 수 있도록 3D 모듈과 분리해 둔 파일이다.)
 */
export const SPACES: SpaceInfo[] = [
  {
    id: "dullegil",
    name: "남산둘레길",
    timeOfDay: "오전",
    verb: "비우다",
    copy: ["남산의 숨결을 따라,", "천천히 몸과 마음을 누이는 시간."],
    feature: "숲의 침대",
    intro: "산책과 명상",
    available: true,
  },
  {
    id: "library",
    name: "남산도서관",
    timeOfDay: "오후",
    verb: "채우다",
    copy: ["남산의 풍경 곁에서,", "몰입하고 쌓아가는 시간."],
    feature: "풍경이 있는 창가 자리",
    intro: "독서와 몰입",
    available: true,
  },
  {
    id: "summit",
    name: "남산 전망대",
    timeOfDay: "밤",
    verb: "만나다",
    copy: ["서울의 밤에 머물다.", ""],
    feature: "서울 야경과 사랑의 자물쇠",
    intro: "야경과 마음",
    available: true,
  },
  {
    id: "cablecar",
    name: "남산케이블카",
    timeOfDay: "노을",
    verb: "남기다",
    copy: ["같은 남산, 저마다의 풍경.", ""],
    feature: "서울의 사계절",
    intro: "풍경과 기록",
    available: true,
  },
  {
    id: "beyond",
    name: "남산 너머",
    timeOfDay: "",
    verb: "넓히다",
    copy: ["", ""],
    // 18차 후속(18h 5): 예전 이름(남산탈출기)을 쓰지 않는다. 이 공간의 길찾기 튜토리얼 이름으로 바꿨다(AI 판단).
    feature: "남산 너머의 길",
    intro: "",
    available: true,
    hidden: true,
  },
];

export const PUBLIC_SPACES = SPACES.filter((s) => !s.hidden);

export function getSpaceInfo(id: SpaceId): SpaceInfo {
  return SPACES.find((s) => s.id === id) ?? SPACES[0];
}
