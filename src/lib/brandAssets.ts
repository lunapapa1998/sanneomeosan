/**
 * 확정 브랜드 로고 파일의 위치.
 * 기획자가 확정한 마스터 원본에서 꺼낸 파일만 여기에 연결한다(public/brand/ 아래에 둔다).
 * 값이 null이면 화면은 그 자리를 비워 두고 글자만 보여 준다. 코드, 다른 글꼴, 이모지, 생성 이미지로 로고를 대신 만들지 않는다.
 *
 * 2026-11-28 현재: 승인된 브랜드 보드와 티켓 시안(B안)에서 그대로 잘라 낸 것을 쓴다(배경만 투명하게 했고 색과 모양은 손대지 않았다).
 * 개별 원본(투명 배경, 고해상도)이 오면 같은 이름으로 바꿔 넣는다. 등판 로고는 서울시 공식 원본과 이용 조건 확인 전이라 비워 둔다.
 */
export const BRAND_ASSETS: {
  /** 지역별 초대장의 산 모양 배지(확정 B안). 지역 이름표 → 파일. */
  ticketMarks: Record<string, string>;
  /** 산넘어산 로고. */
  serviceLogo: string | null;
  /** 서울路 로고. */
  seoulloLogo: string | null;
  /** 선넘어선 로고(제작팀 표기용). */
  teamLogo: string | null;
  /** 티셔츠 등판의 SEOUL MY SOUL 로고. 서울시 공식 원본과 이용 조건을 확인한 뒤에만 연결한다. */
  shirtBackLogo: string | null;
} = {
  ticketMarks: { huam: "/brand/ticket-huam.png", namsan: "/brand/ticket-namsan.png" },
  serviceLogo: "/brand/sanneomeosan.png",
  seoulloLogo: "/brand/seoullo.png",
  teamLogo: "/brand/seonneomeoseon.png",
  shirtBackLogo: null,
};
