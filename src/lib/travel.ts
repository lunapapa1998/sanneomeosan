import { BRAND } from "./brand";

/**
 * 여행자들이 함께 남기는 공동 콘텐츠의 공통 규칙. 화면과 서버가 같은 값을 쓴다.
 *
 * 네 가지: 숲의 발견(둘레길), 여행자의 책갈피(도서관), 우리가 남긴 마음(전망대의 자물쇠), 사진 우체통(케이블카).
 * 서울로의 시민 참여 기록(사진·위치)은 여기에 들어오지 않는다. 그것은 기기 안에만 있다.
 */

/**
 * 공동 콘텐츠를 여는 스위치. 서버 검증과 관리자 준비가 끝난 환경에서만 "on" 으로 둔다.
 * 꺼져 있으면 관찰소·우체통·액자와 들어가는 문이 모두 보이지 않고, 나머지는 그대로 쓴다(운영 중에 급히 닫을 때도 쓴다).
 */
export function sharedContentOn(): boolean {
  return process.env.NEXT_PUBLIC_SHARED_CONTENT === "on";
}

/**
 * 17차: "feedback"(날다람쥐에게 건네는 의견, 18차부터 이름은 남산골 밤주먹)을 더했다. 의견은 공개되지 않고 관리자만 읽는다.
 * 데이터베이스의 종류 검사도 함께 넓혔다(supabase/migrations/20261130120000_…).
 */
export const TRAVEL_KINDS = ["forest", "bookmark", "lock", "postcard", "feedback"] as const;
export type TravelKind = (typeof TRAVEL_KINDS)[number];
/** 둘러보는 화면이 있는(공개되는) 종류. 의견은 들어가지 않는다. */
export type SharedKind = Exclude<TravelKind, "feedback">;
/** 공개 조회(GET /api/travel/posts)가 받는 종류. 의견(feedback)은 어떤 경로로도 공개 목록에 나오지 않는다(17차 검토). */
export const SHARED_KINDS: readonly SharedKind[] = ["forest", "bookmark", "lock", "postcard"];

/**
 * 17차 검토: 의견의 보관. 관리자가 "확인 완료"하면 확인한 때부터 7일 뒤, 확인하지 않으면 보낸 때부터 90일 뒤 지운다.
 * 실제 만료 시각은 데이터베이스가 매긴다(supabase/migrations/20261130120000_… 의 travel_posts_set_expiry: 168시간, 2160시간).
 * 이 두 값은 화면의 안내에만 쓴다. 바꾸려면 SQL 의 interval 과 src/server/retention.ts 를 함께 바꾼다(점검이 셋을 대조한다).
 */
export const FEEDBACK_KEEP_AFTER_CONFIRM_DAYS = 7;
export const FEEDBACK_KEEP_UNCONFIRMED_DAYS = 90;
/** 한 여행자가 확인을 기다리는 의견을 이만큼 넘게 쌓을 수 없다(확인 전에는 지워지지 않으므로 지나친 쌓임을 막는다). */
export const FEEDBACK_UNREAD_MAX = 5;

/** 17차: 의견의 갈래(지시 8-4). 데이터베이스에 칸을 더하지 않고, 본문 앞에 [갈래] 로 붙여 담는다. */
export const FEEDBACK_TOPICS = ["서비스 의견", "불편사항·오류 제보", "새로운 콘텐츠 아이디어", "기존 기능 개선 제안"] as const;
export type FeedbackTopic = (typeof FEEDBACK_TOPICS)[number];
/** 의견을 건넨 곳(지금 있는 장소). 고르는 값이 아니라 화면이 지금 공간의 이름을 붙인다. */
export const FEEDBACK_PLACES = ["남산둘레길", "남산도서관", "남산 전망대", "남산케이블카", "남산 너머의 서울로"] as const;

/**
 * 숲의 발견의 종류. 데이터베이스가 받는 값은 이 일곱 가지로 정해져 있다(서버 이력의 검사 조건. 바꾸지 않는다).
 * 16차에 고르는 분류가 일곱 개(새·곤충·나무·꽃·하늘·숲길·그 밖의 발견)로 늘었다. 데이터베이스에 "하늘"과 "그 밖의 발견"의
 * 값이 따로 없어, 서버와 데이터베이스를 바꾸지 않고 남아 있던 두 값에 짝지어 담는다(docs/DECISIONS.md B175).
 * - other: 13차부터 "숲길"을 담아 온 값. 그대로 숲길이다.
 * - nature_sound: 예전의 "바람·빗소리". 이제 "하늘"을 담는다(사진 없이 소리만 건넨 예전 것은 그대로 "바람·빗소리"라고 보여 준다).
 * - animal: 예전의 "동물". 이제 "그 밖의 발견"을 담는다(다람쥐·거미 같은 동물도 여기에 든다).
 */
export const FOREST_CATEGORIES = [
  { id: "bird", name: "새" },
  { id: "animal", name: "그 밖의 발견" },
  { id: "flower", name: "꽃" },
  { id: "tree", name: "나무" },
  { id: "insect", name: "곤충" },
  { id: "nature_sound", name: "하늘" },
  { id: "other", name: "숲길" },
] as const;
export type ForestCategory = (typeof FOREST_CATEGORIES)[number]["id"];

/** 숲의 발견에서 고르는 분류(16차, 기획자 확정). 건네는 화면과 둘러보는 화면이 같은 순서를 쓴다. */
export const FOREST_PHOTO_KINDS: readonly { id: ForestCategory; name: string }[] = [
  { id: "bird", name: "새" },
  { id: "insect", name: "곤충" },
  { id: "tree", name: "나무" },
  { id: "flower", name: "꽃" },
  { id: "nature_sound", name: "하늘" },
  { id: "other", name: "숲길" },
  { id: "animal", name: "그 밖의 발견" },
];

/**
 * 남산 안의 대략적인 장소. 직접 적지 않고 고르게 해서, 야생동물이 사는 정확한 자리가 공개되지 않게 한다.
 */
export const FOREST_AREAS = ["북측순환로", "남측순환로", "야외식물원 근처", "팔각정 근처", "백범광장 근처", "남산도서관 근처", "그 밖의 남산"] as const;
/**
 * 13차부터 숲의 발견은 장소를 묻지 않는다. 서버와 데이터베이스는 예전 그대로 장소를 꼭 받으므로(바꾸지 않는다)
 * 건네는 화면이 이 값을 대신 채워 보내고, 화면에는 보여 주지 않는다.
 */
export const FOREST_NO_AREA: (typeof FOREST_AREAS)[number] = "그 밖의 남산";

/** 공개 자물쇠의 색. 전망대에서 개인 자물쇠에 쓰던 여섯 색과 같다(spaces/summit/content.ts). */
export const LOCK_COLORS = ["#E8604F", "#F29BB4", "#F2C94C", "#6FBF8B", "#5B9BE0", "#A88BD9"] as const;

export const TRAVEL_LIMITS = {
  nickname: 10,
  /** 17차: 날다람쥐(남산골 밤주먹)에게 건네는 의견(갈래 머리말을 뺀 본문). */
  feedback: 400,
  /** 숲의 발견과 사진 우체통의 짧은 이야기. */
  story: 200,
  /** 자물쇠에 적는 마음. */
  lock: 80,
  /** 책갈피의 감상(선택). */
  thought: 200,
  bookTitle: 60,
  bookAuthor: 40,
  /** 인용은 짧게: 저작권을 생각해 한두 문장만 받는다. */
  quote: 120,
  /** 녹음 길이(초). */
  audioSeconds: 30,
  /** 서버가 받는 파일 크기(바이트). */
  photoBytes: 1_500_000,
  thumbBytes: 200_000,
  audioBytes: 1_500_000,
  /** 사진의 긴 변(픽셀). */
  photoSide: 1600,
  thumbSide: 480,
  /**
   * 여행자가 건넨 것을 서버에 공개해 두는 날 수(168시간). 기획자가 확정한 값이다.
   * 숲의 발견과 사진 우체통은 데이터베이스의 만료 함수가 만료 시각을 매긴다
   * (서버 이력: 20261128031458_sanneomeosan_seven_day_media_retention).
   * 책갈피와 자물쇠는 10차부터 같은 7일을 적용한다. 데이터베이스는 이 둘의 만료 시각을 비워 두므로,
   * 서버 코드(src/server/travel.ts)가 "건넨 때부터 7일"을 세어 목록에서 빼고 정리 작업이 지운다.
   * 서버에서 지워져도 내 기기에 간직한 기록(내 자물쇠, 내 책갈피)은 그대로 남는다.
   */
  keepDays: 7,
  /** 한 여행자가 하루에 건넬 수 있는 수, 검수를 기다릴 수 있는 수. */
  perDay: 6,
  pending: 10,
} as const;

/** 사진이나 소리가 딸린 것(숲의 발견, 사진 우체통). */
export function hasMedia(kind: TravelKind): boolean {
  return kind === "forest" || kind === "postcard";
}

export type TravelStatus = "pending" | "approved" | "hidden";

/** 화면에 내어 주는 게시물. 글쓴이의 번호나 관리용 값은 넣지 않는다. */
export interface TravelPost {
  id: string;
  kind: TravelKind;
  nickname: string;
  body: string;
  category: ForestCategory | null;
  /** YYYY-MM-DD */
  visitedOn: string | null;
  area: string | null;
  bookTitle: string | null;
  bookAuthor: string | null;
  quote: string | null;
  lockColor: string | null;
  /** YYYY-MM-DD (등록한 날, 서울 날짜) */
  createdOn: string;
  /** 17차: 건넨 시각(ISO). 의견의 작성 시각을 관리자에게 보여 줄 때 쓴다. */
  createdAt?: string;
  /**
   * 서버에서 사라지는 날(YYYY-MM-DD). 공동 콘텐츠는 건넨 때부터 7일 뒤다.
   * 의견은 확인 전에는 보낸 때부터 90일 뒤, 확인하면 확인한 때부터 7일 뒤다(데이터베이스가 매긴 값). 서울 날짜.
   */
  expiresOn: string | null;
  /** 서버에서 사라지는 시각 전체(ISO). 남은 시간을 셀 때는 날짜가 아니라 이 값을 쓴다(17차 검토). */
  expiresAt?: string | null;
  /** 17차 검토: 의견을 관리자가 확인한 시각(ISO). 관리자 화면에만 쓴다. 확인 전이면 null. */
  reviewedAt?: string | null;
  /** 잠깐만 유효한 주소(약 한 시간). 저장소는 비공개다. */
  photoUrl: string | null;
  thumbUrl: string | null;
  audioUrl: string | null;
  audioSeconds: number | null;
  /** 내가 남긴 것인지. */
  mine: boolean;
  /** 내가 남긴 것에만 붙는다: 검수 대기, 공개 중, 공개 중단. */
  status?: TravelStatus;
  /**
   * 18차 후속: 사진 우체통의 새 엽서(나의 여행 사진첩의 사진을 우체통에 넣은 것)이면 "album".
   * 예전 사진 우체통(실물 사진, 관리자 승인)과 같은 목록에 섞여 보이지만, 신고·공개 취소는 사진첩의 경로로 간다.
   */
  source?: "album";
  /** 새 엽서의 찍은 곳과 계절(source 가 album 일 때). */
  place?: string;
  season?: "spring" | "summer" | "autumn" | "winter";
}

export const KIND_NAMES: Record<TravelKind, string> = {
  forest: "숲의 발견",
  bookmark: "여행자의 책갈피",
  lock: "우리가 남긴 마음",
  postcard: "사진 우체통",
  feedback: `${BRAND.squirrel}에게 건넨 의견`,
};

export function categoryName(id: string | null): string {
  return FOREST_CATEGORIES.find((c) => c.id === id)?.name ?? "";
}

/** 숲의 발견 한 건에 붙이는 이름표: 종류, 그리고 예전에 장소를 골라 건넨 것이면 그 장소. */
export function forestLabel(post: { category: string | null; area: string | null; thumbUrl?: string | null; photoUrl?: string | null }): string {
  // 사진 없이 소리만 건넨 예전 발견(15차 이전)은 그때의 이름 그대로 보여 준다.
  const soundOnly = post.category === "nature_sound" && !post.thumbUrl && !post.photoUrl;
  const name = soundOnly ? "바람·빗소리" : categoryName(post.category);
  return [name, post.area === FOREST_NO_AREA ? null : post.area].filter(Boolean).join(", ");
}

/** 서버가 돌려주는 실패 사유를 방문자의 말로 바꾼다. */
export const TRAVEL_ERRORS: Record<string, string> = {
  offline: "지금은 서버에 연결하지 못했어요. 잠시 뒤에 다시 해 주세요. 적은 내용은 그대로 있습니다.",
  auth: "여행자 확인에 실패했어요. 화면을 새로 고친 뒤 다시 해 주세요.",
  invalid: "빠진 내용이 있거나 형식이 맞지 않아요. 적은 내용을 다시 확인해 주세요.",
  consent: "건네기 전에 아래 확인 사항에 표시해 주세요.",
  photo: "사진을 읽지 못했어요. 다른 사진으로 다시 해 주세요.",
  audio: "소리를 읽지 못했어요. 30초 이내의 소리로 다시 해 주세요.",
  too_many: "오늘은 충분히 건네셨어요. 내일 다시 건네주세요.",
  too_many_pending: "검수를 기다리는 것이 많아요. 공개된 뒤에 다시 건네주세요.",
  too_many_feedback: "아직 확인하지 않은 의견이 많아요. 운영자가 확인한 뒤에 다시 보내 주세요.",
  expired: "보관 기간(보낸 날부터 90일)이 지나 확인할 수 없어요. 다음 정리 때 지워집니다.",
  duplicate: "같은 내용을 이미 건네셨어요.",
  closed: "사진 우체통은 이제 나의 여행 사진첩의 사진으로, 우체통 앞에서 엽서로 넣어요.",
  not_found: "이미 지워졌거나 찾을 수 없어요.",
  forbidden: "내가 남긴 것만 지울 수 있어요.",
  server: "서버에서 처리하지 못했어요. 잠시 뒤에 다시 해 주세요.",
};
