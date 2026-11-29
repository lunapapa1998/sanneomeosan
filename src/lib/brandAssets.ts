/**
 * 확정 브랜드 로고 파일의 위치.
 * 기획자가 확정한 마스터 원본에서 꺼낸 파일만 여기에 연결한다(public/brand/ 아래에 둔다).
 * 값이 null이면 화면은 그 자리를 비워 두고 글자만 보여 준다. 코드, 다른 글꼴, 이모지, 생성 이미지로 로고를 대신 만들지 않는다.
 *
 * 2026-11-28(E단계): 세 로고는 기획자가 건넨 공식 원본 파일(brand_logo_assets.zip 의 컬러판)을 그대로 넣었다.
 * 모양, 글자, 비율, 색을 손대지 않았다. 흑백판은 같은 폴더에 *-mono.png 로 보관한다(지금 화면에서는 쓰지 않는다).
 *
 * 2026-11-29(10차): 이용자 화면에서 한자 표기를 쓰지 않기로 했다. 그런데 받은 서울로 로고 그림에는 한자가,
 * 티켓의 산 모양 배지 그림에는 "초대장"이라는 글자가 그려져 있다. 그림을 고치거나 새로 그릴 수는 없으므로,
 * 새 원본이 올 때까지 이 두 가지는 연결을 끊고(null) 글자 "서울로"만 보여 준다. 받은 파일은 public/brand/ 에 그대로 있다.
 *   되돌리려면: seoulloLogo 를 "/brand/seoullo.png" 로 적는다.
 *   새 로고가 오면: 파일을 public/brand/ 에 넣고 여기에 경로를 적는다.
 */
export const BRAND_ASSETS: {
  /** 산넘어산 로고. */
  serviceLogo: string | null;
  /** 서울로 로고. 한자가 없는 새 원본을 받기 전까지 비워 둔다. */
  seoulloLogo: string | null;
  /** 선넘어선 로고(제작팀 표기용). */
  teamLogo: string | null;
} = {
  serviceLogo: "/brand/sanneomeosan.png",
  seoulloLogo: null,
  teamLogo: "/brand/seonneomeoseon.png",
};
