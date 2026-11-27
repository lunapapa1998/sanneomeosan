import raw from "@/content/seoullo.json";

/**
 * 서울路 매거진의 콘텐츠를 읽는 곳.
 * 실제 내용은 src/content/seoullo.json 에 있고, 기획자가 그 파일만 고쳐 지역과 장소를 추가한다.
 *
 * 구분해 둔 두 가지 상태:
 * - 발행 상태(status): 콘텐츠 데이터에 적는다. published 이거나 coming-soon.
 * - 해금 상태: 방문자가 받은 초대장으로 정해진다(journal.invitations). 콘텐츠 데이터에는 적지 않는다.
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
}

export interface Place {
  id: string;
  name: string;
  /** 한 줄 소개. */
  summary: string | null;
  /** 콘텐츠 유형(미식, 전시 등). */
  type: string | null;
  /** 에디터 스토리. 초대장으로 열리는 큐레이션. */
  story: string | null;
  image: string | null;
  imageAlt: string | null;
  address: string | null;
  hours: string | null;
  link: string | null;
  /** 추천 경험. 초대장으로 열리는 큐레이션. */
  experience: string | null;
  accessibility: string | null;
  /** 정보 출처. */
  source: string | null;
  /** 정보 확인 날짜. */
  checkedAt: string | null;
}

export interface ExhibitionStop {
  time: string;
  theme: string;
  placeId: string;
  image: string | null;
}

export interface Exhibition {
  id: string;
  /** 기획전의 이름표. 예: EDITOR'S JOURNEY 001 */
  label: string;
  title: string;
  /** 제목 아래의 한 줄. */
  lead: string;
  /** 여정의 마지막 문구. 공유할 때의 제목으로도 쓴다. */
  closing: string;
  credit: string;
  requiresRegionIds: string[];
  status: PublishStatus;
  stops: ExhibitionStop[];
}

const data = raw as unknown as { updatedAt: string; regions: Region[]; places: Place[]; exhibitions: Exhibition[] };

export const REGIONS: Region[] = data.regions;
export const PLACES: Place[] = data.places;
export const EXHIBITIONS: Exhibition[] = data.exhibitions;
export const CONTENT_UPDATED_AT = data.updatedAt;

export const PUBLISHED_REGIONS = REGIONS.filter((r) => r.status === "published");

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

/** 기획전은 필요한 지역의 초대장을 모두 가졌을 때 자동으로 열린다. 별도의 참여 미션은 없다. */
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
