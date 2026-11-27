import type { SpaceId } from "@/game/core/types";

/**
 * 화면 아래 행동 메뉴. 공간 속의 사물에 다가가 누르는 것과 같은 일을, 어디에 서 있든 한 번에 한다.
 * ids는 그 공간의 상호작용 대상 이름이다. 여러 개면 지금 쓸 수 있는 것 가운데 가장 가까운 곳으로 간다.
 * 서버가 필요한 공동 콘텐츠(숲의 발견, 지금 서울, 사진 우체통, 여행자의 엽서)는 만들어진 뒤에 여기에 더한다.
 */
export interface QuickAction {
  label: string;
  ids: string[];
}

export const QUICK_ACTIONS: Record<SpaceId, QuickAction[]> = {
  dullegil: [
    { label: "쉬어가기", ids: ["deck-rest", "bench-sun", "bench-peak", "bench-view-a", "bench-view-b"] },
    { label: "명상하기", ids: ["forest-bed-2", "forest-bed-1", "forest-bed-3"] },
  ],
  library: [
    { label: "책 읽기", ids: ["window-seat", "window-seat-west", "window-seat-east"] },
    { label: "집중하기", ids: ["window-seat", "window-seat-west", "window-seat-east"] },
    { label: "문장 남기기", ids: ["window-seat", "window-seat-west", "window-seat-east"] },
  ],
  summit: [
    { label: "앉기", ids: ["bench-west", "bench-east"] },
    { label: "야경 감상", ids: ["night-view"] },
    { label: "자물쇠", ids: ["lock-fence"] },
  ],
  cablecar: [{ label: "탑승하기", ids: ["board-lower", "board-upper"] }],
  beyond: [],
};
