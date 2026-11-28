/**
 * 남산 정상에서 보이는 글과 자물쇠 색.
 * 3D 화면과 글로 둘러보기가 같은 문장을 쓴다.
 * 실제 시설·거리·역사 같은 사실 정보는 출처를 확인하기 전까지 넣지 않는다(분위기를 전하는 문장만 쓴다).
 */

/** 자물쇠 색. 기록에는 색 값(hex)을 그대로 저장해서 다른 화면에서도 같은 색을 쓸 수 있게 한다. */
export const LOCK_COLORS = [
  { id: "coral", name: "다홍", hex: "#E8604F" },
  { id: "pink", name: "분홍", hex: "#F29BB4" },
  { id: "yellow", name: "노랑", hex: "#F2C94C" },
  { id: "green", name: "초록", hex: "#6FBF8B" },
  { id: "blue", name: "파랑", hex: "#5B9BE0" },
  { id: "violet", name: "보라", hex: "#A88BD9" },
] as const;

export const DEFAULT_LOCK_COLOR: string = LOCK_COLORS[0].hex;

/** 하트 틀 안의 자리 수와 같다. 기록 저장소(journal)도 60개까지만 간직한다. */
export const LOCK_MAX = 60;

export function lockColorName(hex: string): string {
  return LOCK_COLORS.find((c) => c.hex.toLowerCase() === hex.toLowerCase())?.name ?? "고른 색";
}

/**
 * 지금, 서울: 가상의 남산에서 현실의 서울을 마주하는 자리.
 * url 은 기획자가 승인한 공식 외부 링크가 확보되면 채운다. 그 전에는 버튼을 열지 않고 준비 중이라고만 알린다.
 * 확인되지 않은 실시간 영상을 끼워 넣거나 다른 영상으로 대신하지 않는다.
 */
export const NOW_SEOUL: { url: string | null; pending: string } = {
  url: null,
  pending: "공식 영상의 연결 허락을 확인하고 있어요. 확인되면 이 자리에서 바로 열립니다.",
};

export const SUMMIT_TEXT = {
  view: {
    label: "야경 바라보기",
    exit: "다시 걷기",
    title: "서울의 밤",
    /** 전망대의 핵심 경험(확정 문구). */
    stay: "서울의 밤에 머물다.",
    line: "난간 너머는 남산에서 담은 실제 서울의 밤이에요. 화면을 밀어 천천히 둘러보세요.",
    /** 사진의 출처. 촬영일은 확인되지 않았으므로 적지 않고, 지금의 모습이라고도 하지 않는다. */
    credit: "사진: 서울路 로컬 에디터. 지금 이 순간의 서울을 비추는 화면은 아니에요.",
    place: "전망 난간",
    text: "광장 남쪽 끝의 난간. 난간 너머로, 서울路 로컬 에디터가 남산에서 직접 담은 실제 서울의 밤이 펼쳐진다. 가까운 도심의 건물마다 불이 켜져 있고, 먼 산자락까지 불빛이 이어진다. 한 장의 사진이라 사방을 다 둘러볼 수는 없고, 지금 이 순간의 모습도 아니다.",
  },

  locks: {
    label: "사랑의 자물쇠 남기러 가기",
    exit: "다시 걷기",
    title: "사랑의 자물쇠",
    place: "사랑의 자물쇠",
    text: "난간 한가운데에 하트 모양 틀이 서 있다. 색을 고르고 이름과 한마디를 적으면, 내 자물쇠가 그 색으로 하트 안에 걸린다.",
    scenery: "하트 안에는 내가 남긴 자물쇠만 걸립니다. 난간의 바랜 자물쇠들은 풍경으로 그려 둔 장식이에요.",
    tabPublic: "함께 남긴 마음",
    publicNote: "하트 옆 난간에는 여행자들이 건넨 자물쇠가 꼬리표를 달고 걸려 있어요. 관리자가 확인해 공개한 것만 걸립니다.",
    publicEmpty: "아직 난간에 걸린 마음이 없어요.",
    publicOffline: "지금은 함께 남긴 마음을 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요.",
    publicPick: "고르면 난간에서 그 자물쇠를 크게 보여 줍니다.",
    publicMore: "마음 건네기, 모두 보기",
    publicTour: "공개된 자물쇠는 하트 옆 난간에 아이보리 꼬리표를 달고 걸립니다.",
    tabWrite: "새로 쓰기",
    tabMine: "내가 남긴 자물쇠",
    colorLegend: "자물쇠 색",
    nameA: "이름이나 별칭",
    nameB: "또 한 사람 (선택)",
    message: "남기고 싶은 말 (선택)",
    messagePlaceholder: "예: 다음에도 같이 오자",
    submit: "자물쇠 남기기",
    needName: "이름이나 별칭을 하나 이상 적어 주세요.",
    full: `자물쇠는 ${LOCK_MAX}개까지 남길 수 있어요. 새로 남기려면 먼저 하나를 지워 주세요.`,
    storage: "이 기기에만 저장돼요.",
    savedToast: "자물쇠를 남겼어요. 하트 안에서 찾아보세요.",
    savedInline: "자물쇠를 남겼어요. 아래 목록에서 다시 볼 수 있습니다.",
    removedToast: "자물쇠를 지웠어요.",
    empty: "아직 남긴 자물쇠가 없어요. 색을 고르고 이름을 적어 첫 자물쇠를 남겨 보세요.",
    writeMore: "하나 더 남기기",
    remove: "지우기",
    removeAsk: "이 자물쇠를 지울까요?",
    removeYes: "네, 지울게요",
    removeNo: "그대로 둘게요",
    justNow: "방금 남김",
  },

  beyond: {
    label: "남산 너머의 서울 바라보기",
    place: "망원경",
    text: "난간 서쪽에 놓인 망원경. 불빛 너머, 남산 밖의 서울이 궁금해질 때 들여다본다.",
  },

  bench: {
    label: "벤치에 앉기",
    exit: "일어나기",
    restingLine: "난간 너머로 서울의 불빛이 반짝여요.",
    place: "광장 벤치",
    text: "광장 가운데, 난간 쪽을 향해 놓인 벤치 두 개. 앉으면 난간 위로 도시의 불빛이 걸린다.",
  },

  tower: {
    place: "타워",
    text: "광장 서쪽 언덕에 선 높은 탑. 콘크리트 기둥이 아래에서 올려 비춘 불빛을 받아 은은하게 빛나고, 전망 데크에는 푸른 빛의 띠가 둘러 있다. 꼭대기에는 붉은색과 흰색이 번갈아 칠해진 안테나가 밤하늘로 솟아 있다.",
  },

  intro: [
    "밤의 남산 정상 광장입니다. 가로등이 따뜻한 빛을 떨어뜨리고, 난간 너머로는 실제 서울의 밤이 펼쳐집니다.",
    "서두를 일은 없습니다. 불빛을 바라보다가, 남기고 싶은 마음이 생기면 자물쇠 하나를 걸어 두세요.",
  ],
} as const;
