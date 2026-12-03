// 대표 화면 캡처 도구: 공간과 흐름마다 PC·휴대전화 화면을 찍어 docs/screenshots/ 에 저장한다.
// 로컬 서버(npm run dev)를 켜 둔 상태에서 실행한다.
//
//   node scripts/capture.mjs            전체를 새로 찍는다(기존 대표 화면은 지우고 다시 만든다)
//   node scripts/capture.mjs library    이름에 "library"가 들어간 것만
//
// 휴대전화 화면은 PC의 Chrome이 화면 크기와 터치를 흉내 낸 것이다. 실제 기기의 화면이 아니다.
// 동작 표기는 scripts/shot.mjs 와 같다: "W:1200"(키 누르기), "E", "wait:1500", "click:버튼 이름", "text:글자"(글자를 눌러 고르기)
import { mkdir, readdir, unlink } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { chromium } from "@playwright/test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "docs", "screenshots");
const base = process.env.BASE_URL ?? "http://localhost:3000";
const only = process.argv.slice(2);

const PC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
// 긴 편집 화면을 한 장에 담기 위한 세로로 긴 화면.
const PHONE_TALL = { ...PHONE, viewport: { width: 390, height: 1900 } };
const PC_TALL = { ...PC, viewport: { width: 1440, height: 1900 } };
const KEY = { W: "KeyW", A: "KeyA", S: "KeyS", D: "KeyD", E: "KeyE", Esc: "Escape" };
const JOURNAL = "sanneomeosan:v1:journal";
const PROFILE = "sanneomeosan:v1:profile";
const CITY_HALL = { latitude: 37.5663, longitude: 126.9779, accuracy: 20 };

const record = (id, district, regionId, stampId) => ({
  id,
  createdAt: "2026-11-28T05:00:00.000Z",
  walk: "blocked",
  note: "점자블록 위에 킥보드가 놓여 있어 돌아가야 했다",
  hasPhoto: false,
  altText: "횡단보도 앞 점자블록 위에 전동 킥보드 두 대",
  location: { status: "inside", district, lat: 37.566, lng: 126.978, accuracy: 20, checkedAt: "2026-11-28T05:00:10.000Z" },
  report: "reported",
  confirmed: true,
  regionId,
  stampId,
  step: 4,
  done: true,
});
const stamp = (id, regionId, recordId, district) => ({ id, regionId, acquiredAt: "2026-11-28T06:00:00.000Z", recordId, walk: "blocked", district: `서울 ${district}` });
const FOUR = ["dullegil", "library", "summit", "cablecar"];
// 캡처용으로만 쓰는 예시 기록. 실제 방문자의 데이터가 아니다.
const BOTH_STAMPED = {
  schema: 2,
  records: [record("rec-cap-1", "중구", "huam", "st-cap-0001"), record("rec-cap-2", "용산구", "namsan", "st-cap-0002")],
  stamps: [stamp("st-cap-0001", "huam", "rec-cap-1", "중구"), stamp("st-cap-0002", "namsan", "rec-cap-2", "용산구")],
  visited: FOUR,
  companion: { type: "cane", handle: "#3F6B4F", tip: "#C8553D" },
  escapeSeen: true,
};
const CANE = { schema: 2, companion: { type: "cane", handle: "#3F6B4F", tip: "#C8553D" }, escapeSeen: true };
const HUAM_ONLY = { schema: 2, records: [record("rec-cap-1", "중구", "huam", "st-cap-0001")], stamps: [stamp("st-cap-0001", "huam", "rec-cap-1", "중구")], visited: ["dullegil"] };
const DOG = { schema: 2, companion: { type: "dog", handle: "#3F6B4F", tip: "#C8553D" }, escapeSeen: true };
const VISITED_ALL = { schema: 2, records: [], stamps: [], visited: FOUR };

// 지역을 먼저 고르고(후암동), 그 지역의 미션을 시작해 기록을 적는 데까지.
const RECORD_STEPS =
  "click:VOL. 01,click:미션 시작하기,text:끊어진 길,click:이 길 기록하기,fill:현장의 모습을 글로 남기기=횡단보도 앞 점자블록 위에 전동 킥보드 두 대가 서 있음,fill:발견한 내용=점자블록이 막혀 돌아가야 했다";
const NEXT = "click:다음,wait:250";

/** [이름, 기기, 주소 옵션, 동작, 추가 설정] */
const SHOTS = [
  ["00-entry-pc", PC, "quality=high", ""],
  ["00-entry-phone", PHONE, "quality=high", ""],
  ["02-entry-story-phone", PHONE_TALL, "quality=low", "text:선넘어선 이야기,wait:700"],
  ["02-entry-full-phone", PHONE_TALL, "quality=low", "wait:500"],
  ["02-entry-full-pc", PC_TALL, "quality=low", "wait:500"],
  ["01-spaces-pc", PC, "quality=high", "click:남산으로 떠나기,wait:900"],
  ["01-spaces-phone", PHONE, "quality=high", "click:남산으로 떠나기,wait:900"],
  // 장소 이동과 더보기: 남산 너머의 지역은 늘어놓지 않고 한 줄로 둔다.
  ["03-move-pc", PC, "space=summit&quality=high", "click:장소 이동,wait:700"],
  ["03-move-phone", PHONE, "space=dullegil&quality=high", "click:장소 이동,wait:700"],
  ["04-more-phone", PHONE, "space=dullegil&quality=high", "click:더보기,wait:600"],
  ["04-more-pc", PC, "space=dullegil&quality=high", "click:더보기,wait:600"],
  // 더보기의 접어 둔 영역을 펼친 모습(12차 정정본 v3의 11-6 A).
  ["05-more-together-phone", PHONE, "space=dullegil&quality=high", "click:더보기,wait:400,text:함께 여행하는 사람들,wait:500"],
  ["05-more-settings-phone", PHONE, "space=dullegil&quality=high", "click:더보기,wait:400,text:환경 설정,wait:500"],
  ["05-more-settings-pc", PC, "space=dullegil&quality=high", "click:더보기,wait:400,text:환경 설정,wait:500"],
  ["05-more-story-phone", PHONE, "space=dullegil&quality=high", "click:더보기,wait:400,text:선넘어선 이야기,wait:500"],
  ["05-more-story-pc", PC, "space=dullegil&quality=high", "click:더보기,wait:400,text:선넘어선 이야기,wait:500"],

  ["10-dullegil-pc", PC, "space=dullegil&quality=high", ""],
  ["10-dullegil-phone", PHONE, "space=dullegil&quality=high", ""],
  ["11-dullegil-view-bench-pc", PC, "space=dullegil&spawn=view&quality=high", "W:2600,E,wait:2800"],
  ["12-dullegil-forest-bed-pc", PC, "space=dullegil&spawn=bed&quality=high", "W:900"],
  ["12-dullegil-forest-bed-phone", PHONE, "space=dullegil&spawn=bed&quality=high", "W:900"],
  ["13-dullegil-lying-pc", PC, "space=dullegil&spawn=bed&quality=high", "W:1700,E,wait:3200"],
  ["13-dullegil-lying-phone", PHONE, "space=dullegil&spawn=bed&quality=high", "W:1700,E,wait:3200,click:접기"],
  // 점검용 카메라(?peek)로 누운 자세와 의자 크기를 옆에서 본다.
  ["14-dullegil-lying-side-pc", PC, "space=dullegil&spawn=bed&quality=high&peek=3.2,1.8,0.4", "W:1700,E,wait:3200,click:접기"],
  ["22-library-reading-side-pc", PC, "space=library&spawn=window&quality=high&peek=2.2,1.5,0.8", "click:창가 자리에 앉기,wait:3000,click:접기"],

  // 날다람쥐(남산의 터줏대감): 처음 한 번 다가와 말을 건다. 이 장면들만 날다람쥐가 먼저 움직이게 둔다.
  // 둘레길의 날다람쥐는 해맞이 벤치의 옆에 있다(13차). 벤치에 다가가면 한 번 다가와 말을 건다.
  ["15-squirrel-dullegil-pc", PC, "space=dullegil&spawn=squirrel&quality=high", "wait:7500", { squirrel: true }],
  ["15-squirrel-dullegil-phone", PHONE, "space=dullegil&spawn=squirrel&quality=high", "wait:7500", { squirrel: true }],
  // 숲의 관찰소: 들머리 안내판의 맞은편(13차). 예전 자리의 캡처(16-observatory-current-*, 16-observatory-from-start-pc)는 "옮기기 전"의 기록으로 남겨 둔다.
  ["16-entrance-sign-and-observatory-pc", PC, "space=dullegil&quality=high", ""],
  ["16-entrance-sign-and-observatory-phone", PHONE, "space=dullegil&quality=high", ""],
  ["16-entrance-walking-in-pc", PC, "space=dullegil&quality=high", "W:1100,wait:600"],
  ["16-observatory-pc", PC, "space=dullegil&spawn=watch&quality=high", "wait:500"],
  ["16-observatory-phone", PHONE, "space=dullegil&spawn=watch&quality=high", "wait:500"],
  // 공동 콘텐츠 화면은 서버에 닿지 않게 빈 목록으로 찍는다(실제 여행자의 자료가 아직 없을 때의 모습).
  ["17-forest-discovery-phone", PHONE, "space=dullegil&quality=high&server=mock", "click:숲의 발견,wait:1800", { offline: true }],
  ["17-forest-discovery-pc", PC, "space=dullegil&quality=high&server=mock", "click:숲의 발견,wait:1800", { offline: true }],
  // 13차: 사진 한 장, 종류 네 가지, 짧은 설명만 있는 양식. 사진을 고른 모습은 캡처용으로 만든 그림을 쓴다(실제 사진이 아니다. 서버로 보내지 않는다).
  ["17-forest-compose-pc", PC_TALL, "space=dullegil&quality=high&server=mock", "click:숲의 발견,wait:1500,click:발견 남기기,wait:800", { offline: true }],
  ["17-forest-compose-phone", PHONE_TALL, "space=dullegil&quality=high&server=mock", "click:숲의 발견,wait:1500,click:발견 남기기,wait:800", { offline: true }],
  ["17-forest-compose-photo-pc", PC_TALL, "space=dullegil&quality=high&server=mock", "click:숲의 발견,wait:1500,click:발견 남기기,wait:600,samplephoto,wait:1800,click:숲길,fill:발견 이야기 (선택)=기획 검토용 샘플 설명입니다.", { offline: true }],
  // 다른 여행자의 사진을 보는 모습은 실제 게시물이 없어 "기획 검토용 샘플"로 서버의 대답을 바꿔 끼워 찍는다(실제 서버에는 아무것도 보내지 않는다).
  ["17-forest-browse-sample-pc", PC, "space=dullegil&quality=high&server=mock", "click:숲의 발견,wait:2200", { sampleForest: true }],
  ["17-forest-browse-sample-phone", PHONE, "space=dullegil&quality=high&server=mock", "click:숲의 발견,wait:2200", { sampleForest: true }],
  ["17-forest-photo-large-pc", PC, "space=dullegil&quality=high&server=mock", "click:숲의 발견,wait:2200,click:사진 크게 보기,wait:900", { sampleForest: true }],
  ["17-forest-photo-large-phone", PHONE, "space=dullegil&quality=high&server=mock", "click:숲의 발견,wait:2200,click:사진 크게 보기,wait:900", { sampleForest: true }],

  // 14차: 둘레길 안내판의 확정 원고, 숲길의 작은 발견.
  ["19-sign-text-pc", PC, "space=dullegil&quality=high", "W:1500,A:500,wait:400,E,wait:800"],
  ["19-sign-text-phone", PHONE, "space=dullegil&quality=high", "W:1500,A:500,wait:400,click:안내판 읽기,wait:800"],
  ["19-find-bird-pc", PC, "space=dullegil&spawn=bird&quality=high", "E,wait:700"],
  ["19-find-stump-pc", PC, "space=dullegil&spawn=stump&quality=high", "E,wait:700"],
  ["19-find-stump-phone", PHONE, "space=dullegil&spawn=stump&quality=high", "wait:500"],
  ["19-find-flowers-pc", PC, "space=dullegil&spawn=flowers&quality=high", "E,wait:700"],

  // 13차: 남산둘레길의 시설과 상호작용, 공통 메뉴와 공간별 메뉴.
  // 15차: "쉬어가기" 버튼은 없어졌다. 벤치와 평상은 다가가서 E로 앉는다.
  ["18-rest-bench-pc", PC, "space=dullegil&spawn=sun&quality=high", "W:900,E,wait:2800"],
  ["18-rest-bench-phone", PHONE, "space=dullegil&spawn=sun&quality=high", "W:900,E,wait:2800"],
  ["18-bench-and-squirrel-pc", PC, "space=dullegil&spawn=squirrel&quality=high", "wait:1200"],
  ["18-bench-and-squirrel-phone", PHONE, "space=dullegil&spawn=squirrel&quality=high", "wait:1200"],
  // 부스러기를 주워 먹는 순간(공간에 들어선 뒤 13~15초쯤).
  ["18-squirrel-crumbs-pc", PC, "space=dullegil&spawn=squirrel&quality=high", "wait:9600"],
  ["18-squirrel-crumbs-phone", PHONE, "space=dullegil&spawn=squirrel&quality=high", "wait:9600"],
  ["18-deck-rest-pc", PC, "space=dullegil&spawn=rest&quality=high", ""],
  ["18-deck-rest-sitting-pc", PC, "space=dullegil&spawn=rest&quality=high", "W:700,E,wait:2800"],
  // 15차: 나의 돌탑. 아래 메뉴로 가서 소원을 적고 돌을 올리면 날다람쥐가 곁에 와서 말풍선으로 한마디 건넨다.
  ["18-cairn-pc", PC, "space=dullegil&quality=high", "click:나의 돌탑,wait:1800"],
  ["18-cairn-phone", PHONE, "space=dullegil&quality=high", "click:나의 돌탑,wait:1800"],
  ["18-cairn-stone-squirrel-pc", PC, "space=dullegil&quality=high", "click:나의 돌탑,wait:1500,fill:마음속 소원 (선택)=기획 검토용 샘플 소원,click:돌 하나 올리기,wait:4300"],
  ["18-cairn-stone-squirrel-phone", PHONE, "space=dullegil&quality=high", "click:나의 돌탑,wait:1500,click:돌 하나 올리기,wait:4300"],
  ["18-cairn-stones-pc", PC, "space=dullegil&quality=high", "click:나의 돌탑,wait:1500,E,E,E,E,E,E,wait:4300"],
  ["18-cairn-reset-pc", PC, "space=dullegil&quality=high", "click:나의 돌탑,wait:1500,E,E,E,wait:800,click:허물고 새로 올리기,wait:500"],
  ["18-meditation-choose-pc", PC, "space=dullegil&quality=high", "click:명상하기,wait:3000,click:10분"],
  ["18-meditation-choose-phone", PHONE, "space=dullegil&quality=high", "click:명상하기,wait:3000,click:10분"],
  ["18-meditation-running-pc", PC, "space=dullegil&quality=high", "click:명상하기,wait:3000,click:3분,click:명상 시작하기,wait:1500"],
  // 시간이 다 된 모습: 3분을 실제로 기다리지 않고, 시작한 뒤 기기의 시계를 3분 앞으로 돌려 찍는다(끝나는 처리는 실제와 같은 길을 탄다).
  ["18-meditation-done-pc", PC, "space=dullegil&quality=high", "click:명상하기,wait:3000,click:3분,click:명상 시작하기,wait:800,skiptime:181,wait:1500"],
  ["18-menus-library-pc", PC, "space=library&quality=high", ""],
  ["18-menus-library-phone", PHONE, "space=library&quality=high", ""],
  ["18-menus-summit-pc", PC, "space=summit&quality=high", ""],
  ["18-menus-summit-phone", PHONE, "space=summit&quality=high", ""],
  ["18-menus-cablecar-pc", PC, "space=cablecar&quality=high", ""],
  ["18-menus-cablecar-phone", PHONE, "space=cablecar&quality=high", ""],
  ["18-menus-beyond-phone", PHONE, "space=beyond&quality=high", ""],
  ["23-squirrel-library-pc", PC, "space=library&spawn=window&quality=high", "wait:6000", { squirrel: true }],
  ["24-squirrel-library-sleeping-pc", PC, "space=library&spawn=window&quality=high&peek=0,0,0", "D:900,wait:1200"],
  ["44-squirrel-summit-pc", PC, "space=summit&quality=high", "wait:8500", { squirrel: true }],
  ["45-squirrel-pavilion-pc", PC, "space=summit&spawn=tower&quality=high", "wait:800"],

  ["20-library-pc", PC, "space=library&quality=high", ""],
  ["20-library-phone", PHONE, "space=library&quality=high", ""],
  ["21-library-window-pc", PC, "space=library&spawn=window&quality=high", "click:창가 자리에 앉기,wait:3000"],
  ["21-library-window-phone", PHONE, "space=library&spawn=window&quality=high", "click:창가 자리에 앉기,wait:3000,click:접기"],
  // 책 읽기와 집중하기는 서로 다른 화면이다.
  ["25-library-read-bookmark-pc", PC, "space=library&quality=high", "click:책 읽기,wait:3200,click:문장 남기기,wait:400"],
  ["26-library-focus-pc", PC, "space=library&quality=high", "click:집중하기,wait:3200"],
  ["26-library-focus-phone", PHONE, "space=library&quality=high", "click:집중하기,wait:3200"],
  ["25-library-read-phone", PHONE, "space=library&quality=high", "click:책 읽기,wait:3200"],
  ["27-shared-bookmark-phone", PHONE, "space=library&quality=high&server=mock", "click:여행자의 책갈피,wait:1800", { offline: true }],

  ["30-cablecar-pc", PC, "space=cablecar&quality=high", ""],
  ["30-cablecar-phone", PHONE, "space=cablecar&quality=high", ""],
  ["31-cablecar-ride-pc", PC, "space=cablecar&spawn=board&quality=high", "click:케이블카 타기,wait:22000"],
  ["31-cablecar-ride-phone", PHONE, "space=cablecar&spawn=board&quality=high", "click:케이블카 타기,wait:22000"],
  ["32-cablecar-spring-inside-pc", PC, "space=cablecar&spawn=board&season=spring&quality=high", "click:케이블카 타기,wait:3000,click:안에서 보기,wait:17000"],
  ["33-cablecar-winter-phone", PHONE, "space=cablecar&spawn=board&season=winter&quality=high", "click:케이블카 타기,wait:20000"],
  ["34-cablecar-summer-bench-pc", PC, "space=cablecar&spawn=bench&season=summer&quality=high", "click:벤치에 앉기,wait:3000"],
  ["35-cablecar-arrived-pc", PC, "space=cablecar&spawn=board&ride=fast&quality=high", "click:케이블카 타기,wait:13500,click:내리기,wait:2600"],
  // 계절 전환: 같은 자리에서 버튼으로 계절을 바꾼다.
  ["36-cablecar-season-autumn-pc", PC, "space=cablecar&spawn=board&quality=high", "wait:800"],
  ["36-cablecar-season-winter-pc", PC, "space=cablecar&spawn=board&quality=high", "click:겨울,wait:2200"],
  ["36-cablecar-season-spring-phone", PHONE, "space=cablecar&spawn=board&quality=high", "click:봄,wait:2200"],
  ["37-cablecar-sign-pc", PC, "space=cablecar&spawn=sign&quality=high", "E,wait:900"],
  ["38-shared-postcard-phone", PHONE, "space=cablecar&quality=high&server=mock", "click:사진 우체통,wait:1800", { offline: true }],

  ["40-summit-pc", PC, "space=summit&quality=high", ""],
  ["40-summit-phone", PHONE, "space=summit&quality=high", ""],
  // 난간 너머의 원경은 기획자가 직접 찍은 실제 서울 야경 사진이다.
  ["41-summit-night-view-pc", PC, "space=summit&spawn=view&quality=high", "E,wait:2600"],
  ["41-summit-night-view-phone", PHONE, "space=summit&spawn=view&quality=high", "E,wait:2600,click:접기"],
  // 야경 창을 펼친 채로: 문구, 출처 안내, 화면 UI 숨기기, 돌아가기가 풍경을 얼마나 가리는지 본다.
  ["41-summit-night-view-open-phone", PHONE, "space=summit&spawn=view&quality=high", "E,wait:2600"],
  ["41-summit-night-view-hidden-ui-phone", PHONE, "space=summit&spawn=view&quality=high", "E,wait:2600,click:화면 UI 숨기기,wait:600"],
  // 아래 메뉴로 멀리서 연 야경 감상과, 돌아가기를 누른 뒤(누르기 전의 자리로 돌아온다).
  ["41-summit-night-view-from-bar-pc", PC, "space=summit&quality=high", "click:야경 감상,wait:2600"],
  ["41-summit-night-view-returned-pc", PC, "space=summit&quality=high", "click:야경 감상,wait:2600,click:돌아가기,wait:1800"],
  ["42-summit-locks-pc", PC, "space=summit&spawn=locks&quality=high", "E,wait:2600,click:접기"],
  ["42-summit-locks-panel-pc", PC, "space=summit&spawn=locks&quality=high", "E,wait:2600"],
  ["42-summit-locks-panel-phone", PHONE, "space=summit&spawn=locks&quality=high", "E,wait:2600"],
  ["43-shared-lock-phone", PHONE, "space=summit&quality=high&server=mock", "click:우리가 남긴 마음,wait:1800", { offline: true }],

  // 18차 후속(18h 4): 세 단계 프롤로그(블랙아웃 → 시선 전환 → 참여 연결). 기획자 원고 그대로, 사진은 기획자가 직접 찍은 것 한 장.
  ["49-prologue-1-blackout-pc", PC, "open=escape", "wait:600"],
  ["49-prologue-1-blackout-phone", PHONE, "open=escape", "wait:600"],
  ["49-prologue-3-join-pc", PC, "open=escape", "wait:7000"],
  ["49-prologue-3-join-phone", PHONE, "open=escape", "wait:7000"],
  // 남산 이야기(예전 이름 남산탈출기): 프롤로그의 메인 버튼 뒤에 이어지는 아홉 화면의 이야기. 문장은 기획자의 원문.
  // 18차 후속: ?open=escape 는 프롤로그부터 열리므로 이야기는 escape:story 로 바로 연다.
  ["50-escape-1-familiar-phone", PHONE, "open=escape:story", "wait:3200"],
  ["50-escape-1-familiar-pc", PC, "open=escape:story", "wait:3200"],
  ["50-escape-2-another-phone", PHONE, "open=escape:story", `${NEXT},wait:2400`],
  ["50-escape-3-turn-phone", PHONE, "open=escape:story", `${NEXT},${NEXT},wait:1600`],
  ["50-escape-4-turn-story-phone", PHONE, "open=escape:story", `${NEXT},${NEXT},${NEXT},wait:5200`],
  ["50-escape-5-question-phone", PHONE, "open=escape:story", `${NEXT},${NEXT},${NEXT},${NEXT},wait:2400`],
  ["50-escape-6-blackout-phone", PHONE, "open=escape:story", `${NEXT},${NEXT},${NEXT},${NEXT},${NEXT},wait:6200`],
  ["50-escape-7-message-phone", PHONE, "open=escape:story", `${NEXT},${NEXT},${NEXT},${NEXT},${NEXT},${NEXT},wait:2400`],
  ["50-escape-8-beyond-phone", PHONE, "open=escape:story", `${NEXT},${NEXT},${NEXT},${NEXT},${NEXT},${NEXT},${NEXT},wait:3200`],
  ["50-escape-text-phone", PHONE_TALL, "open=escape:story", "click:글로 확인하기,wait:400"],
  ["51-companion-phone", PHONE, "open=escape:companion", "wait:400"],
  ["52-beyond-cane-pc", PC, "space=beyond&spawn=blocked&quality=high", "W:600,click:이 길 살펴보기,wait:600", { seed: CANE }],
  ["52-beyond-dog-phone", PHONE, "space=beyond&spawn=narrow&quality=high", "W:500", { seed: DOG }],
  ["53-beyond-good-path-pc", PC, "space=beyond&spawn=together&quality=high", "W:500", { seed: CANE }],

  ["60-seoullo-home-pc", PC, "open=seoullo", ""],
  ["60-seoullo-home-phone", PHONE, "open=seoullo", ""],
  // 15차: 서울로 처음 화면 전체와 나의 여정 전체. 18차 후속(18h 2·3): 지역은 가로 캐러셀, 독립 매거진 항목은 내렸다.
  ["60-seoullo-home-full-phone", PHONE_TALL, "open=seoullo", ""],
  ["60-seoullo-home-full-pc", PC_TALL, "open=seoullo", ""],
  ["64-journey-empty-full-phone", PHONE_TALL, "open=journey", ""],
  // 서울로: 지역을 먼저 고른다 → 미션 확인 → 일상에서 기록 → 고른 지역의 스탬프.
  ["61-region-mission-phone", PHONE_TALL, "open=seoullo", "click:VOL. 01,wait:500"],
  ["61-mission-record-phone", PHONE_TALL, "open=seoullo", RECORD_STEPS],
  ["62-mission-place-phone", PHONE, "open=seoullo", `${RECORD_STEPS},click:다음: 발견한 곳,click:현재 위치로 적기,wait:900`, { geo: CITY_HALL }],
  ["63-mission-report-phone", PHONE_TALL, "open=seoullo", `${RECORD_STEPS},click:다음: 발견한 곳,click:다음: 신고,wait:400`],
  // 스탬프를 받는 순간은 시연용 저장 공간으로 찍는다(화면에 시연용이라고 적힌다).
  ["63-stamp-got-phone", PHONE_TALL, "demo=1&open=seoullo", "click:시연용 후암동 스탬프 받기,wait:600"],
  ["64-stampbook-phone", PHONE_TALL, "open=journey", "", { seed: BOTH_STAMPED }],
  ["64-stampbook-pc", PC_TALL, "open=journey", "", { seed: BOTH_STAMPED }],
  ["64-stampbook-one-phone", PHONE_TALL, "open=journey", "", { seed: HUAM_ONLY }],
  ["65-magazine-region-phone", PHONE_TALL, "open=seoullo", "click:VOL. 01,wait:500", { seed: BOTH_STAMPED }],
  ["65-magazine-region-pc", PC_TALL, "open=seoullo", "click:VOL. 02,wait:500", { seed: BOTH_STAMPED }],
  ["66-magazine-place-phone", PHONE_TALL, "open=seoullo", "click:VOL. 01,click:바위위,wait:500", { seed: BOTH_STAMPED }],
  ["66-magazine-place-pc", PC_TALL, "open=seoullo", "click:VOL. 02,click:화이트스톤 갤러리,wait:500", { seed: BOTH_STAMPED }],
  ["66-magazine-place-locked-phone", PHONE_TALL, "open=seoullo", "click:VOL. 01,click:꿈앤펀,wait:500"],
  // 18차 후속(18h 3): 기획전 카드는 서울로 처음 화면에서 내렸으므로 주소로 바로 연다(이용자는 스탬프를 받은 뒤 나의 여정에서 들어간다).
  ["67-journey-phone", PHONE_TALL, "open=seoullo:exhibition:romance-under-namsan", "wait:500", { seed: BOTH_STAMPED }],
  ["67-journey-pc", PC_TALL, "open=seoullo:exhibition:romance-under-namsan", "wait:500", { seed: BOTH_STAMPED }],
  ["67-journey-locked-phone", PHONE, "open=seoullo:exhibition:romance-under-namsan", "wait:500", { seed: HUAM_ONLY }],
  // 15차: 준비 중인 지역은 서울로 화면에 예고하지 않는다. 주소로 직접 열 때의 모습만 남긴다.
  ["68-coming-soon-phone", PHONE, "open=seoullo:region:seoul-station", "wait:400"],
  ["69-seoullo-home-magazine-phone", PHONE_TALL, "open=seoullo", "", { seed: BOTH_STAMPED }],
  ["72-essay-phone", PHONE_TALL, "open=seoullo:essay:namsan-today", "wait:1500"],
  ["72-essay-pc", PC_TALL, "open=seoullo:essay:namsan-today", "wait:1500"],
  ["73-magazine-place-senses-phone", PHONE_TALL, "open=seoullo:place:comfortable-namsan", "wait:500", { seed: BOTH_STAMPED }],
  // 큰 화면은 걷던 공간 위에 창으로 뜬다.
  ["74-popup-over-space-pc", PC, "space=library&quality=high", "click:더보기,wait:400,click:남산 너머의 서울,wait:1200"],
  ["74-popup-over-space-phone", PHONE, "space=dullegil&quality=high", "click:더보기,wait:400,click:나의 여정,wait:1200", { seed: HUAM_ONLY }],

  ["80-traveler-white-phone", PHONE, "open=traveler", "wait:1500"],
  // 나의 여행자가 걷던 공간 위에 창으로 뜬 모습과, 고른 옷·장식·하트 색이 걷는 여행자에게 입혀진 모습(11-6 B).
  ["86-traveler-over-space-pc", PC, "space=dullegil&quality=high", "click:더보기,wait:400,click:나의 여행자,wait:1800", { seed: BOTH_STAMPED, profile: { outfit: "forest", hat: "donkatsu", heart: "#F2C94C" } }],
  ["86-traveler-over-space-phone", PHONE, "space=dullegil&quality=high", "click:더보기,wait:400,click:나의 여행자,wait:1800", { seed: BOTH_STAMPED, profile: { outfit: "forest", hat: "donkatsu", heart: "#F2C94C" } }],
  ["86-traveler-applied-pc", PC, "space=dullegil&quality=high", "S:800,wait:900", { seed: BOTH_STAMPED, profile: { outfit: "forest", hat: "donkatsu", heart: "#F2C94C" } }],
  ["80-traveler-full-phone", PHONE_TALL, "open=traveler", "wait:1500", { seed: BOTH_STAMPED, profile: { outfit: "forest", hat: "donkatsu", heart: "#F2C94C" } }],
  ["81-traveler-sky-baguette-phone", PHONE, "open=traveler", "wait:1500", { seed: HUAM_ONLY, profile: { outfit: "sky", hat: "baguette" } }],
  ["82-traveler-lavender-tower-back-phone", PHONE, "open=traveler", "fill:앞뒤 살펴보기=3.1,wait:1500", { seed: BOTH_STAMPED, profile: { outfit: "lavender", hat: "donkatsu" } }],
  ["83-traveler-forest-side-phone", PHONE, "open=traveler", "fill:앞뒤 살펴보기=1.57,click:걸어 보기,wait:1500", { seed: BOTH_STAMPED, profile: { outfit: "forest", hat: null } }],
  // 남산 왕돈까스: 스탬프 없이 남산의 네 공간을 모두 다녀온 여행자. 하트 색은 직접 고른 색.
  ["84-traveler-donkatsu-heart-phone", PHONE, "open=traveler", "wait:1500", { seed: VISITED_ALL, profile: { outfit: "white", hat: "donkatsu", heart: "#2F80ED" } }],
  ["84-donkatsu-walking-pc", PC, "space=dullegil&quality=high", "S:800,wait:900", { seed: VISITED_ALL, profile: { outfit: "white", hat: "donkatsu", heart: "#2F80ED" } }],

  // 16차: 고르기 → 촬영 모드 → 엽서.
  ["85-snapshot-pc", PC, "space=summit&spawn=view&quality=high", "click:순간 담기,click:여행자와 함께,wait:900,click:촬영하기,wait:2200"],
  ["85-snapshot-phone", PHONE, "space=dullegil&spawn=bed&quality=high", "click:순간 담기,click:풍경만 담기,wait:900,click:촬영하기,wait:2200"],
  ["85-snapshot-frame-pc", PC, "space=library&quality=high&squirrel=home", "click:순간 담기,click:여행자와 함께,wait:600,click:구도 보조선,wait:900"],
  ["85-snapshot-frame-phone", PHONE, "space=cablecar&quality=high&squirrel=home", "click:순간 담기,click:여행자와 함께,wait:600,click:구도 보조선,wait:900"],
  // 16차: 자유 명상의 자세, 숲의 침대의 휴식 넷.
  ["16-meditate-lotus-peek-pc", PC, "space=dullegil&quality=high&squirrel=home&peek=1.6,1.1,2.4", "click:명상하기,wait:800,click:가부좌 앉기,click:명상 시작하기,wait:3000"],
  ["16-meditate-hug-peek-phone", PHONE, "space=dullegil&quality=high&squirrel=home&peek=1.4,1.0,2.2", "click:명상하기,wait:800,click:무릎 감싸 안기,click:명상 시작하기,wait:3000"],
  ["16-bed-menu-phone", PHONE, "space=dullegil&spawn=bed&quality=high&squirrel=home", "W:1550,E,wait:2200"],
  ["16-bed-sky-pc", PC, "space=dullegil&spawn=bed&quality=high&squirrel=home", "W:1550,E,wait:1800,text:하늘 바라보기,wait:3200"],
  ["16-bed-sky-phone", PHONE, "space=dullegil&spawn=bed&quality=high&squirrel=home", "W:1550,E,wait:1800,text:하늘 바라보기,wait:3200"],
  ["16-bed-trees-pc", PC, "space=dullegil&spawn=bed&quality=high&squirrel=home", "W:1550,E,wait:1800,text:나무 바라보기,wait:3200"],
  ["16-bed-eyes-phone", PHONE, "space=dullegil&spawn=bed&quality=high&squirrel=home", "W:1550,E,wait:1800,text:눈 감고 쉬기,wait:3800"],
  ["16-bed-gallery-sample-pc", PC, "space=dullegil&spawn=bed&quality=high&squirrel=home&server=mock", "W:1550,E,wait:1800,text:누워서 만나는 숲,wait:2500", { sampleForest: true }],
  ["16-cairn-squirrel-phone", PHONE, "space=dullegil&quality=high", "click:나의 돌탑,wait:9000,click:펼치기,click:돌 하나 올리기,wait:900"],

  ["90-webgl-fallback-pc", PC, "webgl=off", ""],
  ["91-text-tour-phone", PHONE, "view=text", ""],
];

async function act(page, device, steps) {
  for (const step of steps.split(",").map((s) => s.trim()).filter(Boolean)) {
    const [head, value] = step.split(/:(.*)/s);
    if (head === "wait") await page.waitForTimeout(Number(value));
    else if (head === "skiptime") {
      // 기기의 시계를 앞으로 돌린다(타이머가 끝난 모습을 찍을 때). 화면의 움직임은 그대로 간다.
      await page.evaluate((seconds) => {
        const real = Date.now.bind(Date);
        Date.now = () => real() + seconds * 1000;
      }, Number(value));
    } else if (head === "samplephoto") {
      // 캡처용으로 그린 그림 한 장을 사진 고르기에 넣는다. 실제 사진이 아니며 서버로 보내지 않는다.
      const png = await page.evaluate(() => {
        const canvas = document.createElement("canvas");
        canvas.width = 1200;
        canvas.height = 800;
        const ctx = canvas.getContext("2d");
        const sky = ctx.createLinearGradient(0, 0, 0, 800);
        sky.addColorStop(0, "#91C3E7");
        sky.addColorStop(1, "#345443");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, 1200, 800);
        ctx.fillStyle = "#F4F0E7";
        ctx.font = "700 72px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("기획 검토용 샘플", 600, 380);
        ctx.font = "400 40px sans-serif";
        ctx.fillText("실제 사진이 아닙니다", 600, 450);
        return canvas.toDataURL("image/png").split(",")[1];
      });
      await page.locator('input[type="file"][accept="image/*"]').setInputFiles({ name: "sample.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
    }
    else if (head === "click") await page.getByRole("button", { name: value }).first().click();
    else if (head === "text") await page.getByText(value, { exact: true }).first().click();
    else if (head === "fill") {
      const [label, text] = value.split(/=(.*)/s);
      await page.getByLabel(label).fill(text);
    } else if (value) {
      await page.keyboard.down(KEY[head] ?? head);
      await page.waitForTimeout(Number(value));
      await page.keyboard.up(KEY[head] ?? head);
      await page.waitForTimeout(250);
    } else {
      await page.keyboard.press(KEY[head] ?? head);
      await page.waitForTimeout(400);
    }
  }
}

await mkdir(outDir, { recursive: true });
if (only.length === 0) {
  for (const file of await readdir(outDir)) {
    if (/\.(png|jpg)$/.test(file)) await unlink(path.join(outDir, file));
  }
}
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=d3d11"],
});

let failures = 0;
for (const [name, device, query, steps, extra = {}] of SHOTS) {
  if (only.length && !only.some((key) => name.includes(key))) continue;
  const context = await browser.newContext({
    ...device,
    ...(extra.geo ? { geolocation: extra.geo, permissions: ["geolocation"] } : {}),
  });
  const page = await context.newPage();
  if (extra.seed) {
    await page.addInitScript(([key, value]) => window.localStorage.setItem(key, value), [JOURNAL, JSON.stringify(extra.seed)]);
  }
  if (extra.offline) {
    // 실제 서버에 닿지 않는다: 공동 콘텐츠의 목록은 빈 목록으로 답하고, 그 밖의 서버 요청은 끊는다.
    await page.route("**/api/travel/**", (route) => route.fulfill({ json: { posts: [] } }));
    await page.route(/supabase\.co/, (route) => route.abort());
  }
  if (extra.sampleForest) {
    // "기획 검토용 샘플": 숲의 발견에 사진이 걸린 모습을 보려고 서버의 대답만 바꿔 끼운다. 실제 여행자의 사진이 아니고, 실제 서버에는 아무것도 보내지 않는다.
    const picture = (a, b) =>
      "data:image/svg+xml;charset=utf-8," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><text x="600" y="390" font-size="76" font-family="sans-serif" font-weight="700" fill="#F4F0E7" text-anchor="middle">기획 검토용 샘플</text><text x="600" y="460" font-size="40" font-family="sans-serif" fill="#F4F0E7" text-anchor="middle">실제 사진이 아닙니다</text></svg>`,
      );
    const kinds = [
      ["bird", "#91C3E7", "#345443"],
      ["tree", "#B9D3A4", "#345443"],
      ["flower", "#F2C6D4", "#B7A7D8"],
      ["other", "#E9DBB9", "#6E9462"],
    ];
    const posts = kinds.map(([category, a, b], i) => ({
      id: `sample-forest-${i}`, kind: "forest", nickname: "기획 검토용 샘플", body: `기획 검토용 샘플 설명 ${i + 1}`, category, visitedOn: "2026-11-29", area: "그 밖의 남산",
      bookTitle: null, bookAuthor: null, quote: null, lockColor: null, createdOn: "2026-11-29", expiresOn: "2026-12-06",
      photoUrl: picture(a, b), thumbUrl: picture(a, b), audioUrl: null, audioSeconds: null, mine: false,
    }));
    await page.route("**/api/travel/**", (route) => route.fulfill({ json: { posts: new URL(route.request().url()).searchParams.get("kind") === "forest" ? posts : [] } }));
    await page.route(/supabase\.co/, (route) => route.abort());
  }
  if (extra.profile) {
    await page.addInitScript(([key, value]) => window.localStorage.setItem(key, value), [PROFILE, JSON.stringify({ nickname: "느긋한 여행자", ...extra.profile })]);
  }
  const problems = [];
  page.on("console", (msg) => {
    const text = msg.text();
    if (msg.type() === "error" && !text.includes("THREE.Clock")) problems.push(text);
  });
  page.on("pageerror", (err) => problems.push(err.message));
  const is3D = query.includes("space=") || query.includes("quality=");
  // 날다람쥐를 찍는 장면이 아니면, 날다람쥐가 먼저 다가와 대화 창을 띄우지 않게 한다.
  const quiet = extra.squirrel ? "" : "&squirrel=home";
  try {
    // "/"로 시작하면 주소 그대로, 아니면 첫 화면의 옵션으로 연다.
    await page.goto(query.startsWith("/") ? `${base}${query}` : `${base}/?${query}${quiet}`, { waitUntil: "networkidle" });
    // 개발 서버가 화면 구석에 띄우는 둥근 표시(운영 화면에는 없다)가 메뉴를 가리지 않게 숨긴다.
    await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
    await page.waitForTimeout(is3D ? 3500 : 700);
    await act(page, device, steps);
    await page.screenshot({ path: path.join(outDir, `${name}.jpg`), type: "jpeg", quality: 84 });
    console.log(`저장: ${name}.jpg${problems.length ? `  (오류 ${problems.length}건)` : ""}`);
  } catch (err) {
    failures++;
    console.log(`실패: ${name}: ${err.message.split("\n")[0]}`);
  }
  for (const p of problems.slice(0, 4)) console.log("   " + p.slice(0, 240));
  await context.close();
}
await browser.close();
process.exit(failures ? 1 : 0);
