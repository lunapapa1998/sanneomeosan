import type { SpaceId } from "@/game/core/types";
import type { SharedKind } from "@/lib/travel";
import { LIBRARY_SEAT_IDS } from "./library/seats";
import { useStudyUi } from "./library/study";
import { openMeditation } from "./dullegil/meditate";

/**
 * 화면 아래 행동 메뉴. 공간 속의 사물에 다가가 누르는 것과 같은 일을, 어디에 서 있든 한 번에 한다.
 * ids는 그 공간의 상호작용 대상 이름이다. 여러 개면 지금 쓸 수 있는 것 가운데 가장 가까운 곳으로 간다.
 * shared 가 있으면 자리를 옮기지 않고 여행자들이 함께 남긴 것(공동 콘텐츠)을 바로 연다.
 */
export interface QuickAction {
  label: string;
  ids: string[];
  shared?: SharedKind;
  /** 공동 콘텐츠의 사물(우체통)로 가는 버튼. 18h: 둘레길의 숲의 발견은 자리를 옮기지 않으므로(shared) 여기에 해당하지 않는다. */
  needsShared?: boolean;
  /** 자리로 가기 전에 할 일(같은 자리에서 하는 일이 둘일 때 어느 쪽인지 알려 준다). */
  before?: () => void;
  /** 자리를 옮기지 않고 지금 선 곳에서 여는 일(16차: 자유 명상). 있으면 ids 대신 이것을 부른다. */
  open?: () => void;
}

export const QUICK_ACTIONS: Record<SpaceId, QuickAction[]> = {
  dullegil: [
    // 15차(기획자 확정): 둘레길의 메인 기능은 나의 돌탑, 명상하기, 숲의 발견 셋이다.
    // "쉬어가기"는 명상하기와 겹쳐 메뉴에서 뺐다. 벤치와 평상은 그대로 있고, 다가가서 E로 앉는다.
    { label: "나의 돌탑", ids: ["cairn"] },
    // 16차: 명상하기는 숲의 침대에서 떼어 냈다. 어디서든 지금 선 자리에서 명상 설정창을 연다(침대로 옮겨 가지 않는다).
    { label: "명상하기", ids: [], open: () => openMeditation() },
    // 18h(지시 13): 숲의 발견은 지금 선 자리에서 바로 연다. 예전에는 관찰소(forest-watch) 앞으로 옮겨 세웠는데,
    // 기획자가 자동 이동을 원하지 않았다. 관찰소의 자리와 E로 여는 기능은 그대로다(다가가서 열 수도 있다).
    { label: "숲의 발견", ids: [], shared: "forest" },
  ],
  library: [
    // 책 읽기와 몰입하기는 같은 의자에서 하지만 서로 다른 일이다. 문장 남기기(책갈피)는 책 읽기 안에 있다.
    // 17차: 모든 의자 가운데 비어 있는 가장 가까운 자리로 간다(다른 여행자가 앉은 자리는 건너뛴다).
    { label: "책 읽기", ids: LIBRARY_SEAT_IDS, before: () => useStudyUi.setState({ mode: "read", readView: "rest" }) },
    { label: "몰입하기", ids: LIBRARY_SEAT_IDS, before: () => useStudyUi.setState({ mode: "focus" }) },
    { label: "여행자의 책갈피", ids: [], shared: "bookmark" },
  ],
  summit: [
    // 17차(지시 12-2): 아래에 늘 있던 "앉기"를 뺐다. 의자는 그대로 있고, 가까이 가면 그 의자의 "앉기"가 뜬다.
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
