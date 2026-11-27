import { PUBLISHED_REGIONS } from "@/features/regions/content";
import type { Invitation, SeoulloRecord } from "@/lib/journal";

/**
 * 서울路의 초대장 발급 기준. 정책이 바뀌어도 이 파일만 고치면 되도록 화면 코드와 분리했다.
 *
 * 이 기준은 프로토타입의 "참여 확인 기준"이다. 행정기관이 독립적으로 검증한 참여 인증이 아니며,
 * 신고 여부는 방문자가 스스로 확인한 값이다(공식 채널에는 접수 여부를 확인할 수 있는 API가 없다).
 */

/** 현실 참여 기록 1건으로 받을 수 있는 초대장 수. */
export const INVITATIONS_PER_RECORD = 1;
const MIN_NOTE = 5;
const MIN_ALT = 10;

export interface Eligibility {
  ok: boolean;
  /** 채워지지 않은 조건을 방문자의 말로. */
  missing: string[];
}

export function checkEligibility(record: SeoulloRecord): Eligibility {
  const missing: string[] = [];
  if (!record.walk) missing.push("발견한 길의 종류를 골라 주세요.");
  if (record.note.trim().length < MIN_NOTE) missing.push("발견한 내용을 조금 더 적어 주세요.");
  if (!record.hasPhoto && record.altText.trim().length < MIN_ALT) {
    missing.push("현장 사진을 남기거나, 사진 대신 현장의 모습을 글로 적어 주세요.");
  }
  if (record.location.status !== "inside") missing.push("서울 안에서 위치를 확인해 주세요.");
  if (record.report === "pending") missing.push("신고 여부를 골라 주세요.");
  if (!record.confirmed) missing.push("직접 확인한 내용인지 표시해 주세요.");
  return { ok: missing.length === 0, missing };
}

/** 작성을 마쳤고 아직 초대장으로 바꾸지 않은 기록. */
export function redeemable(records: SeoulloRecord[]): SeoulloRecord[] {
  return records.filter((r) => r.done && !r.invitationId && checkEligibility(r).ok);
}

export function unlockedRegionIds(invitations: Invitation[]): string[] {
  return [...new Set(invitations.map((i) => i.regionId))];
}

/** 지금 초대장을 받을 수 있는 지역: 발행되었고 아직 열지 않은 곳. 미발행 지역은 참여로 열 수 없다. */
export function regionsToUnlock(invitations: Invitation[]) {
  const unlocked = unlockedRegionIds(invitations);
  return PUBLISHED_REGIONS.filter((r) => !unlocked.includes(r.id));
}
