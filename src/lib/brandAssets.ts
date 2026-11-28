/**
 * 확정 브랜드 로고 파일의 위치.
 * 기획자가 확정한 마스터 원본에서 꺼낸 파일만 여기에 연결한다(public/brand/ 아래에 둔다).
 * 값이 null이면 화면은 그 자리를 비워 두고 글자만 보여 준다. 코드, 다른 글꼴, 이모지, 생성 이미지로 로고를 대신 만들지 않는다.
 *
 * 2026-11-28(E단계): 세 로고(산넘어산, 선넘어선, 서울路)는 기획자가 건넨 공식 원본 파일(brand_logo_assets.zip 의 컬러판)을
 * 그대로 넣었다. 모양, 글자, 비율, 색을 손대지 않았다. 흑백판은 같은 폴더에 *-mono.png 로 보관한다(지금 화면에서는 쓰지 않는다).
 * 초대장의 산 모양 배지(ticketMarks)는 확정 티켓 시안(B안)에서 그대로 잘라 낸 것이다.
 * 등판 로고는 서울시 공식 원본과 이용 조건 확인 전이라 비워 둔다.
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
