# 5차 진행 기록 (체크포인트)

**현재 상태: 18차 후속(`prompts/18h_followup_integration.md`)까지 로컬에서 마치고 커밋·GitHub 반영(운영 배포 없음, 운영은 9차). 더보기 "남산 너머"와 지역 캐러셀, 확정 프롤로그 3단계, 신발·반바지·명상 가시성, 밤주먹 말풍선·대사, 숲의 발견 제자리 열기, 케이블카 안내판·단추·타는 중 순간 담기, 나의 여행 사진첩(1인당 10장, 데이터베이스가 셈)과 우체통 앞에서만 넣는 엽서, 마감에서 C98(사진 에세이 '남산의 오늘'은 남산 지역 페이지에서) 복구. 타입·규칙 검사와 빌드 통과, 자동 점검 217건 중 208건 통과·1건 실패(이름이 바뀐 메뉴를 예전 이름으로 찾던 점검, 고친 뒤 그 1건 통과)·8건 건너뜀, 서버 점검 8건 통과, 서버 검증 사진첩 69건·공동 콘텐츠 88건 통과(모두 이 컴퓨터 안의 시험용 Supabase). 관리자 '새 엽서' 탭 캡처는 못 했다(스크립트는 고쳐 둠). 사진첩 SQL 은 이 컴퓨터 안의 시험용 Supabase 에서만 실행했다(운영 실행은 C95, 승인 전이라 운영에서는 사진첩이 쉰다). 실제 휴대전화 검수는 하지 않았다. 운영의 익명 계정 7개는 그대로다.**

**다음 작업: 기획자가 미확정 C93(엽서 전시 7일)·C100(프롤로그 뒤 순서)·C101(타는 곳 판)·C102(안내견 비율)·C104(밤주먹 새 대사)와 남은 C 항목을 정함 → 실제 휴대전화 검수(`docs/DEVICE_TEST.md` 18-19~18-25, 시험용 서버로) → 사진첩 SQL 운영 실행 승인(C95) → 배포 승인 뒤 `bash scripts/deploy-committed.sh`(SQL 을 먼저 실행해야 사진첩이 열린다).**

기준 지시는 `prompts/18_seoullo_entry_and_design.md`(18차)와 `prompts/18b_name_correction.md`다. 저장소에는 같은 방향의 `prompts/18_seoullo_region_expansion.md`("18차 수정 확정본", 다른 계정이 20:36·20:51에 올림)도 있다. 그 문서가 "검수 후 확정"으로 남긴 것(지역 카드의 세부 문구와 준비 중 표시, 이야기를 본 여행자의 재진입, 구체적 배치·모델 변경)은 AI가 정한 B 항목으로 두고 기획자의 확인을 기다린다(C81~C87). 그 바탕은 17차, 16차, 15차, 14차, 13차, v3, v2, 10차이고, 서로 다르면 뒤의 것을 따른다.

## 18차 후속: 기획자가 실제 화면을 보며 확정한 수정과 사진첩·우체통 개편 (2026-12-01)

지시: `prompts/18h_followup_integration.md`. 결과: 결정 `docs/DECISIONS.md` A95·B233~, 화면 `docs/DESIGN_REVIEW.md` 18절과 `docs/screenshots/18h/`, 검수 `docs/QA.md` 27절.

| 할 일 | 한 일 | 주요 파일 |
|---|---|---|
| 더보기와 지역 고르기(1~3) | 더보기의 "서울로" → "남산 너머"(설명 "더 넓은 서울 이야기"), 안의 브랜드 이름 "남산 너머의 서울로"는 그대로. 입장권 카드를 작게(약 44% 줄임), 가로 캐러셀(PC 이전·다음 단추와 화살표 키, 휴대전화 밀기와 한 장씩 멈춤, 다음 카드가 조금 보임). "서울로 매거진" 독립 항목 뺌(데이터는 그대로) | `lib/brand.ts`, `components/Hud.tsx`, `features/seoullo/SeoulloFlow.tsx`, `app/seoullo.css` |
| 프롤로그(4·5) | 기획자 원고 3단계를 글자 그대로. 메인 버튼 → 기존 이야기 9장면(문장 모두 그대로) → 초대 → 동반자 → 튜토리얼 → 미션. 보조 링크는 둘레길로. '남산탈출기' 이름과 "우리가 넘어야 할 산은 남산이 아니었습니다."를 화면에서 뺌(다시 보기는 "남산 이야기") | `features/escape/Prologue.tsx`, `EscapeFlow.tsx`, `labels.ts`, `game/core/ambience.ts` |
| 여행자(6·7) | 신발이 흙에 잠기던 원인(흙길 띠가 지형보다 5~8.5cm 위)을 찾아 발이 실제 표면에 서게. 반바지 끈 제거, 신발을 반바지 색 계열로. 얼굴·비율은 그대로 | `game/core/avatar/body.ts`, `Avatar.tsx`, `Player.tsx`, `dullegil/world.ts` |
| 명상 가시성(8) | 나무를 지우지 않고, 몸이 가려지지 않는 카메라 자리를 고르고 카메라와 여행자 사이의 잎만 비치게 | `game/core/FollowCamera.tsx`, `instancing.ts` |
| 밤주먹(10~12) | 말풍선을 화면 크기 고정으로 작게(PC 글자 약 24 → 16px), 대화 창도 작게. 대사를 "하찮고 정의로운" 말투로(조건·이어지는 일은 그대로, 전후 표 QA 27절). NPC 이름과 운영자 이름은 섞지 않음 | `game/core/npc/bubble.ts`, `squirrelState.ts`, `components/SquirrelTalk.tsx`, `app/play.css` |
| 숲의 발견(13) | 아래 메뉴를 눌러도 여행자가 움직이지 않고 지금 자리에서 화면이 열림 | `game/spaces/quick.ts` |
| 케이블카 안내판·단추(14·15) | "계절을 건너는 길" 판을 예전 "타는 곳" 자리로, "타는 곳"은 타는 문 오른쪽. 조금 빨리·이동 건너뛰기·안에서 보기를 한 줄로 | `cablecar/world.ts`, `Overlay.tsx`, `styles.css` |
| 케이블카 순간 담기(16) | 안에서 보기의 1인칭이 여행자를 숨겨 빈 객차가 찍히던 것과, 도착 7초 뒤 자동 하차가 촬영 중에도 일어나던 것을 고침. 촬영 모드에서는 객차 안 모서리 구도 | `cablecar/ride.ts`, `Cabins.tsx`, `core/store.ts`, `components/Snapshot.tsx` |
| 순간 담기 결과(19) | 나의 여행 사진첩에 보관하기 · 공유하기 · 사진 저장(누를 때만) · 다시 담기. 가득 차면 기획자 문구와 그 자리의 삭제 | `components/Snapshot.tsx` |
| 사진첩(20·21) | 서버의 본인 사진첩, 1인당 10장(데이터베이스가 셈, 동시 요청 포함), 자동 삭제 없음, 사진 삭제, 엽서 공개 취소 | `lib/album.ts`, `server/album.ts`, `app/api/travel/album/`, `features/album/AlbumScreen.tsx`, SQL `supabase/migrations/20261201090000_sanneomeosan_travel_album.sql`(운영 미실행) |
| 우체통(22·23) | 우체통 앞에서만 사진 고르기 → 메시지·닉네임 → 미리보기 → 넣기(여행자가 엽서를 넣는 장면) → 공개 전시. 사전 승인 없음, 신고·운영자의 내림·작성자 공개 취소. 예전 실물 사진 올리기는 닫음(예전 게시물은 그대로) | `features/album/PostcardCompose.tsx`, `postbox.ts`, `features/shared/SharedScreen.tsx`, `props3d.tsx`, `cablecar/index.tsx`, `features/admin/AdminScreen.tsx`, `server/travel.ts` |
| 남산의 오늘(마감, C98) | 지역 고르기의 매거진 항목을 빼며 사라진 사진 에세이의 들어가는 길을 남산 지역 페이지의 장소 차례 뒤에 되살림(예전 화보 카드와 같은 모양·문구, 돌아가면 남산 페이지로) | `features/seoullo/SeoulloFlow.tsx`, `features/regions/Magazine.tsx`, `tests/seoullo.spec.ts` |
| 망원경(25) | 공식 누리집을 다시 살핌: 파노라마 사진·360도 보기 없음. 공식 전망대 페이지(360° 파노라마 절) 연결 유지 | `summit/Panorama.tsx`(주석) |
| 서버 검증 | 사진첩 69건(새 `scripts/verify-album.mjs`), 기존 88건, 모두 이 컴퓨터 안의 시험용 Supabase | `scripts/verify-album.mjs`, `scripts/verify-server.mjs`, `tests/server-helpers.ts` |

## 18차 최종: 디자인 고도화 마무리, 최종 통합 검수, 제출자료 (2026-12-01)

지시: `prompts/18f_bed_fix_and_design_priority.md`(침대 겹침 수정 승인, 디자인 우선순위), `prompts/18g_final_wrapup_and_submission.md`(마무리). 결과: 디자인 `docs/DESIGN_REVIEW.md` 17절, 검수 `docs/QA.md` 25·26절, 제출자료 `docs/SUBMISSION.md`.

| 할 일 | 한 일 | 주요 파일 | 커밋 |
|---|---|---|---|
| 침대 겹침 | 원인: 알려진 남의 자리를 다시 고를 수 있었고 1.5초 동시 규칙이 먼저 누운 사람을 밀어냄 + 확인을 기다리는 동안 충돌체에 밀려 위치가 어긋남. 알려진 자리는 고르지 않게, 자리로는 확인 뒤에 옮기게 | `game/core/store.ts`, `game/core/together.ts`, `tests/together16.spec.ts`, `tests/sixteen.spec.ts` | 7ca1578, 0516519 |
| 1순위 NPC | 남산골 밤주먹(외형·표정·몸짓·말풍선), 안내견 | `game/core/Squirrel.tsx`, `GuideDog.tsx`, `game/core/npc/` | 2982565 |
| 1순위 여행자 | 몸·옷·신발·표정·걸음과 동작, 머리 장식, 손에 드는 것, 흰지팡이, 나의 여행자 미리보기 | `game/core/Avatar.tsx`, `game/core/avatar/`, `features/traveler/TravelerPanel.tsx` | 4bb055b |
| 1순위 작은 새·돌탑 | 작은 새, 돌탑의 돌, 그루터기, 들꽃, 나는 새 | `dullegil/Finds.tsx`, `dullegil/finds/`, `dullegil/Backdrop.tsx`, `dullegil/Props.tsx` | 4bb055b |
| 2순위 | 남산타워와 야간 조명, 원경의 능선과 불빛, 광장(포석·가로등·난간·자물쇠·벤치·망원경·팔각정) | `summit/Tower.tsx`, `City.tsx`, `Plaza.tsx`, `Locks.tsx`, `summit/*.ts` | deaf40d |
| 3순위 | 도서관(책장·책·책상·의자), 케이블카 객차, 승강장과 철탑, 둘레길의 나무·시설·숲의 침대. 잎은 카메라와 여행자 사이에 들 때만 비침 | `library/models.ts`, `cablecar/cabinModel.ts`, `cablecar/station/`, `core/trees.ts`, `dullegil/models/`, `core/instancing.ts`, `core/FollowCamera.tsx` | 5809f2b, 4bb055b, da57030 |
| 최종 검수·제출 | 자동 점검 전체, 서버 점검과 서버 검증(시험용 Supabase), 문구 대조, 최종 화면 32장, 제출자료 원고와 슬라이드 22장 | `docs/QA.md` 26절, `docs/screenshots/18-final/`, `docs/SUBMISSION.md` | 마지막 커밋 |

## 18차: 서울로 진입 경험 · 3D 디자인 고도화 · 안정화 (2026-11-30, 진행 중)

| 지시서의 절 | 한 일 | 주요 파일 |
|---|---|---|
| 정정 | 날다람쥐 이름 "남산골 밤주먹", 운영자 닉네임 "후암동 불주먹"(의견 창과 관리자 화면에만). 두 이름은 `lib/brand.ts` 의 `BRAND.squirrel`, `BRAND.operator` 에 나눠 둠. 튜토리얼 저장 열쇠와 서버는 그대로 | `lib/brand.ts`, `game/core/squirrelState.ts`, `components/SquirrelTalk.tsx`, `lib/travel.ts`, `features/admin/AdminScreen.tsx` |
| 2 지역 고르기 | "남산 너머의 서울로"는 언제나 지역 고르기부터. 지역 카드를 입장권 모양으로(잠김·도장·준비 중). 을지로·북촌은 준비 중으로만. 여행 방법 네 걸음과 "남산탈출기 다시 보기"는 이야기를 본 뒤에만 | `components/EntryScreen.tsx`, `features/seoullo/SeoulloFlow.tsx`, `content/seoullo.json`, `features/regions/content.ts`, `app/seoullo.css` |
| 3 프롤로그 | 잠긴 동네를 처음 열면 암전 → 남산 사진 한 장 위의 작은 원형 시야 → 독백 두 줄 → 검은 바탕의 이야기(아홉 장면) → 초대 → 동반자. 건너뛰기·이전·화살표 키·움직임 감소 | `features/escape/Prologue.tsx`(새), `features/escape/EscapeFlow.tsx`, `lib/brand.ts` |
| 4 튜토리얼 연결 | 고른 동네(journal.destination)를 끝까지 기억. 튜토리얼 뒤 "(동네) 미션 시작하기"로 바로 | `features/seoullo/mission.ts`(새), `game/spaces/beyond/index.tsx` |
| 6 망원경 | 기획자의 야경 사진을 떼고 N서울타워 공식 누리집의 전망대 안내로만 연결(공식 파노라마 사진은 찾지 못함) | `game/spaces/summit/Panorama.tsx`, `game/spaces/summit/content.ts` |
| 5 디자인 1단계(공통) | 하늘의 구름(셰이더), 그림자를 부드럽고 옅게(공간마다 값), 잎 덩어리의 위아래 명암 | `game/core/Atmosphere.tsx`, `game/core/types.ts`, `game/core/instancing.ts`, 공간마다 `index.tsx`·`seasons.ts` |
| 5-3 둘레길 | 땅의 부드러운 명암과 섞인 색(위치·높이·난수 순서 그대로), 조금 따뜻한 볕, 숲길의 빛줄기 아홉과 꽃가루 | `dullegil/world.ts`, `dullegil/index.tsx`, `game/core/Sunlight.tsx`(새) |
| 5-4 도서관 | 창마다 비쳐 드는 빛줄기, 창밖 나무의 명암, 하늘의 구름 | `library/index.tsx`, `library/Outside.tsx` |
| 5-5·5-6 전망대·케이블카 | 빛 웅덩이를 조금 따뜻하게, 그림자, 나무의 명암, 케이블카 하늘의 구름 | `summit/Plaza.tsx`, `summit/index.tsx`, `cablecar/Landscape.tsx`, `cablecar/seasons.ts` |
| 5-7 캐릭터 | 남산골 밤주먹: 숲을 지키는 이야기 동안 두 주먹, 꼬리의 살랑임과 튕김. 여행자: 책장 넘김과 고개, 명상의 깊은 숨 | `game/core/Squirrel.tsx`, `game/core/Avatar.tsx` |

캡처와 전후 비교는 `docs/DESIGN_REVIEW.md` 16절과 `docs/screenshots/18/`. 하지 못한 것: 건축물·시설물의 다시 빚기, 수종별 나무 실루엣, 케이블카 객차 내부와 출발·도착 연출, UI 전면 개편(C87).

## 17차: 최종 통합 작업지시문 (2026-11-30)

| 지시서의 절 | 한 일 | 주요 파일 |
|---|---|---|
| 1 진입 화면 | 소개 세 문장을 같은 간격으로. 선넘어선 소개 문구를 한 줄·작게·얇게 | `components/EntryScreen.tsx`, `components/TeamStory.tsx`, `app/play.css` |
| 2 티셔츠·닉네임 | 앞면 지역 문구, 뒷면 닉네임(같은 크기). 8자 제한과 글자 수(5/8), 예전 10자 이름 보존 | `game/core/Avatar.tsx`, `components/NicknameField.tsx`(새), `lib/profile.ts`, `game/core/store.ts`, `game/core/together.ts`, `features/traveler/TravelerPanel.tsx` |
| 3 벤치 방향 | 남산을 마주 보던 숲길 벤치를 반 바퀴 | `dullegil/world.ts`, `dullegil/content.ts` |
| 4 겨울 나무 | 11~2월 겨울, 샘플 표시 삭제, 자생·식재 표시, 출처 확인 | `dullegil/trees.ts`, `dullegil/BedRest.tsx` |
| 5 명상 | 정면 3/4 구도, 하나의 명상 상태(자세 고정·화면·구도·이동), 평평한 곳 찾기, 자세 조정 | `dullegil/Meditation.tsx`, `dullegil/meditate.ts`, `game/core/store.ts`, `game/core/Player.tsx`, `game/core/FollowCamera.tsx`, `game/core/Avatar.tsx` |
| 6 숲의 발견 | 분류·장소 없이 등록, 분류 걸러보기 삭제, 데이터베이스 조건 SQL(실행 대기) | `features/shared/SharedScreen.tsx`, `server/travel.ts`, `lib/travel.ts`, `dullegil/BedRest.tsx`, `supabase/migrations/20261130120000_…sql`(새) |
| 7 숲의 침대 | 다섯 개. 자리 차지하기(Presence)로 거의 동시 선택 막기, 접속 종료 시 해제 | `dullegil/world.ts`, `game/core/together.ts`, `game/core/store.ts` |
| 8 후암동불주먹 | 이름·별칭, 튜토리얼 한 번(기기에 저장), 돌탑 곁 상주, 말 걸기·숲을 지키는 이야기·의견 전달하기, 상황별 대사 | `game/core/squirrelState.ts`, `game/core/Squirrel.tsx`, `components/SquirrelTalk.tsx`, `dullegil/world.ts`, `summit/world.ts`, `features/admin/AdminScreen.tsx` |
| 9 돌탑 대사 | 열 개, 바로 앞의 말 반복 없음 | `dullegil/content.ts`, `game/core/store.ts`, `game/core/types.ts` |
| 10 도서관 | 의자 34개, 머리 위 착석·몰입 시간, 몰입 상태 공유, 필기 모습, "몰입" | `library/seats.ts`(새), `library/SeatNotes.tsx`(새), `library/world.ts`, `library/StudyPanel.tsx`, `library/content.ts`, `library/study.ts`, `game/spaces/quick.ts` |
| 11 케이블카 | 겨울 기본, 게시판·우체통 자리 바꿈, 추억이 걸리는 난간, 이동 건너뛰기, 안내판 문구, 사진 확인 다섯 | `cablecar/MemoryRail.tsx`(새), `cablecar/world.ts`, `cablecar/Stations.tsx`, `cablecar/Overlay.tsx`, `cablecar/state.ts`, `cablecar/ride.ts`, `cablecar/seasons.ts`, `cablecar/content.ts` |
| 12 전망대 | 말 걸기 거리, 앉기 메뉴 삭제, 서울 파노라마, 자물쇠 자리 확대, 공개 대기 표시 | `summit/Panorama.tsx`(새), `summit/world.ts`, `summit/LockPanel.tsx`, `summit/publicLocks.ts`, `summit/content.ts`, `summit/index.tsx` |

## 16차: 통합 작업지시문 1차분 (2026-11-30)

| 지시서의 절 | 한 일 | 주요 파일 |
|---|---|---|
| 1 첫 화면 | 장소 카드의 날짜를 뺌(그림과 이름만). 서울로 카드 아래 "아직 만나지 못한 서울 이야기". 새 철학 후보 문장은 어디에도 넣지 않음 | `components/PlacePicker.tsx`, `lib/brand.ts`, `app/play.css` |
| 2 공통 시각 | 네 공간 왼쪽 위의 "오전, 비우다"를 "11월 30일 월요일 · 14:30"(24시간제, 분이 바뀔 때마다, 자정에 날짜도)으로. 3D 조명은 그대로 | `lib/clock.ts`, `components/Hud.tsx`, `app/play.css` |
| 3 선넘어선 이야기 | 소개 문구를 두 줄의 머리글로, 아래 얇은 선, 본문은 얇은 고딕 | `components/TeamStory.tsx`, `app/play.css`, `app/layout.tsx`(본문 글꼴의 300·500 굵기) |
| 4 티셔츠 | 앞가슴에 이름(작게), 등에 I ♥ 지역(크게). 꾸미기·걷기·다른 여행자·사진 모두 같은 곳을 씀 | `game/core/Avatar.tsx`, `features/traveler/TravelerPanel.tsx` |
| 5 지역 도장 | 받은 지역 카드에 스탬프 티켓과 같은 작은 도장과 읽어 주는 글 | `features/seoullo/SeoulloFlow.tsx`, `app/seoullo.css` |
| 6 순간 담기 | 고르기 → 전용 촬영 모드(위아래 메뉴를 거두고 구도 보조선·촬영 버튼) → 엽서(장소·날짜·로고) → 다시 담기·사진 저장·공유하기. 끝나면 그 자리 그대로. 서버로 보내지 않음 | `components/Snapshot.tsx`, `components/Hud.tsx`, `app/play.css` |
| 7 나의 돌탑 | 확정 문구, 여러 줄 소원(200자), 적는 동안 걷지 않음, 접힌 창의 검은 상자(초점 테두리) 수정 | `dullegil/Cairn.tsx`, `components/ActivityPanel.tsx`, `game/core/InputBridge.tsx`, `lib/profile.ts` |
| 8 날다람쥐 | 돌탑 창이 뜨면 곁으로 와 머물고, 돌마다 끄덕이며 말풍선(겹치지 않음), 떠나면 돌아감. 말풍선은 두 줄, 휴대전화에서 크게 | `game/core/Squirrel.tsx`, `game/core/squirrelState.ts`, `game/core/store.ts` |
| 9 숲의 관찰소 | 제목·핵심 문장·소개, 발견 둘러보기/남기기, 분류 일곱(전체 고르기), 발견 이야기, 발견한 여행자, 접은 사진 등록 안내와 동의. 3D 판의 둘째 줄도 바꿈 | `features/shared/SharedScreen.tsx`, `lib/travel.ts`, `features/shared/props3d.tsx`, `app/shared.css` |
| 10 자유 명상 | 숲의 침대와 떼어 냄. 지금 자리에서 세 자세(바닥에 앉기 어려운 자리는 선 채로), 시간 넷, 숲의 소리, 몰입 화면, 마무리 인사(더 머물기·일어나기). 고른 자세는 기기에 저장, 함께 걷기에 자세 전달 | `dullegil/Meditation.tsx`, `dullegil/meditate.ts`, `game/core/store.ts`, `game/core/Player.tsx`, `game/core/Avatar.tsx`, `game/core/together.ts`, `game/core/RemoteTravelers.tsx`, `game/core/types.ts`, `game/spaces/quick.ts` |
| 11~15 숲의 침대 | 하늘 바라보기(서울의 일출·일몰·노을 시간, 시간대 문구, 올려다보는 구도), 나무 바라보기(지금 계절 넷), 눈 감고 쉬기, 누워서 만나는 숲(승인된 사진 한 장씩). 기록·타이머 없음 | `dullegil/BedRest.tsx`, `dullegil/trees.ts`, `lib/sun.ts`, `game/core/FollowCamera.tsx` |
| 16 다중 접속 | 다른 여행자가 앉거나 누운 자리에는 겹쳐 앉지 않음(함께 걷기로 받는 자리만 봄, 예약 없음) | `game/core/store.ts` |
| 17 잔여 상태 | 돌탑을 떠나면 말풍선과 읽어 주는 글도 지움. "할 수 있습니다"를 붙이지 않음 | `components/Hud.tsx`, `game/core/types.ts`, `dullegil/content.ts` |

검증: 타입·규칙 검사와 빌드 통과. 전체 자동 점검 177건(18개 파일, PC와 휴대전화 크기)을 한 번에 돌려 171건 통과, 6건 실패. 실패 6건은 모두 실행 도중에 줄바꿈 앞의 띄어쓰기를 고쳐 예전 코드와 새 코드가 섞인 것이라, 그 세 파일(51건)을 다시 돌려 모두 통과. 그 뒤 휴대전화의 돌탑 창을 줄이고 돌탑 점검 9건을 다시 통과. 16차의 새 점검은 `tests/sixteen.spec.ts`. 확정 문구의 화면 대조: 화면 70곳에서 334개 가운데 295개를 봄. 16차에 받은 문구 66개는 모두 화면에서 확인. 보지 못한 39개는 15차까지의 38개와, 16차에 바뀐 관찰소 소개의 옛 둘째 문장 1개. 서버 검증: 57건 모두 통과(새 분류 곤충·하늘·그 밖의 발견 3건을 더함. 로컬 서버가 실제 서버에 붙어서. 만든 시험 계정과 게시물은 끝나고 지움). 두 브라우저 세션: `tests/together16.spec.ts` 1건 통과. 실제 실시간 연결에 익명 여행자 둘이 접속해, 가부좌·무릎 감싸 안기가 상대 화면에 같은 자세로 오고, 남이 누운 침대는 거절되고 빈 침대로 가며, 사진 화보를 보는 동안 누운 자세가 유지되고, 한 명이 떠나면 그 침대가 풀리는 것을 확인. 두 사람이 거의 동시에 같은 자리를 고르는 경우와 명상 중인 여행자 곁을 지나가는 모습은 점검하지 않았다(C68). 사람이 두 기기로 직접 해 보지는 않았다. 서버 코드·데이터베이스·관리자·만료 정책은 바꾸지 않았다(서버 검증 스크립트에 새 분류의 점검 3건만 더함). 실제 휴대전화는 미실시.

## 15차: 서울로 후속 통합 (2026-11-30)

| 지시서의 절 | 한 일 | 주요 파일 |
|---|---|---|
| 1 첫 화면 | 입장 제목을 작게 한 줄로, 소개문의 마지막 문장을 따로, 장소 카드는 그림·이름·오늘 날짜만, 서울로 카드에 브랜드 철학 문장, "다른 이름 받기"를 작게, 글꼴 출처를 오른쪽으로 | `components/EntryScreen.tsx`, `components/PlacePicker.tsx`, `lib/brand.ts`, `app/play.css` |
| 2 선넘어선 이야기 | 첫 줄을 "…만드는 창작집단"으로, 굵은 글씨를 풀고 작고 얇게 | `components/TeamStory.tsx`, `app/play.css` |
| 3 나의 여행자 | 제목과 문구 정리, **티셔츠 뒷면에 여행자 이름**(이름과 실시간 연동, 길면 작아짐) | `features/traveler/TravelerPanel.tsx`, `game/core/Avatar.tsx`, `lib/traveler.ts` |
| 4 더보기 | 셋째 문을 "서울로 / 남산 너머의 서울 이야기"로, "나의 서울로"를 "나의 여정"으로 | `components/Hud.tsx`, `lib/brand.ts` |
| 5 서울로 화면 | 이용 방법 네 걸음, 두 지역, 매거진 둘만. 준비 중인 지역·선언·제작 분류·발견 연습·캠페인 문구를 뺌 | `features/seoullo/SeoulloFlow.tsx` |
| 6 나의 여정 | 구역 이름과 빈 상태의 안내, 남산에서의 기록을 활동 이름으로, 저장 안내와 삭제 버튼 | `features/journey/Journey.tsx` |
| 7·8 둘레길과 돌탑 | 아래 메뉴를 나의 돌탑·명상하기·숲의 발견으로. 소원 적기, 허물고 새로 올리기, 날다람쥐의 말풍선 | `game/spaces/quick.ts`, `dullegil/Cairn.tsx`, `dullegil/world.ts`, `game/core/Squirrel.tsx`, `game/core/squirrelState.ts`, `game/core/store.ts`, `lib/profile.ts`, `lib/journal.ts` |
| 9 숲의 발견 | 화면은 13차 그대로. 서버의 검증에 "사진 필수" 한 줄을 넣음 | `server/travel.ts`, `scripts/verify-server.mjs` |
| 10 안내판 | 두 판을 같은 해상도와 글꼴로(관찰소 판의 늘어난 그림 비율을 바로잡음) | `features/shared/props3d.tsx`, `dullegil/Props.tsx` |

검증: 타입·규칙 검사와 빌드 통과. 전체 자동 점검 150건 모두 통과(16개 파일, PC 108건과 휴대전화 크기 42건). 처음 한 번에 돌린 실행은 뒤에서 돌던 브라우저가 멈춰 중간에 끊겼고, 그때까지 실패한 4건(예전 문구와 준비 중인 지역을 보던 점검)을 고친 뒤 파일을 나눠 다시 돌려 모두 통과했다. 확정 문구의 화면 대조 화면 57곳에서 270개 가운데 232개를 봄(전체 대조 231개에, 돌탑 창을 허물기 전에 보는 화면을 더해 1개). 15차에 받은 문구는 모두 화면에서 확인. 보지 못한 38개는 색 값 4, 숨긴 '지금, 서울' 4, 원래 자리가 없던 4(C49), 14차에 내려간 14, 15차에 지시대로 내려간 12(서울로의 핵심 경험 세 마디, '나의 서울로', 장소 카드의 설명 넷, 편집 테마 '일상에서 만나는 예술'과 그 세 줄). 모두 코드에는 남아 있다. 서버 검증 54건 모두 통과(로컬 서버가 실제 서버에 붙어서). 서버 코드는 숲의 발견의 사진 필수 한 줄만 고쳤다. 데이터베이스·저장소·인증·관리자·만료 정책은 그대로. 실제 휴대전화는 미실시.

## 14차: 누락사항 일괄 반영 (2026-11-30)

| 지시서의 절 | 한 일 | 주요 파일 |
|---|---|---|
| 1-1 표기 | 고칠 것이 없었다(10차에 "서울로"로 바꿨고 화면과 코드에 남은 한자가 없음을 다시 확인) | |
| 1-2~1-4 첫 화면 | 태그라인을 내리고 확정된 입장 제목을 제목 자리에. 떠나기 버튼 아래 글이 잘리던 것을 고침. **"소개문구 1안"은 찾지 못함(C55)** | `components/EntryScreen.tsx`, `app/play.css`, `app/layout.tsx` |
| 2 선넘어선 이야기 | 첫 화면과 더보기의 "산넘어산 이야기"를 원고로 바꿈. 연락수단은 받은 것이 없어 넣지 않음(C56) | `components/TeamStory.tsx`, `lib/brand.ts`, `components/Hud.tsx` |
| 4 글꼴 | 제목과 강조를 서울알림체로(원본 파일 그대로). 3D 속 판의 글자도 같은 글꼴로 | `app/layout.tsx`, `app/fonts/SeoulAlrim-Bold.otf`, `dullegil/Props.tsx`, `cablecar/Stations.tsx` |
| 5-1 안내판 | 확정 원고를 줄바꿈 그대로. 안전 안내는 작게 구분 | `dullegil/content.ts`, `components/Hud.tsx` |
| 5-2 숲 | 작은 발견 셋(작은 새, 그루터기, 들꽃). 흔들림은 이미 있어 그대로. **실제 남산의 새소리는 자산이 없어 넣지 않음(C59)** | `dullegil/Finds.tsx`, `dullegil/world.ts` |
| 5-3, 7 | 13차에 반영한 그대로(관찰소는 안내판의 맞은편, 공통 메뉴는 오른쪽 위) | |
| 6 함께 걷기 | 고치지 않음. 두 브라우저에서 서로 보이는 점검만 다시 돌려 통과 | |
| 9 장소 이동 | 카드와 지역 고르기 화면을 "남산 너머의 서울로 / 더 넓은 서울 둘러보기"로 | `components/PlacePicker.tsx`, `features/seoullo/SeoulloFlow.tsx` |

검증(바뀐 화면에 한정): 타입·규칙 검사와 빌드 통과. 바뀐 화면의 점검 일곱 파일 98건을 돌려 통과(3건은 점검 코드의 가정을 고친 뒤). 확정 문구의 화면 대조는 229개 가운데 203개(14차에 받은 원고 15개는 모두 화면에서 확인. 보지 못한 26개는 `docs/QA.md` 18절). 서버·데이터베이스·관리자·만료 정책은 건드리지 않았고 서버 검증은 다시 돌리지 않았다. 실제 휴대전화는 미실시.

## 13차: 남산둘레길 및 공통 HUD 통합 (2026-11-30)

| 항목 | 상태 |
|---|---|
| 운영 주소 | https://sanneomeosan.vercel.app. **9차 E단계(`778299e`) 그대로다.** 10~13차의 변경은 올라가지 않았다 |
| 타입 검사, 규칙 검사, 빌드 | 통과 |
| 전체 자동 점검(기능) | **145건 모두 통과(16개 파일, PC 크기와 휴대전화 크기를 합한 수). 전체 143건을 한 번에 돌려 통과한 뒤, 점검 2건(명상 완료, 돌탑의 최대 개수)을 더하고 날다람쥐 곁의 점검 지점을 고쳐 관련 두 파일(30건)을 다시 돌렸다. 12차의 122건에서 13차의 새 점검 22건과 고친 날다람쥐 점검 1건이 늘었다** |
| 확정 문구의 화면 대조 | 13차에는 따로 돌리지 않았다(문구가 또 바뀌는 14차 지시를 바로 이어 받아, 14차를 마친 뒤 한 번에 돌린다) |
| 시각 검수(눈으로 본 캡처) | PC 1440×900, 휴대전화 크기 390×844. `docs/DESIGN_REVIEW.md` 11절. 메뉴가 바뀌어 대표 화면 전체를 다시 찍었다 |
| 서버 검증 | 다시 돌리지 않았다. **서버 코드·데이터베이스·저장소·인증·보관 기간은 12차와 같다**(12차에 53건 통과). 숲의 발견의 "사진 필수"와 장소·날짜 채우기는 화면이 한다(B141, B142) |
| 실제 휴대전화 | 미실시 |

### 한 일

| 지시서의 절 | 내용 | 주요 파일 |
|---|---|---|
| 2 공통 메뉴 | 순간 담기·장소 이동·더보기를 오른쪽 위의 묶음으로 떼어 냄. 아래에는 공간별 메뉴만. 공간별 행동이 없으면 아래 메뉴를 그리지 않음 | `components/Hud.tsx`, `app/play.css`, `game/spaces/cablecar/styles.css` |
| 3·4·9 쉬어가기와 명상하기 | 이미 쉬어가기는 벤치·평상, 명상하기는 침대의자 셋에 이어져 있었다. 연결을 바꾸지 않고 주석과 점검으로 못 박음. 숲의 침대는 고치지 않음 | `game/spaces/quick.ts`, `tests/trail.spec.ts` |
| 5 숲의 관찰소 | 들머리 안내판의 맞은편으로(x 41.04, z -15.08 → x 50.20, z -3.93). 나무·덤불·바위는 전후가 같다. 마주 선 판이 카메라를 덮지 않게 함. 버튼으로 가면 게시판 옆에 섬 | `game/spaces/dullegil/world.ts`, `Props.tsx`, `features/shared/props3d.tsx`, `game/core/instancing.ts`, `game/core/types.ts`, `game/core/store.ts` |
| 6 숲의 발견 | 사진 1장 필수, 종류 넷(새·나무·꽃·숲길), 짧은 설명. 소리·장소·날짜 입력을 없앰. 남아 있는 녹음은 그대로 보여 주고 들려준다 | `features/shared/SharedScreen.tsx`, `features/shared/Entry.tsx`, `lib/travel.ts`, `game/spaces/dullegil/content.ts` |
| 7 나의 돌탑 | 고치지 않음. 점검만 더함 | |
| 8 날다람쥐 | 해맞이 벤치 옆으로. 공동 콘텐츠에 따라 자리가 바뀌던 조건을 없앰. 둘러보기와 부스러기 주워 먹기 | `game/spaces/dullegil/world.ts`, `game/core/Squirrel.tsx`, `game/core/squirrelState.ts` |
| 추가 정정 | 명상의 소리 고르기는 그대로 둠(거짓이 된 안내 한 문장만 뺌) | `features/shared/Entry.tsx` |
| 11·12 검수와 캡처 | 새 점검 파일, 고친 점검, 캡처 목록과 배치도 | `tests/trail.spec.ts`, `tests/npc.spec.ts`, `tests/shared.spec.ts`, `tests/layout.spec.ts`, `tests/copy.spec.ts`, `tests/approved-ui.spec.ts`, `scripts/capture.mjs`, `scripts/confirmed-copy.json` |

### 기획자가 정해 줄 것 (13차에서 새로 생긴 것)

- **C52 명상에서 고르는 자연음의 재료**: 숲의 발견이 사진만 받게 되어 새 녹음이 들어오지 않는다. 고르기 화면은 그대로지만 지금 고를 수 있는 것은 "기본 숲 소리"뿐이다.
- C50 받지 못한 "10차 정정본 v4"와 침대의자의 실물 참고 사진.
- C51 "숲길"을 데이터베이스에 정식 값으로 넣을지(지금은 기존 값에 담아 "숲길"로 보여 준다).
- C53 사실에 맞게 고친 문장 셋의 문구.
- C54 날다람쥐의 벤치(해맞이 벤치)와, 처음 한 번 먼저 다가와 말을 거는지(C48).
- C47(관찰소의 새 자리)은 해결됐다. C48, C49와 그 앞의 항목은 그대로 열려 있다.

아래는 12차를 마친 시점의 기록이다.

## 11·12차: 정정본 v2와 v3 (2026-11-30)

| 항목 | 상태 |
|---|---|
| 운영 주소 | https://sanneomeosan.vercel.app. **9차 E단계(`778299e`) 그대로다.** 10~12차의 변경은 올라가지 않았다 |
| 타입 검사, 규칙 검사, 빌드 | 통과 |
| 전체 자동 점검(기능) | **122건 모두 통과**(15개 파일, PC 크기와 휴대전화 크기를 합한 수). 10차의 94건에 새 점검 28건을 더했다(확정 문구와 아래 메뉴 12, 승인 화면 9, 겹침 6, 날다람쥐 1) |
| 확정 문구의 화면 대조 | 214개 가운데 202개를 화면에서 봄. 나머지는 색 값 4, 의도적으로 숨긴 "지금, 서울" 4, 화면에 자리가 없는 것 4(C49). `docs/RESTORE_10v2.md` |
| 시각 검수(눈으로 본 캡처) | PC 1440×900, 휴대전화 크기 390×844. 결과는 `docs/DESIGN_REVIEW.md` 10절, `docs/APPROVED_UI_RECONSTRUCTION.md` |
| 서버 검증 | **53건 모두 통과**(로컬 서버가 실제 서버에 붙어서). 서버 코드와 데이터베이스는 이번에 고치지 않았다. 운영 주소는 배포 전이라 하지 않음 |
| 실제 휴대전화 | 미실시(`docs/DEVICE_TEST.md`) |

### 한 일

| 단계 | 내용 | 주요 파일 |
|---|---|---|
| 1 원문 복원 | 지시 원문 보존, 대화 기록·첨부 그림·받은 자료·공유 링크·코드 이력을 다시 찾음, 확정 문구 214개를 코드와 화면에서 대조, A·B·C 구분 | `prompts/11_correction_v2.md`, `prompts/12_correction_v3.md`, `docs/RESTORE_10v2.md`, `scripts/copy-audit.mjs`, `scripts/confirmed-copy.json` |
| 2 공간 | **숲의 관찰소: 새 자리를 찾지 못해 옮기지 않음(C47).** 지금 자리의 좌표·캡처·배치도를 남김. 날다람쥐를 관찰소 게시판 앞으로 | `game/spaces/dullegil/world.ts`, `docs/screenshots/16-*` |
| 3 브랜드와 UI | 화면에 빠져 있던 확정 문구 둘을 넣음(서울로의 핵심 경험, 스탬프의 뜻). 휴대전화 크기에서 화면 밖으로 밀리던 장소 이동·더보기를 아래 메뉴의 오른쪽에 고정 | `features/seoullo/SeoulloFlow.tsx`, `features/seoullo/Ticket.tsx`, `components/Hud.tsx`, `app/play.css`, `app/magazine.css` |
| 3 C44 복원 | 더보기·나의 여행자·야경 감상을 v3의 11-6절과 항목별로 대조. 야경 감상의 "돌아가기"가 누르기 전의 자리로 돌아가게 고침 | `docs/APPROVED_UI_RECONSTRUCTION.md`, `game/core/store.ts`, `game/core/Player.tsx`, `game/core/types.ts`, `game/spaces/summit/world.ts` |
| 7 검증과 문서 | 새 점검 두 파일, 캡처 목록 보강, 문서 동기화 | `tests/copy.spec.ts`, `tests/approved-ui.spec.ts`, `tests/npc.spec.ts`, `scripts/capture.mjs` |

4~6단계(콘텐츠, 서울로, 캐릭터와 공동 콘텐츠)는 10차의 구현을 화면과 점검으로 다시 확인했고, 위에 적은 것 말고는 고치지 않았다. 서버·데이터베이스·비밀 키·환경변수는 건드리지 않았다.

### 기획자가 정해 줄 것 (11·12차에서 새로 생긴 것)

- **C47 숲의 관찰소의 새 자리**: `docs/screenshots/16-dullegil-map.png` 의 배치도에서 짚어 주면 옮긴다.
- C48 날다람쥐가 처음 한 번 먼저 다가와도 되는지.
- C49 화면에 자리가 없는 확정 문구("오늘, 남산 갈래?", "서울의 남산화", 대표 콘텐츠 이름 둘)를 어디에 둘지.
- 그대로 열려 있는 것: C38(한자 없는 로고와 도장 그림), C39(언어 설정·의견 보내기), C40(글꼴), C41·C46(티셔츠 글자, 반바지 색), C42(날다람쥐 대사), C43(남산탈출기의 사진), C45, C31~C37.

아래는 10차를 마친 시점(2026-11-29)의 기록이다.

## 10차 (2026-11-29, `prompts/10_final_integrated.md`)

| 항목 | 상태 |
|---|---|
| 운영 주소 | https://sanneomeosan.vercel.app. **아직 9차 E단계(`778299e`) 그대로다.** 10차의 변경은 올라가지 않았다 |
| 저장소 | main. 2단계 `045c8f5`, 3~6단계 `d3d1adf`, 그 뒤 문서와 캡처 커밋(`git log` 의 맨 위). GitHub에 올려도 자동으로 배포되지 않음을 확인함 |
| 타입 검사, 규칙 검사, 빌드 | 통과 |
| 전체 자동 점검 | 94건 모두 통과(12개 파일, PC 크기와 휴대전화 크기를 합한 수). 9차의 73건에서 초대장·건네기 점검을 스탬프 점검으로 바꾸고 날다람쥐·남산탈출기·도서관·여행자 점검을 더했다 |
| 서버 검증 | 53건 통과(로컬 서버가 실제 서버에 붙어서. 자물쇠·책속 문장의 7일 만료 6건 추가). 운영 주소는 배포 전이라 하지 않음 |
| 실제 휴대전화 | 미실시(`docs/DEVICE_TEST.md` 11-1~) |

### 10차에서 한 일 (단계별)

| 단계 | 내용 | 주요 파일 |
|---|---|---|
| 1 | 현재 상태 점검과 보고 | - |
| 2 | 서울로를 지역 스탬프로: 지역 먼저, 일상에서 미션, 스탬프 자동 발급, 초대장 이전, 매거진 개방, 스탬프북과 티켓, 건네기 삭제, 표기 "서울로" | `lib/journal.ts`, `lib/brand.ts`, `lib/geo.ts`, `lib/traveler.ts`, `features/seoullo/*`, `features/regions/Magazine.tsx`, `features/journey/Journey.tsx` |
| 3 | 팝업, 통합 글꼴, 장소 이동과 더보기, 책 읽기와 집중하기, 야경 창, 돌아가기 | `app/play.css`, `app/globals.css`, `app/layout.tsx`, `components/PlacePicker.tsx`, `game/spaces/library/StudyPanel.tsx`, `game/spaces/summit/*` |
| 4 | 반바지, 티셔츠 글자, 하트 색 원, 남산 왕돈까스, 날다람쥐 | `game/core/Avatar.tsx`, `game/core/Squirrel.tsx`, `game/core/squirrelState.ts`, `components/SquirrelTalk.tsx`, `features/traveler/TravelerPanel.tsx` |
| 5 | 남산탈출기의 이야기(여덟 화면), 동반자 문구 | `features/escape/EscapeFlow.tsx`, `lib/brand.ts` 의 `escapeScenes` |
| 6 | 책갈피·자물쇠 7일(서버 코드), 건넨 것의 개인 사본, 문장 담기 | `server/travel.ts`, `lib/travel.ts`, `features/shared/SharedScreen.tsx`, `scripts/verify-server.mjs` |
| 7 | 전체 검증, 캡처, 문서 | `tests/*`, `scripts/capture.mjs`, `docs/*`, `PRD.md` |
| 8 | 실제 휴대전화 검수와 배포 | **하지 않음.** 기획자의 확인과 승인이 필요하다 |

### 기획자가 정해 줄 것 (10차에서 새로 생긴 것)

`docs/DECISIONS.md` C38~C46. 급한 순서: C38(한자 없는 서울로 로고와 도장 그림), C40(통합 글꼴), C39(고요지기·언어 설정이 없음), C42(날다람쥐 대사), C43(남산탈출기의 사진).

### 로컬에서 직접 보려면

`npm run dev` 뒤 http://localhost:3000. 바로 가는 주소: `/?open=seoullo`(지역 고르기), `/?open=escape`(남산탈출기), `/?open=traveler`(나의 여행자), `/?open=journey`(스탬프북), `/?demo=1&open=seoullo`(시연용 스탬프), `/?space=dullegil`(날다람쥐가 다가옴), `/?space=library`, `/?space=summit`. 캡처는 `docs/screenshots/`.

## (지난 기록) 2026-11-28 작업 종료 시점의 기준

지시 원문: `prompts/09_day_close.md`. A~E단계의 구현은 끝났다. 남은 것은 E단계의 받지 못한 콘텐츠와 기획자의 최종 디자인 검수다.

| 항목 | 상태 |
|---|---|
| 운영 주소 | https://sanneomeosan.vercel.app |
| 운영에 배포된 커밋 | `778299e` (그 뒤의 커밋은 기록 문서뿐이라 배포하지 않았다) |
| 저장소 | main, 원격(GitHub 비공개 저장소)과 같음. 작업 종료 점검 때 `03160d6` 에서 고치지 않은 파일·올리지 않은 커밋·임시 보관이 모두 없었고, 그 위에 이 작업 종료 기록을 한 번 더 커밋했다(`git log` 의 맨 위) |
| 자동 점검 | 73건 통과 (9차 E단계 때의 결과. 작업 종료 때는 다시 돌리지 않았다) |
| 운영 화면 점검 | 41건 통과 (위와 같음) |
| 서버 검증 | 47건 통과 (위와 같음) |
| 실제 휴대전화 | 미실시 |
| 비밀 정보 | `.env.local`, `.admin-login.txt` 는 이 PC에만 있고 깃에서 제외됨. 비밀 값은 저장소의 파일과 이력에 없음(`docs/QA.md` 14절) |

내일 지시서를 받기 전에는 아래를 하지 않는다: 기능 추가, 디자인·콘텐츠 수정, 서버와 데이터베이스 구조 변경, 필요 없는 테스트·빌드·재배포, 파일 삭제, 환경변수와 인증 설정 변경.

### 10차에서 기획자가 확인하고 정할 것 (AI가 먼저 해결하거나 구현하지 않는다)

| 무엇 | 어디를 보면 되나 |
|---|---|
| C31~C36의 최종 결정 | `docs/DECISIONS.md` C절 |
| 첫 화면부터 전체 서비스의 디자인 검수 | 운영 주소, `docs/DESIGN_REVIEW.md` 8절 |
| 실제 휴대전화의 조작과 성능 | `docs/DEVICE_TEST.md` 전체 |
| 마이크 녹음과 음성 재생 | `docs/DEVICE_TEST.md` 9-6, 9-7, 9-9, 9-10 |
| 사진 등록과 방향 | `docs/DEVICE_TEST.md` 9-8, 9-9 |
| 실제 승인된 공개 자물쇠가 난간에 걸린 모습 | `docs/DEVICE_TEST.md` 10-5. 자물쇠를 하나 건네고 `/admin` 에서 승인해야 볼 수 있다 |
| 전망대 사진과 기존 3D 공간의 경계 | `docs/DEVICE_TEST.md` 10-2, 10-3 |
| 케이블카의 실제 풍경 사진 | C36 |
| 매거진 장소별 사진과 이용 권한 | C21, C36 |
| 남산 호의 소개 원고 | C33 |
| 콤포타블 남산의 분류 이름 | C32 |
| 지금, 서울의 공식 연결 주소 | C34 |
| SEOUL MY SOUL 로고의 이용 조건 | C17, C36 |
| 예약된 정리 작업이 실제로 돌았는지 | C37 |
| 익명 로그인의 사람 확인(CAPTCHA) | C30. 대외 홍보 전 검토로 유지 |

세션이 끊기거나 요약된 뒤에는 **이 파일과 아래에 적힌 관련 파일만** 보고 이어서 작업한다. 전체를 다시 분석하지 않는다.

- 기준 지시: `prompts/05_final_service_completion.md` (5차 FINAL + 토큰 관리 추가 지시)
- 참고 자료: `sanneomeosan_5th_FINAL_assets/` (저장소와 배포에 넣지 않음. `.gitignore` 처리)
- 배포: 커밋 후 `bash scripts/deploy-committed.sh`. **미완성 단계는 배포하지 않는다.**
- 마지막 배포 커밋: `778299e` (A~D단계와 9차 E단계: 공식 로고, 전망대의 실제 야경, 난간의 공개 자물쇠, 매거진 편집 테마와 화보)

## 완료

| 단계 | 내용 | 커밋 | 검증 |
|---|---|---|---|
| A-1 | 작은 여행자(실눈 반팔 캐릭터 한 모델), 눈 3단계, 바게트·남산타워 장식, 등판 로고 자리(공식 원본 대기) | `0f5662c` | 나의 여행자 화면 캡처 80~83, 네 공간 캡처로 확인 |
| A-2 | 수집 구조 `src/lib/traveler.ts`: 초대장으로 옷·장식·눈이 열림. 따로 저장하는 보관함 없음 | `0f5662c` | 타입·규칙 검사 |
| A-3 | 나의 여행자(`src/features/traveler/TravelerPanel.tsx`), 첫 화면과 장소 카드(`EntryScreen`, `PlacePicker`), 장소 이동(`SpaceMenu`), 아래 행동 메뉴와 더보기(`Hud`, `src/game/spaces/quick.ts`) | `0f5662c` | 캡처 00-entry, 10-dullegil-phone |
| A-4 | 공간 이름·동사 확정 반영(전망대=만나다, 케이블카=남기다), 남산탈출기 첫마디, 고른 목적지가 초대장으로 이어짐(`journal.destination`) | `0f5662c` | 타입 검사 |
| A-5 | 매거진 V4 원문(네 곳), 초대장 B안 모양, 승인된 보드의 로고 연결 | `0f5662c` | 캡처 64-collection, 66-magazine-place |
| B-1 | 순간 담기(`src/components/Snapshot.tsx`) | `bab87b0` | `tests/snapshot.spec.ts`, 캡처 85-snapshot-pc |
| B-2 | 도서관 창가 카메라(큰 머리가 풍경을 가리지 않게), 휴대전화 첫 화면의 떠나기 버튼 고정 | `8fee990` | 캡처 21-library-window-pc, 00-entry-phone |
| B-3 | 숲의 침대 크기·눕는 자세·누운 화면 구도, 앉은 자세 확인, 행동 소품(책·카메라), 점검용 `?peek` | `c6830e4` | 전체 회귀 65/65, 캡처 13·14(누운 모습), 22(책 읽는 모습) |
| C | 공통 서버 연결(`src/lib/supabase.ts`), 익명 인증, 공간별 실제 동시접속(`src/game/core/together.ts`, `RemoteTravelers.tsx`): 위치·자세·소품·이름·옷·눈·장식 동기화, 접속 인원, 혼자 걷기 전환, 연결 실패 시 혼자 이용 | `21623a5` | `tests/together.spec.ts` 2건(실제 서버, 독립된 두 세션), 캡처 90·91 |
| E (9차) | 공식 로고 원본, 세 브랜드 소개(`BrandFamily`), 전망대 원경을 실제 서울 야경 사진으로(`summit/Backdrop.tsx`, `world.ts` 의 `PHOTO`), 야경 구도의 좌우 제한(`CameraShot.viewSpan`), 난간의 공개 자물쇠(`summit/publicLocks.ts`, `Locks.tsx`, `LockPanel.tsx`), 매거진 편집 테마·장소 주제·화보(`seoullo.json`, `regions/Magazine.tsx`, `magazine.css`), 지금 서울(연결 보류) | `778299e` | 전체 자동 점검 73건, 운영 주소 41건, 서버 검증 47건. 캡처 02, 40~43, 60, 65~67, 69, 72, 73, 85, 103 |

## 지금 하는 일

- **9차 E단계 완료, 운영 주소에 배포(2026-11-28, `778299e`).** 지시 원문: `prompts/09_final_design_content.md`. 기능 개발은 끝났고, 남은 것은 아래 외부 의존성과 실제 휴대전화 점검이다.
- C·D단계는 `51d8cdb` 에서 공개. 지시 원문: `prompts/06_server_resume.md`, `prompts/07_seven_day_retention.md`, `prompts/09_server_only_reads.md`.
- 지시 원문의 번호: 2026-11-28에 받은 세 건이 모두 09번이다(받은 순서: `09_server_only_reads` → `09_final_design_content` → `09_day_close`). 10번은 10차 최종 수정 작업지시서의 자리다.
- 로컬 개발 서버는 작업 종료 때 껐다. 다시 켜려면 `npm run dev`.
- 사진과 로고는 기획자가 건넨 것만 쓴다(`public/brand/`, `public/photos/`). 받은 설명은 `docs/assets/original_photos/`. 화보에서 사진을 내리려면 `seoullo.json` 의 `originals[].spreads` 에서 이름을 지운다.
- 서버: 산넘어산 전용 Supabase(`lrugxexfyaipwmnwjsdq`). 구조는 기획자와 ChatGPT가 적용했고 다시 실행하거나 재설계하지 않는다. 이 도구의 Supabase MCP는 그 프로젝트에 권한이 없다. 비밀 키와 정리용 비밀 값은 `.env.local` 과 Vercel(운영)에만 있다.
- **보관 기간은 7일(168시간)이 확정이다.** 숲의 발견과 사진 우체통만 해당. 책갈피와 자물쇠는 장기 보관. 서버를 30일로 되돌리지 않는다.
- 공동 콘텐츠를 급히 닫으려면: Vercel에서 `NEXT_PUBLIC_SHARED_CONTENT` 를 지우고 다시 배포.
- 관리자: `/admin`, 계정은 `.admin-login.txt`(깃 제외). 다시 만들기: `node scripts/admin-account.mjs`.
- 검증 다시 하기: `node scripts/verify-server.mjs [운영 주소]`(47건: 기존 44건 + 표 직접 읽기 차단 3건), `npx playwright test tests/shared.spec.ts tests/together.spec.ts --project=pc`.
- 자동 점검 브라우저는 서버에 접속하지 않는다. 서버를 쓰는 점검만 주소에 `?server=on` 을 붙이고, 만든 익명 계정은 끝나면 스스로 지운다.
- 기다리는 것: 아래 외부 의존성과 기획자 확인(DECISIONS C31~C36), 실제 휴대전화 점검.

## 다음 할 일 (순서대로)

1. (완료) B 나머지. 남은 것은 엽서 소품 하나이며 D단계의 엽서 감상과 함께 만든다(DECISIONS B61)
2. (완료) C: Supabase 연결 → 익명 인증 → 공간별 실시간 연결 → 다른 여행자 그리기 → 더보기의 "함께 여행하는 사람들"
3. (완료, 공개함) D: 숲의 발견(녹음 30초) · 여행자의 책갈피 · 공개 자물쇠 · 사진 우체통과 케이블카 액자 · 관리자 화면 · 만료 정리
4. (전망대 완료) B의 사진 부분: 전망대는 실제 야경 적용. 케이블카의 주간 풍경과 "지금, 서울"의 연결은 자산이 오면 진행
5. (완료) E단계: 전체 회귀 1회, 빌드, 커밋, 배포, 최종 보고
6. 남은 일: 기획자 확인 항목 반영, 실제 휴대전화 점검 결과 반영, 받지 못한 사진이 오면 적용

## 외부 의존성 (기획자에게 한 번에 요청할 것)

| 무엇 | 왜 | 없으면 |
|---|---|---|
| (해결) 직접 읽기 차단(DECISIONS C24, 서버에 적용되고 검증함), 비밀 키는 그대로 유지(C29), 서버 이력 원문 세 개 모두 `supabase/migrations/` 에 보존(C28). 익명 로그인의 사람 확인(C30)은 대외 홍보 전 검토로 보류 | 보안 | 지금 상태로 동작한다 |
| (받음) 로고 개별 원본 | 9차에서 공식 원본으로 교체함 | |
| 서울시 SEOUL MY SOUL 공식 원본과 이용 조건 | 티셔츠 등판 | 등판을 비워 둔다 |
| 케이블카의 주간 풍경 사진(전망대 야경은 받아서 적용함) | 케이블카의 실제 풍경 | 지금의 3D 풍경 유지 |
| "지금, 서울"에 연결할 승인된 공식 링크 | 오늘의 서울 바라보기 | 소개만 보이고 연결은 보류 |
| 바위위 사진의 공개 이용 허락, 다른 세 곳의 사진 | 매거진 | 내부 검토에서만 보이고 배포판에는 "사진 준비 중" |

## 검증 결과 (5차)

- 타입 검사, 규칙 검사, 빌드: 통과
- 전체 자동 점검(회귀): 69건 모두 통과(D단계 검증 직후). 7일 적용 뒤에는 관련 점검 23건만 다시 돌려 통과
- 서버 검증(`scripts/verify-server.mjs`): 44건 모두 통과(로컬과 운영 주소). 건넨 때부터 168시간 뒤 만료, 줄과 사진·썸네일·소리 파일을 함께 삭제
- 직접 읽기 차단 뒤 다시 실행(2026-11-28): 47건 모두 통과(로컬과 운영 주소). 더한 3건은 다른 여행자·건넨 사람·로그인하지 않은 방문자의 표 직접 읽기가 거부되는지(모두 권한 오류 42501)
- 운영 주소(`51d8cdb`): 공동 콘텐츠 2건, 함께 걷기 2건, 기본 흐름 13건, 모두 17건 통과. 비밀 값 노출 없음. `/review/bawiwi.jpg` 는 404
- 실제 휴대전화: 미실시 (안내는 `docs/DEVICE_TEST.md` 의 "5차에서 새로 볼 것"과 9-1~9-11)

## 검증 결과 (9차 E단계)

- 타입 검사, 규칙 검사, 빌드: 통과
- 전체 자동 점검: 73건 모두 통과(PC와 휴대전화 크기)
- 운영 주소(`778299e`): 화면 점검 41건 통과, 서버 검증 47건 통과, 사진·로고 파일 200, 허락 전 사진(`/review/bawiwi.jpg`)은 404
- 실제 휴대전화: 미실시 (`docs/DEVICE_TEST.md` 의 10-1~10-10)

## 작업 종료 점검 (2026-11-28)

- 테스트, 빌드, 배포는 다시 하지 않았다(지시). 위의 수치는 9차 E단계 때의 결과다.
- 저장 상태: 고치지 않은 파일 없음, 원격 main과 같음. 보존 대상이 모두 저장소에 있는지 확인함(`docs/QA.md` 14절)
- 비밀 정보: 저장소의 파일과 이력에 없음. 값은 출력하지 않고 건수만 확인함
