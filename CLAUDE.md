@AGENTS.md

# 산넘어산: AI 협업 지침

온라인 남산을 걷는 반응형 웹 PWA이자, 자신의 일상에서 길을 발견하면 궁금했던 서울의 지역 콘텐츠가 열리는 참여 플랫폼. 콘텐츠 마케터의 개인 프로젝트이며 제출 마감은 2026-12-01(화) 오전 9:50이다.

**작업을 이어갈 때는 `docs/PROGRESS.md` 를 먼저 읽고, 거기 적힌 파일만 본다(전체 재분석 금지).** 지금의 기준 지시는 `prompts/18h_followup_integration.md`(18차 후속: 더보기 "남산 너머", 지역 캐러셀, 매거진 독립 항목 제거, 확정 프롤로그 3단계, '남산탈출기' 명칭 삭제, 캐릭터 신발·바지 수정, 밤주먹 말풍선·대사, 숲의 발견 자동 이동 없음, 케이블카 안내판·버튼·촬영 오류, **나의 여행 사진첩(서버, 1인당 10장)과 우체통 앞에서만 넣는 새 엽서(사전 승인 없이 공개, 신고·사후 내림, 넣은 때부터 7일 전시)**. 사진첩 SQL `supabase/migrations/20261201090000_sanneomeosan_travel_album.sql` 은 로컬 시험만 하고 운영 실행은 기획자 승인 뒤)이고, 그 앞은 `prompts/18g_final_wrapup_and_submission.md`(18차 최종: 디자인 고도화 마무리, 최종 통합 검수, 제출자료. 2차 프로젝트의 마지막 지시)와 `prompts/18f_bed_fix_and_design_priority.md`(침대 겹침 수정 승인, 디자인 우선순위: 1순위 캐릭터·아이템·NPC, 2순위 남산타워와 야경, 3순위 네 공간), 그 앞의 `prompts/18_seoullo_entry_and_design.md`(18차: 서울로 진입 경험, 3D 디자인 고도화, 안정화)와 `prompts/18b_name_correction.md`(이름 정정: 날다람쥐 = 남산골 밤주먹, 운영자 = 후암동 불주먹)이고, 그 앞은 `prompts/17_final_integration.md`(17차 최종 통합: 날다람쥐 NPC, 도서관의 몰입, 케이블카 동선, 전망대 파노라마, 숲의 발견 분류 삭제), `prompts/16_trail_common_v1.md`(16차), `prompts/15_seoullo_followup.md`(15차), `prompts/14_missing_items.md`(14차)와 `prompts/13_trail_and_common_menu.md`(13차), 그 바탕은 `prompts/12_correction_v3.md`(정정본 v3), `prompts/11_correction_v2.md`, `prompts/10_final_integrated.md` 다. 서로 다르면 뒤의 것을 따른다. **14차는 서버 API·인증·데이터베이스·관리자·만료 정책·환경변수를 "절대 변경 금지"로 정했다. 17차는 "서버 변경은 먼저 보고"로 바꿨고, 기획자가 승인한 것은 숲의 발견의 분류 조건 완화와 'feedback'(의견) 종류 추가뿐이다(`docs/DECISIONS.md` A80, SQL은 기획자 실행 대기 C69). 의견은 어떤 경로로도 공개하지 않고(공개 조회 400, 데이터베이스가 승인을 막음), 확인 전에는 보낸 날부터 90일, 확인하면 확인한 때(데이터베이스 now(), 바꿀 수 없음)부터 7일 뒤 지운다. 보관 규칙은 SQL과 `src/server/retention.ts` 두 곳이 같아야 한다(점검이 대조한다, A85·A86·B208).** **18차: 17차 SQL은 기획자가 운영에 실행하고 읽기 전용으로 검증했다(C69 해결). 18차에는 서버와 데이터베이스를 바꾸지 않는다. 운영 배포는 별도 승인 뒤.**

작업 전에 읽을 것: `PRD.md`(요구사항), `docs/DECISIONS.md`(결정과 열린 질문), `docs/QA.md`(점검 상태).

## 역할

- 기획자(이채로운, 콘텐츠 마케터): 기획과 브랜드의 최종 결정권자. 개발자가 아니므로 보고는 쉬운 말로 한다.
- Claude Code: 기술 업무 전반을 위임받았다. 승인된 개발 범위 안에서는 개별 승인을 기다리지 않고 진행하고, 사소한 기술 판단은 스스로 내린 뒤 결정 기록에 남긴다.

## 승인 없이 하지 않는 것

유료 결제, 외부 서비스 권한 확대, 기존 프로젝트('위를 봐요') 변경, 개인정보 수집, 확정된 브랜드와 핵심 기획의 변경. 로그인·인증·권한 승인처럼 기획자가 직접 해야 하는 일만 요청한다.

## 반드시 지킬 것

1. **브랜드 문구를 고치지 않는다.** 확정 문장은 `src/lib/brand.ts` 와 `src/game/spaces/info.ts` 에 있다. 화면과 문서는 그것을 가져다 쓴다. 새 브랜드 카피를 지어내지 않는다. 로고는 기획자가 준 원본 파일만 쓴다(`src/lib/brandAssets.ts` 에 연결). 코드, 글꼴, 이모지, 생성 이미지로 로고를 흉내 내지 않는다. 확정 색: 산넘어산 #345443, 선넘어선 #B7A7D8, 서울로 #91C3E7, 아이보리 #F4F0E7. **이용자 화면에는 "서울로"라고 적고 한자 "路"를 쓰지 않는다**(10차). 받은 서울로 로고 그림에는 한자가 있어 새 원본이 올 때까지 글자로 대신한다.
2. **하지 않은 것을 했다고 말하지 않는다.** 산넘어산은 신고를 대신 접수하지 않고, 접수 여부를 확인하지 못한다. 신고는 선택이고 신고 여부는 자기 확인이다. 스탬프는 참여의 기록이지 그 지역에 다녀왔다는 인증이 아니다. 위치는 참여의 조건이 아니며 공인 인증도 아니다. 화면과 문서 어디에서도 그 이상으로 표현하지 않는다.
3. **가짜 데이터를 만들지 않는다.** 돌탑의 소원과 돌의 수는 기기에만 둔다(서버로 보내지 않는다). 다른 이용자의 자물쇠·후기·접속 현황, 확인하지 않은 장소 정보, 테스트 결과나 참여 수치를 지어내지 않는다. 임시 내용에는 "기획 검토용 샘플"이라고 적는다.
4. **가상 튜토리얼과 시연용 기능은 실제 참여와 분리한다.** 가상 발견으로는 아무것도 열리지 않는다. 지역 스탬프(일상에서의 발견)와 온라인 남산의 방문(네 공간을 다녀오면 열리는 남산 왕돈까스)도 서로 대신하지 못한다(2026-12-03부터 남산 스탬프의 머리 장식도 왕돈까스라 같은 장식이 두 길로 열리지만, 방문으로 스탬프·옷·눈 모양이 열리지는 않는다. 남산타워 장식은 없다, DECISIONS A96). 시연용 기록은 다른 저장 공간을 쓰고 화면에 시연용이라고 표시한다.
5. **블랙아웃은 시야의 재현이 아니다.** 도시의 보행 장벽을 상징한다. 눈이 없는 아바타는 모든 방문객의 디자인 언어이지 장애의 표시가 아니다. 흰지팡이와 안내견은 동반자다.
6. **개인 기록과 서울로의 사진·위치·스탬프는 기기에만 둔다.** (18차 후속: 순간 담기로 산넘어산 안에서 찍은 사진은 "나의 여행 사진첩에 보관하기"를 누를 때만 서버의 본인 사진첩으로 간다. 바깥 사진은 받지 않는다. 새 엽서는 이 규칙의 "관리자 승인 뒤 공개"의 예외다. `src/lib/album.ts`, `src/server/album.ts`) 사진과 위치는 기기 안에서 처리하고, 위치는 직접 적은 곳과 자치구 이름, 약 100m 단위 좌표만 저장한다. 서버(Supabase)로 가는 것은 함께 걷기(이름·옷차림·자리, 저장하지 않음)와 방문자가 동의하고 건넨 공동 콘텐츠뿐이다. 서울로의 미션 기록을 공동 콘텐츠로 내보내지 않는다. 날다람쥐는 이 기기에서만 움직이고 서버로 보내지 않는다. 공동 콘텐츠는 모두 관리자 승인 뒤 공개하고 건넨 때부터 7일 뒤 지운다(30일로 되돌리지 않는다). 브라우저는 표와 저장소에 직접 쓰지 않고 `src/app/api/travel/` 의 서버 경로만 쓴다. 서버 구조(`supabase/migrations/`)는 이미 적용된 이력이므로 다시 실행하거나 재설계하지 않는다. API 키와 비밀정보를 저장소에 넣지 않는다(`.env*` 는 깃에서 제외됨).
7. **실제 민원을 테스트로 접수하지 않는다.** 자동 테스트는 외부 채널 접속을 가로챈다.
8. **외부 자원을 쓰면 출처와 라이선스를 기록한다**(README의 "외부 자원" 표). 합성한 소리를 남산의 현장음이라고 하지 않는다.
9. 첫 화면에서 사회적 메시지를 앞세우지 않는다. 온라인 남산은 참여와 무관하게 누구나 자유롭게 쓴다.
10. **자동 테스트의 통과를 디자인이 반영되었다는 증거로 쓰지 않는다**(정정본). 화면을 바꾸면 PC 1440×900과 휴대전화 크기 390×844로 찍어 직접 열어 보고, 기능 점검과 눈으로 본 것을 따로 보고한다. 확정 문구는 코드가 아니라 화면에서 대조한다(`node scripts/copy-audit.mjs`).
11. **기획자가 승인한 배치·레이아웃의 변경을 "기존 공간 보존"을 이유로 생략하지 않는다.** 승인된 내용을 찾지 못했으면 지어내지 않고, 찾아본 곳과 함께 미해결로 보고한다. 숲의 관찰소는 13차에 들머리 안내판의 맞은편으로 옮겼다(`docs/DECISIONS.md` A49). AI가 정한 것(B 항목)을 기획자의 승인으로 적지 않는다.

## 기록 의무 (평가 자료)

작업 단위를 마칠 때마다 갱신한다.

- `docs/위임로그/이채로운.md`: 6칸 양식. 검증 칸에는 기획자가 실제로 한 행동만 적는다.
- `prompts/NN_이름.md`: 받은 지시 원문과, 이전 판에서 무엇이 왜 바뀌었는지.
- `docs/AI_WORKLOG.md`: AI 실수와 고친 방법. 숨기지 않는다.
- `docs/DECISIONS.md`: 스스로 내린 판단과 포기한 대안, 기획자 결정이 필요한 질문.
- `docs/QA.md`: 점검 항목과 결과. **자동 테스트(모바일 흉내 포함)와 실제 기기 테스트를 구분한다.**
- `docs/DESIGN_REVIEW.md`: 화면 캡처와 개선 제안.
- `docs/RESTORE_10v2.md`: 확정 문구의 대조표(코드와 화면)와 원문 복원의 결과. `docs/APPROVED_UI_RECONSTRUCTION.md`: 더보기·나의 여행자·야경 감상의 승인 내용과 화면의 대조.

## 코드 구조

```
src/app/                    화면 진입점, PWA 설정, 스타일(globals, features, seoullo)
src/components/             입장 화면, 장소 고르기, HUD, 조이스틱, 활동 패널, 날다람쥐와의 대화(SquirrelTalk), 대체 화면, 글로 둘러보기
src/game/core/              모든 공간이 함께 쓰는 3D 시스템(캐릭터 Avatar, 날다람쥐 Squirrel·squirrelState, 카메라, 입력, 함께 걷기)
src/game/spaces/            공간들: dullegil, library, cablecar, summit, beyond / info.ts(소개), registry.ts(등록)
src/features/escape/        남산탈출기(여덟 화면의 이야기, 동반자 선택), 튜토리얼 내용
src/features/seoullo/       서울로: 지역 고르기(SeoulloFlow), 미션 기록(RecordFlow), 사진, 스탬프 화면과 티켓(StampView, Ticket), 발급 기준(policy.ts), 공식 채널(channels.ts)
src/features/regions/       매거진: 지역, 장소, 기획전, 발자취
src/features/journey/       나의 서울로(스탬프북, 스탬프 티켓, 기록)
src/features/traveler/      나의 여행자(옷, 하트 색, 머리 장식)
src/features/shared/        공동 콘텐츠: 화면(SharedScreen), 서버 호출(api), 사진·소리 손보기(media), 녹음·재생(Sound), 3D 사물(props3d)
src/features/admin/         관리자 화면(/admin)
src/server/                 서버만 쓰는 코드: 비밀 키 연결, 사진·소리 검증, 등록·검수·삭제·만료 정리
src/app/api/travel/         공동 콘텐츠의 서버 경로
src/content/                콘텐츠 데이터(seoullo.json: 지역, 장소, 기획전, 편집 테마, 오리지널 화보), 서울 자치구 경계(seoul-districts.json)
public/brand/, public/photos/   기획자가 건넨 공식 로고와 직접 찍은 사진(전망대 원경, 화보). 다른 사진이나 생성 그림을 넣지 않는다
src/lib/                    브랜드 문구, 기기 저장(profile, journal: 스탬프와 예전 초대장의 이전, photoStore), 보상 규칙(traveler), 위치(geo), 타이머, 서버 연결(supabase), 공동 콘텐츠 규칙(travel)
tests/                      Playwright 자동 점검
scripts/                    화면 캡처(capture, shot, capture-together), 배포(deploy-committed.sh), 아이콘, 관리자 계정(admin-account), 서버 검증(verify-server)
supabase/migrations/        이미 적용된 서버 구조의 이력(다시 실행하지 않는다)
docs/, prompts/             기록
```

### 공간을 만드는 방법

`src/game/core/types.ts` 가 계약이다. 공간은 `defineSpace({ createWorld, Scene, environment, ambience, Overlay?, actions?, onLeave?, Tour? })` 를 내보낸다.

- `createWorld()` 의 `runtime`: 땅 높이(`heightAt`), 걸을 수 있는 범위(`constrain`), 충돌체, 상호작용 대상, 출발 지점, 점검용 출발 지점(`anchors`), 날다람쥐의 자리(`squirrel`, 기획자가 정해 준 공간에만 넣는다).
- 상호작용 종류: `seat`(앉기), `sign`(읽기), `activity`(자세 + 기준점 + 카메라 구도, 공간의 `Overlay` 가 `activity` 이름을 보고 화면을 띄움), `action`(공간이 등록한 함수 호출).
- 활동 중 화면은 `ActivityPanel` 안에 넣는다(풍경을 가리지 않게 구석에 작게, 접을 수 있음).
- 큰 화면(`Cover` 를 쓰는 화면)은 3D 공간 위에 창으로 뜬다. 새 화면으로 넘기는 흐름을 만들지 않는다.
- 글꼴은 `--display`(제목)와 `--body`(본문) 두 변수만 쓴다. 화면마다 다른 글꼴을 들이지 않는다. 제목과 강조는 서울알림체(14차 확정, 원본 파일을 고치지 않고 싣는다), 본문은 얇은 고딕이다. 모든 글자를 서울알림체로 바꾸지 않는다.
- `Tour` 는 글로 둘러보기에 들어간다. 3D 없이도 핵심 기능을 쓸 수 있게 한다.
- **18차: 서울로는 언제나 지역 고르기부터 연다(`useDepart`). 처음 온 여행자가 잠긴 동네를 열면 `features/escape/Prologue.tsx`(암전과 제한된 시야) → 검은 바탕의 이야기 → 초대 → 동반자 → 튜토리얼 → 고른 동네의 미션(`features/seoullo/mission.ts`, journal.destination). 하늘의 구름과 그림자의 부드러움·세기는 `EnvironmentPreset` 의 `clouds`·`shadowSoftness`·`shadowStrength`, 빛줄기와 떠다니는 꽃가루는 `game/core/Sunlight.tsx`, 잎 덩어리의 위아래 명암은 `enhanceFoliage` 의 `shade`.**
- 기록은 `src/lib/journal.ts` 에 저장한다. 새 저장소를 만들지 않는다.
- 공간 폴더에서 `registry.ts` 를 import 하지 않는다(순환 참조). 공간 소개는 `info.ts` 에서 가져온다.
- 캐릭터, 카메라, 입력, HUD는 공통 시스템이 붙인다. 공간에서 다시 만들지 않는다.
- **공통 메뉴(순간 담기, 장소 이동, 더보기)는 오른쪽 위, 공간별 메뉴(`src/game/spaces/quick.ts`)는 아래에 따로 둔다(13차).** 한 띠에 섞지 않는다. 둘레길의 아래 메뉴는 나의 돌탑, 명상하기, 숲의 발견(들머리 맞은편의 관찰소) 셋이다(15차). **18차 정정: 날다람쥐의 이름은 남산골 밤주먹(남산의 수호자, `BRAND.squirrel`), "후암동 불주먹"은 운영자의 표시용 닉네임(`BRAND.operator`, 의견 창과 관리자 화면에만). 둘을 섞지 않는다. 17차부터 날다람쥐는 처음 한 번만 튜토리얼로 다가오고(기기에 저장), 둘레길에서는 나의 돌탑 곁에 머문다. 대사는 `squirrelState.ts` 의 SQUIRREL_LINES(기획자 문구). 명상 중에는 자세가 고정된다(store 의 pinned). 자리 겹침은 함께 걷기 Presence 의 "차지한 자리"로 막는다(together.ts claimSeat). 도서관의 모든 의자는 `library/seats.ts`, "집중"이 아니라 "몰입".** 쉬어가기 버튼은 없고, 벤치와 평상은 다가가서 앉는다. **16차: 명상하기는 숲의 침대와 떨어져 지금 선 자리에서 세 자세(편하게 앉기·가부좌·무릎 감싸 안기)로 한다(그 자리에만 잠깐 있는 `meditate-here`). 숲의 침대는 하늘·나무·눈 감기·사진의 독립 휴식이고 기록이 없다.** 명상과 순간 담기의 촬영 모드는 몰입 상태(`immersive`)로 위아래 메뉴를 거둔다.

### 구현 원칙

- 모델 파일 없이 기본 도형과 코드로 만든다. 반복되는 모양은 `buildInstanced()`.
- 3인칭 카메라에는 벽 충돌이 없다. 카메라를 가릴 수 있는 것에는 `enhanceFoliage()` 를 적용하고, 실내는 안쪽만 보이는 단면 벽을 쓴다.
- 매 프레임 바뀌는 값은 React 상태에 넣지 않는다(`input.ts`, `store.ts` 의 `live`).
- 키보드는 자판 위치(`e.code`)로 읽는다. 한글 입력 상태에서도 동작해야 한다.
- 화면 글귀는 방문자의 말로, 버튼 이름은 누르면 일어나는 일로 쓴다. 오류 안내는 무엇이 문제이고 무엇을 할 수 있는지 말한다.
- 주석은 한글로, 왜 그렇게 했는지를 적는다.

## 명령어

| 명령 | 용도 |
|---|---|
| `npm run dev` | 로컬 서버 (http://localhost:3000) |
| `npm run typecheck`, `npm run lint`, `npm run build` | 검사와 빌드 |
| `npm run test:e2e` | 자동 점검 전체 (설치된 Chrome 사용). **18차: 자동화 브라우저는 앱의 연결 코드에서 운영 Supabase 접속이 막혀 있다(`src/lib/supabase.ts`, `src/lib/loopback.ts`). 서버를 쓰는 점검(함께 걷기·두 여행자·공동 콘텐츠)은 `E2E_SERVER_ENV=<시험용 환경 파일>` 을 지정했을 때만 돌고, 그 파일의 Supabase 주소가 이 컴퓨터 안(localhost)이어야 한다. 그때 앱을 시험용 값으로 3100번에 따로 띄운다. 화면만 보는 점검은 `?server=mock`(서버 없이, 응답은 점검이 끼워 줌)** |
| `npm run capture` | 대표 화면을 `docs/screenshots/` 에 저장. 인자 없이 돌리면 폴더의 그림을 모두 지우고 다시 찍으므로(다른 도구로 찍은 9차의 캡처까지 지워진다), 전체를 다시 찍을 때는 `node scripts/capture.mjs "-"`, 일부만은 `node scripts/capture.mjs <이름의 일부>` |
| `node scripts/copy-audit.mjs` | 확정 문구(`scripts/confirmed-copy.json`)가 화면에 글자 그대로 보이는지 대조. 결과는 `docs/screenshots/work/copy-audit.json` |
| `node scripts/shot.mjs "<옵션>" <이름> [--phone] [--do "..."] [--sample-locks 개수]` | 한 장면만 찍기(`docs/screenshots/work/`). `--sample-locks` 는 서버 응답을 "기획 검토용 샘플" 자물쇠로 바꿔 끼워 난간의 모습을 본다(실제 서버에는 보내지 않음) |
| `bash scripts/deploy-committed.sh` | **커밋된 상태만** 운영 주소로 배포 |
| `node scripts/verify-server.mjs --env <시험용 환경 파일> [앱 주소, 기본 http://localhost:3100]` | 공동 콘텐츠 서버 검증 87건(권한, 등록, 검수, 삭제, 7일 만료 정리, 의견의 보관·비공개). **운영과 분리된 시험용 Supabase에서만 돌린다: 환경 파일의 Supabase 주소와 앱 주소가 모두 이 컴퓨터 안이어야 하고, .env.local 은 거절, 우회 옵션 없음(18차).** `capture-shared.mjs`·`capture-together.mjs` 도 같은 `--env` 를 받는다(공동 콘텐츠 캡처는 시험용 관리자 E2E_ADMIN_EMAIL·E2E_ADMIN_PASSWORD 를 그 파일에). 로컬 Supabase(Docker)를 띄우는 순서는 `docs/QA.md` 의 "17차 격리 환경 시험" |
| `node scripts/verify-sql-local.mjs` | 실행 전 SQL을 메모리 안의 시험용 PostgreSQL(PGlite)에서 검증(기존 마이그레이션 3개 → 예전 판 게시물 → 새 SQL 두 번). PGlite 는 임시로 `npm install --no-save --save-exact @electric-sql/pglite@0.5.16` 로 설치하고 끝나면 지운다 |
| `node scripts/admin-account.mjs` | 관리자 계정 만들기·비밀번호 새로 정하기(`.admin-login.txt` 에 기록, 깃 제외) |

점검용 주소 옵션: `?space=dullegil|library|cablecar|summit|beyond`, `?spawn=<이름>`, `?open=escape|seoullo|journey`(18차: escape 는 암전과 제한된 시야부터, `?open=escape:story|invite|companion|ready` 는 그 단계부터), `?view=text`, `?webgl=off`, `?quality=high|low`, `?demo=1`(시연용 저장 공간), `?squirrel=home`(날다람쥐가 먼저 다가오지 않고 제자리에만 있음. 다른 것을 찍거나 점검할 때), `?peek=오른쪽,위,앞`(앉거나 누운 동안, 그리고 바닥 명상 자세에서 카메라를 그 자리로 옮겨 자세를 바깥에서 봄), `?server=on`(자동 점검 브라우저도 실제 서버에 접속. 붙이지 않으면 자동 점검은 서버에 접속하지 않는다), `?open=shared:forest|bookmark|lock|postcard`(공동 콘텐츠 화면을 바로 엶), `?open=seoullo:region:huam|place:<장소>|exhibition:<기획전>|essay:namsan-today`(매거진의 한 화면을 바로 엶), `?open=traveler`. 케이블카와 숲의 침대(나무 바라보기의 계절): `?season=spring|summer|autumn|winter`. 케이블카 전용: `?ride=fast`(이동을 10초쯤으로), `?spawn=board|upper|upperboard|bench|sign|uppersign|postbox|rail`(17차: uppersign 은 아래 승강장으로 옮긴 계절 게시판, postbox 는 산 위의 우체통, rail 은 추억이 걸리는 난간). 점검용 `node scripts/shot.mjs` 의 동작에 `visit:자리 이름`(그 자리에 앉기)이 있다. 둘레길: `?spawn=watch`(숲의 관찰소 앞), `?spawn=squirrel`(남산골 밤주먹이 있는 나의 돌탑 곁, 17차), `?spawn=rest`(평상), `?spawn=cairn`(돌탑), `?spawn=bed`(숲의 침대), `?spawn=bird|stump|flowers`(숲길의 작은 발견).

## 작업을 마쳤다고 말하기 전에

타입 검사, 규칙 검사, 빌드, 자동 점검을 돌리고, 화면이 바뀌었으면 캡처해서 직접 본다. 돌리지 못한 것은 못 했다고 보고한다. 배포는 커밋한 뒤 `deploy-committed.sh` 로만 한다(작업 중인 파일을 올리면 빌드가 깨진다). **10차의 운영 배포는 기획자의 최종 확인 뒤에만 한다.**
