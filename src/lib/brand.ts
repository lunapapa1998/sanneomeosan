import type { WalkType } from "./journal";

/**
 * 확정된 브랜드 언어. 기획자가 정한 문장이므로 임의로 고치지 않는다.
 * 화면과 문서는 이 파일의 문장을 그대로 가져다 쓴다.
 */
export const BRAND = {
  service: "산넘어산",
  mainCopy: "오늘, 남산 갈래?",
  /** 서비스의 정의 */
  concept: "PLAYABLE CITY MAGAZINE",
  tagline: "작은 서울을 여행하고, 진짜 서울을 만나다.",
  entryTitle: "일상 너머, 당신만의 남산으로.",
  entryBody: "숲길을 걷고, 창가에서 책을 읽고, 서울의 밤을 바라보세요. 케이블카를 타고 여행자들이 남긴 풍경도 만나보세요. 마음에 드는 공간에서 원하는 만큼 머물다 가세요.",
  placeQuestion: "오늘은 어디에 머물까요?",
  beyondTitle: "남산 너머의 서울",
  storyLines: ["함께 있지만 혼자여도 좋은 곳.", "서울의 취향을 수집하다."],
  /** 캐릭터 수집 */
  traveler: "나의 여행자",
  collectionCopy: "서울을 여행할수록, 나만의 서울을 입게 됩니다.",
  /**
   * 세 브랜드의 메시지와 역할(기획자 확정, 2026-11-28 E단계 지시서 03).
   * 산넘어산은 가상 여행과 휴식, 선넘어선은 시민 참여와 변화, 서울路는 지역 문화와 새로운 발견을 맡는다.
   */
  messages: { service: "서울의 오늘을 마주하다.", team: "서울의 내일을 만들어가다.", seoullo: "새로운 서울을 만나다." },
  roles: { service: "가상 여행과 휴식", team: "시민 참여와 변화", seoullo: "지역 문화와 새로운 발견" },
  /** 서비스 전체의 흐름(지시서 14). */
  flow: ["머물다", "담다", "건네다", "만나다"],
  /** 지금, 서울(지시서 08). 공식 영상의 연결 허락이 확인되기 전에는 버튼을 열지 않는다. */
  nowSeoul: {
    title: "지금, 서울",
    lines: ["오늘의 서울은 어떤 모습일까요?", "가상의 남산에서 잠시 현실의 서울을 마주해 보세요."],
    button: "오늘의 서울 바라보기",
  },
  /** 공개 세계관 */
  world: "온라인 남산",
  /** 숨겨진 세계관 */
  escape: "남산탈출기",
  /** 현실 참여 시스템 */
  seoullo: "서울路",
  /** 사회적 캠페인 */
  campaign: "서울의 남산화",
  /** 개인 여행 기록 */
  journey: "나의 서울路",
  campaignCopy: "서울의 모든 길이 남산이 될 때까지.",
  declaration: [
    "마음껏 남산을 즐기세요.",
    "그리고 남산 너머의 서울이 궁금하다면,",
    "그곳의 풍경도 함께 만나보세요.",
    "우리가 누리는 서울을",
    "더 많은 사람도 누릴 수 있도록!",
  ],
  /** 남산탈출기 도입부. 순서대로 보여 준다. */
  /** 다른 지역으로 가려는 순간, 화면이 어두워지며 나오는 첫마디. */
  escapeFirst: "어! 아무것도 보이지 않아.",
  escapeLines: ["누군가에게 남산은", "오르고 싶은 산이지만,", "누군가에게는 남산 밖의", "모든 길이 산입니다."],
  escapeTurn: "우리가 넘어야 할 산은 남산이 아니었습니다.",
  seoulloLines: ["서울을 발견하는 시선.", "서울을 바꾸는 걸음.", "서울을 누리는 초대장."],
  sight: "서울路의 시선",
  walk: "서울路의 걸음",
  invitation: "서울路의 초대장",
  /** 방문 경험과 접근성 메모 */
  footprint: "서울路의 발자취",
  footprintLines: ["서울을 나누는 발자취.", "당신이 누린 서울이, 누군가의 새로운 서울이 됩니다."],
  /** 참여 전 공식 카피 */
  beforeCopy: "새로운 서울을 만나고 싶다면, 서울의 새로운 길을 만들어주세요.",
  /** 참여 완료 및 초대장 발급 카피 */
  afterCopy: "당신이 넓힌 길만큼, 당신의 서울도 넓어집니다.",
  /** 제작팀 */
  team: "선넘어선",
  /** 지역 초대장과 기획전을 다른 사람에게 건네는 공유 기능 */
  share: "서울路 건네기",
  /** 지역 초대장을 건넬 때의 둘째 줄. 첫 줄은 shareRegionTitle() */
  shareRegionLine: "내가 발견한 서울의 한 조각을 너에게.",
  /** 건네받은 사람이 보는 첫 문장 */
  received: "누군가 당신에게 서울을 건넸습니다.",
} as const;

/** 지역 초대장을 건넬 때의 첫 줄. 확정 문구 "우리, 후암동 갈래?"의 지역 이름만 바꿔 쓴다. */
export function shareRegionTitle(regionName: string): string {
  return `우리, ${regionName} 갈래?`;
}

export interface WalkInfo {
  id: WalkType;
  number: string;
  name: string;
  description: string;
  /** 공식 채널에 신고할 만한 상황인지. 함께 걷는 길(잘 조성된 길)은 신고 대상이 아니다. */
  reportable: boolean;
}

/** 서울路의 걸음 네 가지. */
export const WALKS: WalkInfo[] = [
  {
    id: "blocked",
    number: "걸음 01",
    name: "끊어진 길",
    description: "점자블록 위 킥보드, 자전거 등 이동을 방해하는 장애물 발견",
    reportable: true,
  },
  {
    id: "broken",
    number: "걸음 02",
    name: "이어지지 않는 길",
    description: "파손된 보도블록 및 점자블록 발견",
    reportable: true,
  },
  {
    id: "narrow",
    number: "걸음 03",
    name: "좁아진 길",
    description: "보행로 위 적치물 및 통행 방해 요소 발견",
    reportable: true,
  },
  {
    id: "together",
    number: "걸음 04",
    name: "함께 걷는 길",
    description: "잘 조성된 보행환경 및 접근성 시설 발견",
    reportable: false,
  },
];

export function walkInfo(id: WalkType | null | undefined): WalkInfo | undefined {
  return WALKS.find((w) => w.id === id);
}
