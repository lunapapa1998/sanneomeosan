/**
 * 공동 콘텐츠의 보관 규칙(만료 정리가 무엇을 지우는지). 서버의 cleanup 과 점검이 함께 쓴다.
 * 데이터베이스 쪽 규칙은 supabase/migrations/20261130120000_… 의 설명 (라)와 같다(17차 검토 반영).
 *
 *   ① 만료 시각이 지난 줄 — 숲의 발견·사진 우체통(건넨 지 7일), 확인 전 의견(보낸 지 90일), 확인한 의견(확인한 지 7일).
 *      만료 시각은 데이터베이스(travel_posts_set_expiry)가 매긴다.
 *   ② 만료 시각이 빈 줄(책갈피·자물쇠)은 건넨 지 7일이 지나면. 의견은 만료 시각이 늘 있지만, 혹시 비어도 여기서 지우지 않게 뺀다.
 *   ③ 지우다 멈춘 줄, 한 시간 넘게 남은 올리다 만 줄.
 *
 * 이 파일은 서버 전용 모듈을 불러오지 않는다(점검에서 그대로 읽을 수 있게).
 */

/** 책갈피·자물쇠의 보관 기간(일). 건넨 때부터 센다. */
export const KEEP_DAYS = 7;
/** 숲의 발견·사진 우체통의 보관 시간(데이터베이스가 매긴다). */
export const MEDIA_KEEP_HOURS = 168;
/** 의견: 확인한 때부터 지울 때까지(데이터베이스가 매긴다). */
export const FEEDBACK_CONFIRMED_KEEP_HOURS = 168;
/** 의견: 확인하지 않았을 때 보낸 때부터 지울 때까지(데이터베이스가 매긴다, 90일). */
export const FEEDBACK_UNCONFIRMED_KEEP_HOURS = 2160;
/** 올리다 만 줄을 지우기까지의 시간(밀리초). */
export const STALE_DRAFT_MS = 3600_000;

/**
 * 만료 정리 대상을 고르는 PostgREST 의 or 필터. asOf 는 기준 시각, weekBefore 는 그 7일 전, stale 은 한 시간 전(ISO).
 */
export function cleanupFilter(asOf: string, weekBefore: string, stale: string): string {
  return `expires_at.lt."${asOf}",and(expires_at.is.null,kind.neq.feedback,created_at.lt."${weekBefore}"),status.eq.deleting,and(status.eq.draft,created_at.lt."${stale}")`;
}
