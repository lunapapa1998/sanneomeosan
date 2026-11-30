/**
 * 나무 바라보기의 계절 큐레이션(16차). 지금 날짜의 계절에 해당하는 나무 넷만 보여 준다(사계절 탭을 두지 않는다).
 * 계절은 달로 나눈다: 3~5월 봄, 6~8월 여름, 9~10월 가을, 11~2월 겨울(17차: 발표 시점에 맞춰 11월을 겨울로).
 *
 * 가을은 기획자가 승인한 초안의 문구 그대로다. 실제 남산의 수종 자료로 확인한 출처는 docs/DECISIONS.md B184 에 적는다.
 * 나머지 계절은 기획자가 후보 수종만 정해 두었고 문구는 아직 승인받지 않았다. 그래서 sample 로 표시해
 * 화면에 "기획 검토용 샘플"이라고 적는다(승인되면 sample 을 지운다).
 * 사진은 이용 허락을 확인한 것이 없어 넣지 않는다. 3D 숲의 나무 모델은 바꾸지 않는다.
 */
export type Season = "spring" | "summer" | "autumn" | "winter";

export interface TreeNote {
  name: string;
  /** 관찰 추천 시기 */
  when: string;
  note: string;
  /** 17차(지시 4): 남산에서 자생하는지 심은 것인지. 공식 자료로 확인한 만큼만 적는다. */
  origin?: string;
}

export interface SeasonTrees {
  title: string;
  intro: string;
  trees: TreeNote[];
  /** 기획자의 승인을 받지 않은 문구면 true. */
  sample?: boolean;
}

const INTRO = "지금 계절에 만나기 좋은 남산의 나무를 소개합니다.";

export const TREE_SEASONS: Record<Season, SeasonTrees> = {
  autumn: {
    title: "가을, 색으로 물드는 남산.",
    intro: INTRO,
    trees: [
      { name: "단풍나무", when: "10~11월", note: "숲을 붉고 따뜻한 색으로 물들이는 가을의 주인공." },
      { name: "은행나무", when: "10~11월", note: "부채 모양의 황금빛 잎으로 산책길을 물들이는 나무." },
      // 승인 초안은 "9~10월"이었으나, 붉나무의 이름이 온 붉은 단풍은 남산의 단풍 시기(10월 중순~11월 초순 절정)와 함께라 10~11월로 바로잡았다(B184).
      { name: "붉나무", when: "10~11월", note: "이름처럼 유난히 붉게 물드는 잎이 아름다운 나무." },
      { name: "신갈나무", when: "9~11월", note: "도토리와 황갈색 잎으로 깊어가는 가을을 전하는 나무." },
    ],
  },
  // 17차(지시 4): 발표 시점에 맞춰 겨울을 기본으로. 샘플 표시를 지우고, 네 나무 모두 남산에 있다는 공식 자료를 확인했다(B184 보강, B196).
  // - 소나무·노간주나무: 예부터 남산에 살아온 상록수(중부공원녹지사업소 「보물창고」 제30호, 2021.2). 지금의 소나무는 대부분 옮겨 심었다는 내용도 같은 자료에 있다.
  // - 전나무: 같은 자료에서 "식재한 나무".
  // - 팥배나무: 남산공원의 밀원수(서울시 2019), 남산 신갈나무림의 아교목층(한국조경학회지 50(2), 2022). 자생·식재는 자료에 없어 단정하지 않는다.
  // 겨울에 볼 것은 국가생물종지식정보시스템의 형태 설명으로 확인했다(열매가 겨울에 남아 있다는 공식 자료는 없어 쓰지 않았다).
  winter: {
    title: "겨울, 푸른 잎과 빈 가지의 남산.",
    intro: INTRO,
    trees: [
      {
        name: "소나무",
        when: "12~2월",
        origin: "자생 수종 · 지금의 나무는 대부분 옮겨 심음",
        note: "겨울에도 푸른 바늘잎을 지키는 나무. 비늘처럼 갈라진 붉은 갈색 껍질도 찾아보세요.",
      },
      { name: "노간주나무", when: "12~2월", origin: "자생 수종", note: "바늘 같은 잎이 세 개씩 돌려나는 늘푸른나무. 소나무와 함께 오래전부터 남산에 살아왔어요." },
      { name: "전나무", when: "12~2월", origin: "심은 나무", note: "곧게 뻗은 줄기와 짙은 초록 잎. 잎 뒷면의 흰 줄이 겨울 숲에서 돋보여요." },
      { name: "팥배나무", when: "12~2월", origin: "남산 숲에서 자람", note: "잎이 진 가지 끝의 뾰족한 겨울눈과, 어린 줄기의 하얀 점을 찾아보세요." },
    ],
  },
  spring: {
    title: "봄, 꽃이 먼저 오는 남산.",
    intro: INTRO,
    sample: true,
    trees: [
      { name: "산수유", when: "3~4월", note: "잎보다 먼저 노란 꽃을 피워 봄을 알리는 나무." },
      { name: "목련", when: "3~4월", note: "크고 흰 꽃잎이 가지 끝마다 피어나는 나무." },
      { name: "왕벚나무", when: "4월", note: "남산의 봄길을 연분홍 꽃으로 덮는 나무." },
      // 후보였던 이팝나무는 남산 자료를 찾지 못해, 남산공원에서 확인되는 산벚나무로 바꿔 두었다(기획자 확인 필요).
      { name: "산벚나무", when: "4월", note: "왕벚나무보다 조금 늦게, 잎과 함께 꽃을 피우는 산의 벚나무." },
    ],
  },
  summer: {
    title: "여름, 그늘이 깊어지는 남산.",
    intro: INTRO,
    sample: true,
    trees: [
      { name: "신갈나무", when: "6~8월", note: "넓은 잎으로 숲의 그늘을 만드는 남산의 참나무." },
      { name: "때죽나무", when: "5~6월", note: "작은 흰 종 모양의 꽃이 아래를 향해 줄지어 피는 나무." },
      { name: "쉬나무", when: "7~8월", note: "한여름에 흰 꽃을 피워 벌을 부르는 나무." },
      // 후보였던 서어나무는 남산 자료를 찾지 못해, 남산 숲의 아래층에서 확인되는 팥배나무로 바꿔 두었다(기획자 확인 필요).
      { name: "팥배나무", when: "6~8월", note: "신갈나무 그늘 아래에서 자라며 초록 열매를 키우는 나무." },
    ],
  },
};

/** 이 기기의 날짜로 정한 지금 계절. 점검용으로 주소의 ?season= 을 따른다(케이블카와 같은 이름). */
export function seasonNow(now: Date): Season {
  if (typeof window !== "undefined") {
    const forced = new URLSearchParams(window.location.search).get("season");
    if (forced === "spring" || forced === "summer" || forced === "autumn" || forced === "winter") return forced;
  }
  // 17차(지시 4): 발표 시점(11월 말~12월)에 겨울이 나오도록 11월부터 2월까지를 겨울로 본다.
  const m = now.getMonth() + 1;
  if (m >= 3 && m <= 5) return "spring";
  if (m >= 6 && m <= 8) return "summer";
  if (m >= 9 && m <= 10) return "autumn";
  return "winter";
}
