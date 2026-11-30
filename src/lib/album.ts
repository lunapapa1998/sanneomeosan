/**
 * 18차 후속(prompts/18h_followup_integration.md PART 7~9): 나의 여행 사진첩과 사진 우체통의 엽서. 화면과 서버가 같은 값을 쓴다.
 *
 * - 순간 담기로 산넘어산 안에서 찍은 사진만 보관한다(휴대전화 갤러리의 사진은 받지 않는다).
 * - 사진첩은 본인만 본다. 서버(Supabase 의 비공개 저장소)에 두고, 한 사람에 10장까지다. 오래된 사진을 저절로 지우지 않는다.
 * - 우체통 앞에서 사진 한 장을 엽서로 넣으면 운영자의 사전 승인 없이 공개된다. 같은 파일을 쓰므로 사진을 지우면 전시에서도 사라진다.
 * - 데이터베이스: supabase/migrations/20261201090000_sanneomeosan_travel_album.sql (운영 실행은 기획자 승인 뒤).
 */

/** 한 사람이 보관할 수 있는 사진 수(우체통에 넣은 엽서도 포함). 데이터베이스의 travel_album_guard 와 같은 값이다. */
export const ALBUM_LIMIT = 10;

/** 엽서 메시지의 길이(글자). 데이터베이스의 검사(40자)와 같다. */
export const POSTCARD_MESSAGE_MAX = 40;

/**
 * 엽서가 공개 전시에 보이는 날 수. 기존 공동 콘텐츠의 7일 규칙을 따른다(서버의 조회 조건으로만 정한다).
 * 7일이 지나도 사진첩의 사진은 지우지 않는다. 우체통에서 다시 넣으면 그때부터 다시 7일 보인다.
 */
export const POSTCARD_SHOW_DAYS = 7;

/** 서버가 받는 크기: 사진은 긴 변 1600px·1MB 이하, 작은 그림은 480px·200KB 이하의 JPEG. */
export const ALBUM_FILES = { photoSide: 1600, photoBytes: 1_000_000, thumbSide: 480, thumbBytes: 200_000 } as const;

export const ALBUM_SPACES = ["dullegil", "library", "cablecar", "summit", "beyond"] as const;
export type AlbumSpace = (typeof ALBUM_SPACES)[number];

export const SEASONS = ["spring", "summer", "autumn", "winter"] as const;
export type Season = (typeof SEASONS)[number];
export const SEASON_NAMES: Record<Season, string> = { spring: "봄", summer: "여름", autumn: "가을", winter: "겨울" };

/** 촬영한 날의 계절(서울 날짜 기준). 계절을 고르는 공간(케이블카)은 그 공간의 계절을 쓴다. */
export function seasonOf(date: Date): Season {
  const month = new Date(date.getTime() + 9 * 3600_000).getUTCMonth() + 1;
  if (month >= 3 && month <= 5) return "spring";
  if (month >= 6 && month <= 8) return "summer";
  if (month >= 9 && month <= 11) return "autumn";
  return "winter";
}

/** 사진첩의 사진 한 장. 주인의 번호와 관리용 값은 빠진다. */
export interface AlbumPhoto {
  id: string;
  space: AlbumSpace;
  /** 찍은 곳(공간 이름). */
  place: string;
  season: Season;
  /** 찍은 날(서울 날짜, YYYY-MM-DD). */
  takenOn: string;
  /** 잠깐만 유효한 주소(약 한 시간). 저장소는 비공개다. */
  photoUrl: string | null;
  thumbUrl: string | null;
  /** 우체통에 넣은 엽서이면 그 내용. */
  postcard: {
    message: string;
    nickname: string;
    /** 넣은 날(서울 날짜). */
    postedOn: string;
    /** 공개 전시에서 내려가는 날(서울 날짜). */
    showUntil: string;
    /** 지금 공개 전시에 보이는지(7일 안, 운영자가 내리지 않음). */
    showing: boolean;
    /** 신고를 보고 운영자가 내렸는지. 내린 엽서는 다시 넣을 수 없다. */
    hidden: boolean;
  } | null;
}

/** 기획자가 정한 안내 문구(지시 21). 문장을 바꾸지 않는다. */
export const ALBUM_FULL = ["사진첩이 가득 찼어요!", "나의 여행 사진은 최대 10장까지 보관할 수 있어요.", "새로운 순간을 담으려면 기존 사진 중 하나를 삭제해 주세요."] as const;

/** 기획자가 든 엽서 메시지의 예(지시 22, 5단계). 눌러서 넣고 고쳐 쓸 수 있다. */
export const POSTCARD_EXAMPLES = ["나 왔다 감!", "오늘 남산 정복 완료!", "케이블카 타고 올라왔어요.", "이 풍경 오래 기억하고 싶다."] as const;

/** 서버가 돌려주는 실패 사유를 방문자의 말로. */
export const ALBUM_ERRORS: Record<string, string> = {
  album_full: ALBUM_FULL.join(" "),
  album_unavailable: "지금은 사진첩을 열 수 없어요. 사진은 공유하기나 사진 저장으로 간직해 주세요.",
  offline: "지금은 서버에 연결하지 못했어요. 인터넷 연결을 확인한 뒤 다시 해 주세요.",
  auth: "여행자 확인에 실패했어요. 화면을 새로 고친 뒤 다시 해 주세요.",
  invalid: "빠진 내용이 있거나 형식이 맞지 않아요. 다시 확인해 주세요.",
  photo: "사진을 읽지 못했어요. 다시 담아 주세요.",
  hidden: "운영자가 공개를 멈춘 엽서라 다시 넣을 수 없어요.",
  not_found: "이미 지워졌거나 찾을 수 없어요.",
  forbidden: "내 사진만 고치거나 지울 수 있어요.",
  too_many: "오늘은 신고를 충분히 하셨어요. 내일 다시 해 주세요.",
  server: "서버에서 처리하지 못했어요. 잠시 뒤에 다시 해 주세요.",
};
