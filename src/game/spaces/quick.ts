import type { SpaceId } from "@/game/core/types";
import type { TravelKind } from "@/lib/travel";
import { useStudyUi } from "./library/study";

/**
 * 화면 아래 행동 메뉴. 공간 속의 사물에 다가가 누르는 것과 같은 일을, 어디에 서 있든 한 번에 한다.
 * ids는 그 공간의 상호작용 대상 이름이다. 여러 개면 지금 쓸 수 있는 것 가운데 가장 가까운 곳으로 간다.
 * shared 가 있으면 자리를 옮기지 않고 여행자들이 함께 남긴 것(공동 콘텐츠)을 바로 연다.
 */
export interface QuickAction {
  label: string;
  ids: string[];
  shared?: TravelKind;
  /** 공동 콘텐츠의 사물(관찰소, 우체통)로 가는 버튼. */
  needsShared?: boolean;
  /** 자리로 가기 전에 할 일(같은 자리에서 하는 일이 둘일 때 어느 쪽인지 알려 준다). */
  before?: () => void;
}

export const QUICK_ACTIONS: Record<SpaceId, QuickAction[]> = {
  dullegil: [
    // 13차(기획자 확정): 쉬어가기는 일반 벤치와 평상, 명상하기는 숲의 침대의 침대의자 세 개, 숲의 발견은 들머리 맞은편의 관찰소.
    // 쉬어가기에 침대의자를, 명상하기에 벤치나 평상(deck-rest)을 넣지 않는다. 돌탑은 여기에 넣지 않는다(다가가서 E).
    { label: "쉬어가기", ids: ["deck-rest", "bench-sun", "bench-peak", "bench-view-a", "bench-view-b"] },
    { label: "명상하기", ids: ["forest-bed-2", "forest-bed-1", "forest-bed-3"] },
    { label: "숲의 발견", ids: ["forest-watch"], needsShared: true },
  ],
  library: [
    // 책 읽기와 집중하기는 같은 창가 자리에서 하지만 서로 다른 일이다. 문장 남기기(책갈피)는 책 읽기 안에 있다.
    { label: "책 읽기", ids: ["window-seat", "window-seat-west", "window-seat-east"], before: () => useStudyUi.setState({ mode: "read", readView: "rest" }) },
    { label: "집중하기", ids: ["window-seat", "window-seat-west", "window-seat-east"], before: () => useStudyUi.setState({ mode: "focus" }) },
    { label: "여행자의 책갈피", ids: [], shared: "bookmark" },
  ],
  summit: [
    { label: "앉기", ids: ["bench-west", "bench-east"] },
    { label: "야경 감상", ids: ["night-view"] },
    { label: "자물쇠", ids: ["lock-fence"] },
    { label: "우리가 남긴 마음", ids: [], shared: "lock" },
  ],
  cablecar: [
    { label: "탑승하기", ids: ["board-lower", "board-upper"] },
    { label: "사진 우체통", ids: ["photo-postbox"], needsShared: true },
  ],
  beyond: [],
};
