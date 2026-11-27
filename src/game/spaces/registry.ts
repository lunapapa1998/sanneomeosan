import type { SpaceId, SpaceInfo, SpaceModule } from "@/game/core/types";
import { dullegil } from "./dullegil";

/**
 * 온라인 남산의 공간 목록. 공개 공간 4개와 숨겨진 공간 1개.
 * 새 공간은 src/game/spaces/<이름>/ 에 만들고 여기에 등록한다.
 */
export const SPACES: SpaceInfo[] = [
  { id: "dullegil", name: "남산둘레길", timeOfDay: "오전", description: "산책, 새소리, 명상", available: true },
  { id: "library", name: "남산도서관", timeOfDay: "오후", description: "독서, 공부 타이머, 문장 공유", available: false },
  { id: "cablecar", name: "남산케이블카", timeOfDay: "노을", description: "탑승, 서울 풍경 감상", available: false },
  { id: "summit", name: "남산 정상", timeOfDay: "밤", description: "서울 야경, 사랑의 자물쇠", available: false },
  { id: "beyond", name: "남산 너머", timeOfDay: "", description: "후속 지시에서 설계", available: false, hidden: true },
];

const MODULES: Partial<Record<SpaceId, SpaceModule>> = {
  dullegil,
};

export function getSpaceModule(id: SpaceId): SpaceModule | undefined {
  return MODULES[id];
}

export function getSpaceInfo(id: SpaceId): SpaceInfo {
  return SPACES.find((s) => s.id === id) ?? SPACES[0];
}
