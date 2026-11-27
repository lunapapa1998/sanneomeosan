/**
 * 서울시의 공식 신고 채널.
 * 주소와 이용 방법은 2026-11-28에 각 공식 페이지를 직접 열어 확인했다(출처는 항목마다 적어 둠).
 * 산넘어산은 신고를 대신 접수하지 않고, 접수 여부를 확인할 수도 없다. 방문자가 각 채널에서 직접 신고한다.
 * 주소가 바뀔 수 있으므로 배포 전과 발표 전에 다시 확인한다.
 */

export const CHANNELS_CHECKED_AT = "2026-11-28";

export interface ChannelLink {
  label: string;
  href: string;
}

export interface Channel {
  id: string;
  role: "주요" | "보조";
  name: string;
  what: string;
  how: string[];
  links: ChannelLink[];
  source: ChannelLink[];
}

export const CHANNELS: Channel[] = [
  {
    id: "seoultalk",
    role: "주요",
    name: "카카오톡 서울톡",
    what: "서울시의 챗봇 민원 채널입니다. 365일 24시간 현장민원을 접수합니다.",
    how: [
      "채팅창에 신고할 내용을 입력하거나(예: 불법주정차 신고) 메뉴에서 현장민원을 고릅니다.",
      "접수할 때 이름, 휴대전화 인증, 장소 선택이 필요합니다.",
      "서울톡이 받는 현장민원 종류에 내가 본 상황이 없으면 아래의 다른 채널을 이용하세요.",
    ],
    links: [{ label: "서울톡 채팅 열기", href: "https://pf.kakao.com/_xemMXj/chat" }],
    source: [{ label: "서울시 서울톡 안내", href: "https://news.seoul.go.kr/gov/archives/511223" }],
  },
  {
    id: "smartreport",
    role: "보조",
    name: "서울스마트불편신고",
    what: "보도블록 파손, 도시시설물 불편 등을 신고하는 서울시의 앱입니다. 365일 24시간 접수합니다.",
    how: [
      "신고는 앱에서 합니다. 신고 위치와 현장 사진·동영상을 앱에서 등록합니다.",
      "앱이 현장 사진을 다시 찍도록 요구하면 그 절차를 따라 주세요.",
    ],
    links: [
      { label: "안드로이드 앱", href: "https://play.google.com/store/apps/details?id=kr.go.seoul.seoulSmartReport" },
      { label: "아이폰 앱", href: "https://apps.apple.com/kr/app/id547521233" },
      { label: "누리집", href: "https://smartreport.seoul.go.kr/w100/index.do" },
    ],
    source: [{ label: "서울시 서울스마트 불편신고 안내", href: "https://news.seoul.go.kr/gov/archives/528201" }],
  },
  {
    id: "dasan120",
    role: "보조",
    name: "120다산콜센터",
    what: "전화와 문자로 서울시의 불편 신고를 접수합니다. 365일 24시간 운영합니다.",
    how: [
      "전화: 휴대전화에서는 02-120.",
      "문자: 02-120으로 보냅니다. 문자 한 통에 사진을 3장까지 붙일 수 있습니다.",
      "음성 통화가 어렵다면 문자, 수어 상담, 실시간 채팅을 이용할 수 있습니다. 운영 시간은 공식 안내에서 확인하세요.",
    ],
    links: [
      { label: "02-120 전화 걸기", href: "tel:02120" },
      { label: "02-120 문자 보내기", href: "sms:02120" },
      { label: "수어 상담 안내", href: "https://www.120dasan.or.kr/dsnc/main/contents.do?menuNo=200018" },
      { label: "실시간 채팅 상담", href: "https://chat.120dasan.or.kr:30443/?routingId=1" },
    ],
    source: [{ label: "120다산콜재단 전화 상담 안내", href: "https://www.120dasan.or.kr/dsnc/main/contents.do?menuNo=200016" }],
  },
];

/** 안전과 정직을 위한 약속. 참여 화면 맨 앞에서 보여 준다. */
export const SAFETY_RULES = [
  "직접 본 것만 기록하고 신고합니다. 꾸며 낸 신고나 같은 내용을 여러 번 넣는 신고는 하지 않습니다.",
  "차도, 공사장처럼 위험한 곳에는 다가가지 않습니다. 사진은 안전한 자리에서만 찍습니다.",
  "장애물을 직접 옮기지 않습니다. 치우는 일은 담당 기관이 합니다.",
  "신고가 필요하지 않은 길도 있습니다. 잘 만들어진 길을 발견해 기록하는 것도 참여입니다.",
];
