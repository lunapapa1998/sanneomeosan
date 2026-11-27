/**
 * 확정 브랜드 로고 파일의 위치.
 * 기획자가 확정한 마스터 원본에서 꺼낸 파일만 여기에 연결한다(public/brand/ 아래에 둔다).
 * 값이 null이면 화면은 그 자리를 비워 두고 글자만 보여 준다. 코드, 다른 글꼴, 이모지, 생성 이미지로 로고를 대신 만들지 않는다.
 *
 * 2026-11-28 현재: 최종 마스터 원본을 받지 못해 모두 null이다.
 */
export const BRAND_ASSETS: {
  /** 티켓의 색 면 위에 올리는 산 도형(흰색 변형). */
  ticketMark: string | null;
  /** 산넘어산 로고(머리말용). */
  serviceLogo: string | null;
  /** 서울路 로고(매거진 머리말용). */
  seoulloLogo: string | null;
  /** 선넘어선 로고(제작팀 표기용). */
  teamLogo: string | null;
} = {
  ticketMark: null,
  serviceLogo: null,
  seoulloLogo: null,
  teamLogo: null,
};
