import { getRegion } from "@/features/regions/content";
import { newId, useJournal, type SeoulloRecord, type Stamp } from "@/lib/journal";

/**
 * 서울로 스탬프의 발급 기준. 정책이 바뀌어도 이 파일만 고치면 되도록 화면 코드와 분리했다.
 *
 * 스탬프는 "그 지역의 이야기를 만나기 위해 나의 일상에서 발견하고 실천했다는 기록"이다.
 * 그 지역에 다녀왔다는 인증이 아니고, 행정기관이 확인한 참여 인증도 아니다.
 * - 어디에서 발견했는지는 조건이 아니다. 서울 밖에서도, 위치를 남기지 않아도 받는다.
 * - 신고는 조건이 아니다. 신고 여부는 방문자가 스스로 표시한 값이다(공식 채널에는 접수 여부를 확인할 길이 없다).
 * - 지역마다 한 번만 받는다. 이미 받은 지역으로 다시 참여하면 기록만 남는다.
 */

const MIN_NOTE = 5;
const MIN_ALT = 10;

export interface Completion {
  ok: boolean;
  /** 채워지지 않은 것을 방문자의 말로. */
  missing: string[];
}

/** 사진이 있거나, 사진 대신 현장의 모습을 글로 적었는지. */
export function hasEvidence(record: SeoulloRecord): boolean {
  return record.hasPhoto || record.altText.trim().length >= MIN_ALT;
}

export function hasNote(record: SeoulloRecord): boolean {
  return record.note.trim().length >= MIN_NOTE;
}

/** 미션을 마쳤다고 볼 수 있는지. 위치와 신고는 묻지 않는다. */
export function checkCompletion(record: SeoulloRecord): Completion {
  const missing: string[] = [];
  if (!record.walk) missing.push("발견한 길의 유형을 골라 주세요.");
  if (!hasNote(record)) missing.push("발견한 내용을 조금 더 적어 주세요.");
  if (!hasEvidence(record)) missing.push("현장 사진을 남기거나, 사진 대신 현장의 모습을 글로 적어 주세요.");
  if (!record.confirmed) missing.push("직접 본 내용인지 표시해 주세요.");
  return { ok: missing.length === 0, missing };
}

export function stampedRegionIds(stamps: { regionId: string }[]): string[] {
  return [...new Set(stamps.map((s) => s.regionId))];
}

export type FinishResult =
  /** 새 스탬프를 받았다. */
  | { kind: "stamped"; stamp: Stamp }
  /** 이미 그 지역의 스탬프가 있다. 기록만 남는다. */
  | { kind: "already"; stamp: Stamp }
  /** 향하는 지역이 없거나 아직 발행되지 않은 지역이다. 기록만 남는다. */
  | { kind: "kept" }
  | { kind: "incomplete"; missing: string[] };

/**
 * 기록을 마친다. 조건을 채웠고 고른 지역의 스탬프가 아직 없으면, 그 자리에서 스탬프를 받는다.
 * 지역을 다시 고르게 하지 않는다. 미션을 시작할 때 고른 지역이 그대로 스탬프의 지역이다.
 */
export function finishRecord(recordId: string): FinishResult {
  const journal = useJournal.getState();
  const record = journal.records.find((r) => r.id === recordId);
  if (!record) return { kind: "incomplete", missing: ["기록을 찾을 수 없습니다."] };
  const completion = checkCompletion(record);
  if (!completion.ok) return { kind: "incomplete", missing: completion.missing };

  // 신고를 고르지 않고 지나왔다면 "진행하지 않음"으로 적는다. 신고는 조건이 아니다.
  journal.updateRecord(record.id, { done: true, report: record.report === "pending" ? "skipped" : record.report });

  const region = getRegion(record.regionId);
  if (!region || region.status !== "published" || !record.walk) return { kind: "kept" };
  const had = journal.stamps.find((s) => s.regionId === region.id);
  if (had) return { kind: "already", stamp: had };

  const stamp: Stamp = {
    id: newId("stamp"),
    regionId: region.id,
    acquiredAt: new Date().toISOString(),
    recordId: record.id,
    walk: record.walk,
    district: record.location.label?.trim() || (record.location.district ? `서울 ${record.location.district}` : ""),
  };
  journal.addStamp(stamp);
  if (journal.destination === region.id) journal.setDestination(null);
  return { kind: "stamped", stamp };
}
