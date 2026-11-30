import raw from "@/content/seoullo.json";

/**
 * 서울로 매거진의 콘텐츠를 읽는 곳.
 * 실제 내용은 src/content/seoullo.json 에 있고, 기획자가 그 파일만 고쳐 지역과 장소를 추가한다.
 *
 * 구분해 둔 두 가지 상태:
 * - 발행 상태(status): 콘텐츠 데이터에 적는다. published 이거나 coming-soon.
 * - 열림 상태: 방문자가 받은 지역 스탬프로 정해진다(journal.stamps). 콘텐츠 데이터에는 적지 않는다.
 *
 * 누구에게나 보이는 것(미리보기): 지역 이름과 소개, 장소 이름과 한 줄 소개, 주소·운영 시간·공식 링크, 접근성 정보.
 * 스탬프를 받으면 열리는 것: 장소별 에디터의 이야기, EDITOR'S PICK, LOCAL EDITOR'S NOTE, 특별 기획전.
 */

export type PublishStatus = "published" | "coming-soon";

export interface Region {
  id: string;
  volume: string;
  name: string;
  title: string;
  status: PublishStatus;
  placeIds: string[];
  /** 지역의 티켓과 표지에 쓰는 확정 브랜드 색. 발행 전 지역은 없다. */
  color: string | null;
  /** 지역 소개 글(에디터의 시선). */
  intro?: string;
  /** 장소 고르기에서 보이는 이름. 없으면 name. */
  pickerName?: string;
  /**
   * 18차(지시 2-2): 서울로의 지역 고르기에 "준비 중"으로만 보여 줄 확장 예정 지역. 발행 전이라 열거나 스탬프를 받을 수 없다.
   * 실제 콘텐츠가 있는 것처럼 보이지 않게, 이름과 한 줄 소개만 보인다.
   */
  teaser?: boolean;
  /** 지역 이름 곁에 작게 적는 위치(예: 안국역 인근). */
  near?: string;
}

export interface Place {
  id: string;
  name: string;
  /** 한 줄 소개. */
  summary: string | null;
  /** 콘텐츠 유형(미식, 전시 등). */
  type: string | null;
  /** 에디터 스토리. 지역 스탬프로 열리는 큐레이션. */
  story: string | null;
  image: string | null;
  imageAlt: string | null;
  address: string | null;
  hours: string | null;
  link: string | null;
  /** 추천 경험. 지역 스탬프로 열리는 큐레이션. */
  experience: string | null;
  accessibility: string | null;
  /** 정보 출처. */
  source: string | null;
  /** 정보 확인 날짜. */
  checkedAt: string | null;
  /** 본문 끝의 LOCAL EDITOR'S NOTE. 따로 떼어 보여 준다. */
  editorNote?: string | null;
  hoursNote?: string | null;
  phone?: string | null;
  /** unverified 이면 직접 확인하지 않은 정보다. "이용 불가"라는 뜻이 아니다. */
  accessibilityStatus?: string | null;
  sources?: { label: string; url: string }[];
  /** approved 가 아니면 공개 화면에 사진을 싣지 않는다. */
  imageStatus?: string | null;
  /** 이번 편집 테마에서 이 장소가 맡은 주제. 예: 단순함의 예술 */
  theme?: string | null;
  /** 주제를 푸는 에디터의 한두 문장. 지역 스탬프로 열리는 큐레이션. */
  themeText?: string | null;
}

export interface ExhibitionStop {
  time: string;
  theme: string;
  placeId: string;
  /** 여정에서 이 장소를 소개하는 한 줄(원문). */
  line?: string;
  image: string | null;
}

export interface Exhibition {
  id: string;
  /** 기획전의 이름표. 예: EDITOR'S JOURNEY 001 */
  label: string;
  title: string;
  /** 제목 아래의 한 줄. */
  lead: string;
  /** 여정의 마지막 문구. */
  closing: string;
  /** 여정을 여는 글. */
  intro?: string;
  /** 추천 시간에 대한 안내(원문). */
  scheduleNote?: string;
  credit: string;
  requiresRegionIds: string[];
  status: PublishStatus;
  stops: ExhibitionStop[];
}

/** 매거진 전체의 편집 테마. */
export interface MagazineTheme {
  title: string;
  lines: string[];
  curationLabel: string;
  curationLine: string;
}

export interface EssayPhoto {
  id: string;
  src: string;
  width: number;
  height: number;
  /** 사진 묶음에 적힌 설명 그대로. */
  caption: string;
  alt: string;
}

/** 화보의 한 단: 사진 한두 장이거나 글 한 토막. */
export interface EssaySpread {
  layout?: "cover" | "pair" | "tall" | "wide";
  photos?: string[];
  text?: string;
  closing?: boolean;
}

/**
 * 서울로 오리지널 화보. 에디터가 직접 찍은 사진으로 엮은 정적 콘텐츠다.
 * 여행자가 건넨 공동 콘텐츠가 아니므로 서버를 거치지 않고, 7일 뒤에 지워지지도 않는다.
 */
export interface PhotoEssay {
  id: string;
  label: string;
  number: string;
  title: string;
  kicker: string;
  credit: string;
  status: PublishStatus;
  photos: EssayPhoto[];
  spreads: EssaySpread[];
}

export interface FootprintCopy {
  heading: string;
  prompt: string;
  placeholder: string;
  storageNote: string;
  accessibilityNote: string;
}

const data = raw as unknown as {
  updatedAt: string;
  theme?: MagazineTheme;
  editorialNote?: string;
  footprints?: FootprintCopy;
  regions: Region[];
  places: Place[];
  exhibitions: Exhibition[];
  originals?: PhotoEssay[];
};

export const REGIONS: Region[] = data.regions;
export const PLACES: Place[] = data.places;
export const EXHIBITIONS: Exhibition[] = data.exhibitions;
export const CONTENT_UPDATED_AT = data.updatedAt;
export const MAGAZINE_THEME = data.theme ?? null;
export const ORIGINALS: PhotoEssay[] = (data.originals ?? []).filter((e) => e.status === "published");

export function getEssay(id: string | null | undefined): PhotoEssay | undefined {
  return ORIGINALS.find((e) => e.id === id);
}
/** 매거진 전체에 붙는 편집 안내(원문). */
export const EDITORIAL_NOTE = data.editorialNote ?? "";
export const FOOTPRINT_COPY = data.footprints ?? null;

/**
 * 사진을 보여도 되는지. 이용 허락이 확인된 사진만 공개한다.
 * 내부 디자인 검토를 할 때만 로컬 환경 변수(NEXT_PUBLIC_REVIEW_PHOTOS=1)로 허락 전 사진을 띄워 본다.
 */
export const REVIEW_PHOTOS = process.env.NEXT_PUBLIC_REVIEW_PHOTOS === "1";
export function photoOf(place: Place): { src: string; review: boolean } | null {
  if (!place.image) return null;
  if (place.imageStatus === "approved" || !place.imageStatus) return { src: place.image, review: false };
  return REVIEW_PHOTOS ? { src: place.image, review: true } : null;
}

export const PUBLISHED_REGIONS = REGIONS.filter((r) => r.status === "published");
/** 18차: 지역 고르기에 "준비 중"으로 보여 줄 확장 예정 지역(을지로, 북촌). 서울역처럼 teaser 가 없는 준비 중 지역은 보이지 않는다. */
export const TEASER_REGIONS = REGIONS.filter((r) => r.status === "coming-soon" && r.teaser);

export function getRegion(id: string | null | undefined): Region | undefined {
  return REGIONS.find((r) => r.id === id);
}

export function getPlace(id: string | null | undefined): Place | undefined {
  return PLACES.find((p) => p.id === id);
}

export function placesOf(region: Region): Place[] {
  return region.placeIds.map((id) => getPlace(id)).filter((p): p is Place => !!p);
}

export function regionOfPlace(placeId: string): Region | undefined {
  return REGIONS.find((r) => r.placeIds.includes(placeId));
}

export function getExhibition(id: string | null | undefined): Exhibition | undefined {
  return EXHIBITIONS.find((e) => e.id === id);
}

/** 기획전은 필요한 지역의 스탬프를 모두 가졌을 때 자동으로 열린다. 별도의 미션은 없다. */
export function isExhibitionOpen(exhibition: Exhibition, unlockedRegionIds: string[]): boolean {
  return exhibition.status === "published" && exhibition.requiresRegionIds.every((id) => unlockedRegionIds.includes(id));
}

/** 확정 브랜드 색(산넘어산 진녹색). 지역 색이 없을 때의 기본값이다. */
export const BRAND_GREEN = "#345443";

/** 지역의 색과, 그 색 위에 올릴 작은 글씨의 색. 하늘색 위에는 진녹색, 진녹색 위에는 아이보리. */
export function toneOf(region: Region | undefined): { tone: string; ink: string; mix: string } {
  const tone = region?.color ?? BRAND_GREEN;
  const green = tone.toUpperCase() === BRAND_GREEN;
  // mix: 사진이 오기 전의 색 면에 지역 색을 섞는 정도. 진녹색은 조금만 섞어야 탁해지지 않는다.
  return { tone, ink: green ? "#F4F0E7" : BRAND_GREEN, mix: green ? "20%" : "40%" };
}
