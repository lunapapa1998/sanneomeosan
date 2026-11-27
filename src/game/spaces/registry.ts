import type { SpaceId, SpaceInfo, SpaceModule } from "@/game/core/types";
import { beyond } from "./beyond";
import { cablecar } from "./cablecar";
import { dullegil } from "./dullegil";
import { library } from "./library";
import { summit } from "./summit";

/**
 * 온라인 남산의 공간 목록. 공개 공간 4개와 숨겨진 공간 1개.
 * 이름·동사·카피는 기획자가 확정한 브랜드 언어다. 임의로 고치지 않는다.
 * 새 공간은 src/game/spaces/<이름>/ 에 만들고 여기에 등록한다.
 */
export const SPACES: SpaceInfo[] = [
  {
    id: "dullegil",
    name: "남산둘레길",
    timeOfDay: "오전",
    verb: "비우다",
    copy: ["남산의 숨결을 따라,", "천천히 몸과 마음을 누이는 시간."],
    feature: "숲의 침대",
    available: true,
  },
  {
    id: "library",
    name: "남산도서관",
    timeOfDay: "오후",
    verb: "채우다",
    copy: ["남산의 풍경 곁에서,", "몰입하고 쌓아가는 시간."],
    feature: "풍경이 있는 창가 자리",
    available: false,
  },
  {
    id: "cablecar",
    name: "남산케이블카",
    timeOfDay: "노을",
    verb: "만나다",
    copy: ["계절을 건너는 남산에서,", "새로운 서울을 만나는 시간."],
    feature: "서울의 사계절",
    available: false,
  },
  {
    id: "summit",
    name: "남산 정상",
    timeOfDay: "밤",
    verb: "남기다",
    copy: ["서울의 빛을 바라보며,", "소중한 마음을 남기는 시간."],
    feature: "서울 야경과 사랑의 자물쇠",
    available: false,
  },
  {
    id: "beyond",
    name: "남산 너머",
    timeOfDay: "",
    verb: "넓히다",
    copy: ["", ""],
    feature: "남산탈출기",
    available: true,
    hidden: true,
  },
];

const MODULES: Record<SpaceId, SpaceModule> = { dullegil, library, cablecar, summit, beyond };

export const PUBLIC_SPACES = SPACES.filter((s) => !s.hidden);

export function isSpaceId(value: string | null | undefined): value is SpaceId {
  return !!value && value in MODULES;
}

export function getSpaceModule(id: SpaceId): SpaceModule {
  return MODULES[id];
}

export function getSpaceInfo(id: SpaceId): SpaceInfo {
  return SPACES.find((s) => s.id === id) ?? SPACES[0];
}
