# 5차 진행 기록 (체크포인트)

세션이 끊기거나 요약된 뒤에는 **이 파일과 아래에 적힌 관련 파일만** 보고 이어서 작업한다. 전체를 다시 분석하지 않는다.

- 기준 지시: `prompts/05_final_service_completion.md` (5차 FINAL + 토큰 관리 추가 지시)
- 참고 자료: `sanneomeosan_5th_FINAL_assets/` (저장소와 배포에 넣지 않음. `.gitignore` 처리)
- 배포: 커밋 후 `bash scripts/deploy-committed.sh`. **미완성 단계는 배포하지 않는다.**
- 마지막 배포 커밋: `a063596` (A단계, B단계 중 서버·사진이 필요 없는 부분, C단계, D단계. D단계의 화면은 스위치로 숨김, 서버 경로는 동작)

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

## 지금 하는 일

- 2026-11-28: 기획자가 산넘어산 전용 Supabase(`lrugxexfyaipwmnwjsdq`)를 만들고 표·저장소·권한을 적용함(이력: `supabase/migrations/`). 다시 실행하지 않는다. 이 도구의 Supabase MCP는 그 프로젝트에 권한이 없으므로 쓰지 않는다(공개 키와 서버 비밀 키로만 접근). 비밀 키는 `.env.local` 과 Vercel(운영)에 들어 있다.
- **C·D단계 코드와 검증 완료.** 서버 검증 44건 가운데 43건 통과, 브라우저 점검 2건 통과, 전체 회귀 69건 통과. 관리자 계정 생성함(`.admin-login.txt`).
- **남은 한 가지: 서버의 만료 기간이 7일(받은 SQL은 30일).** 기획자에게 SQL을 전달함(DECISIONS C27). 적용되면 아래 순서로 공동 콘텐츠를 운영 주소에 연다.
  1. `node scripts/verify-server.mjs` → 44건 모두 통과인지 확인
  2. `printf on | npx vercel env add NEXT_PUBLIC_SHARED_CONTENT production`
  3. `bash scripts/deploy-committed.sh` (환경 변수는 빌드 때 들어가므로 다시 배포해야 한다)
  4. 운영 주소 확인: 네 공간의 행동 메뉴에 숲의 발견·여행자의 책갈피·우리가 남긴 마음·사진 우체통이 보이는지, `/api/travel/posts?kind=lock` 200, `/api/travel/cleanup` 403, `/admin` 로그인
  5. QA 11절·README 표·위임 로그 9의 "숨겨 둠"을 "열었음"으로 고치기
- 자동 점검 브라우저는 서버에 접속하지 않는다. 서버를 쓰는 점검만 주소에 `?server=on` 을 붙이고, 만든 익명 계정은 끝나면 스스로 지운다.
- D단계 파일: `src/lib/travel.ts`, `src/server/`, `src/app/api/travel/`, `src/features/shared/`, `src/features/admin/`, `src/app/admin/`, `src/app/shared.css`, `vercel.json`, `scripts/{admin-account,verify-server,capture-shared,review-shared}.mjs`, `tests/shared.spec.ts`

## 다음 할 일 (순서대로)

1. (완료) B 나머지. 남은 것은 엽서 소품 하나이며 D단계의 엽서 감상과 함께 만든다(DECISIONS B61)
2. (완료) C: Supabase 연결 → 익명 인증 → 공간별 실시간 연결 → 다른 여행자 그리기 → 더보기의 "함께 여행하는 사람들"
3. (완료, 운영 공개만 대기) D: 숲의 발견(녹음 30초) · 여행자의 책갈피 · 공개 자물쇠 · 사진 우체통과 케이블카 액자 · 관리자 화면 · 만료 정리
4. B의 사진 부분: 전망대·케이블카의 실제 풍경, "지금, 서울"(외부 의존성 C18, C19)
5. 최종: 전체 회귀 1회, 빌드, 커밋, 배포, 최종 보고

## 외부 의존성 (기획자에게 한 번에 요청할 것)

| 무엇 | 왜 | 없으면 |
|---|---|---|
| 서버의 만료 기간을 30일로 고치기(DECISIONS C27의 SQL) | 지금은 7일로 매겨져 화면의 "30일" 안내와 다르다 | 공동 콘텐츠를 운영 주소에 열지 않는다 |
| 로고 개별 원본(투명 배경) | 보드에서 잘라 쓰면 해상도가 낮다 | 보드에서 자른 것으로 임시 연결 |
| 서울시 SEOUL MY SOUL 공식 원본과 이용 조건 | 티셔츠 등판 | 등판을 비워 둔다 |
| 이용 허락이 확인된 서울 야경·케이블카 풍경 사진 | 전망대·케이블카의 실제 풍경 | 지금의 3D 풍경 유지 |
| N서울타워 실시간 영상의 삽입 허용 여부 | "지금, 서울" | 만들지 않는다 |
| 바위위 사진의 공개 이용 허락, 다른 세 곳의 사진 | 매거진 | 내부 검토에서만 보이고 배포판에는 "사진 준비 중" |

## 검증 결과 (5차)

- 타입 검사, 규칙 검사, 빌드: 통과
- 전체 자동 점검(회귀): 69건 모두 통과(실제 서버를 쓰는 함께 걷기 2건, 공동 콘텐츠 2건 포함). 휴대전화 흉내는 실제 기기 점검이 아니다
- 서버 검증(`scripts/verify-server.mjs`): 44건 가운데 43건 통과. 실패 1건은 서버의 만료 기간(7일, 받은 SQL은 30일)
- 실제 휴대전화: 미실시 (안내는 `docs/DEVICE_TEST.md` 의 "5차에서 새로 볼 것"과 9-1~9-11)
- 마지막 배포: `a063596` 을 2026-11-28에 운영 주소로 배포. 운영 주소에서 서버 검증 43/44(같은 1건), 화면 점검 12/12, 비밀 키 노출 없음. 공동 콘텐츠 화면은 숨겨져 있음
