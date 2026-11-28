@AGENTS.md

# 산넘어산: AI 협업 지침

온라인 남산을 걷는 반응형 웹 PWA이자, 현실의 서울에서 길을 발견하면 새로운 서울의 콘텐츠가 열리는 참여 플랫폼. 콘텐츠 마케터의 개인 프로젝트이며 제출 마감은 2026-12-01(화) 오전 9:50이다.

**5차 작업을 이어갈 때는 `docs/PROGRESS.md` 를 먼저 읽고, 거기 적힌 파일만 본다(전체 재분석 금지).**

작업 전에 읽을 것: `PRD.md`(요구사항), `docs/DECISIONS.md`(결정과 열린 질문), `docs/QA.md`(점검 상태).

## 역할

- 기획자(이채로운, 콘텐츠 마케터): 기획과 브랜드의 최종 결정권자. 개발자가 아니므로 보고는 쉬운 말로 한다.
- Claude Code: 기술 업무 전반을 위임받았다. 승인된 개발 범위 안에서는 개별 승인을 기다리지 않고 진행하고, 사소한 기술 판단은 스스로 내린 뒤 결정 기록에 남긴다.

## 승인 없이 하지 않는 것

유료 결제, 외부 서비스 권한 확대, 기존 프로젝트('위를 봐요') 변경, 개인정보 수집, 확정된 브랜드와 핵심 기획의 변경. 로그인·인증·권한 승인처럼 기획자가 직접 해야 하는 일만 요청한다.

## 반드시 지킬 것

1. **브랜드 문구를 고치지 않는다.** 확정 문장은 `src/lib/brand.ts` 와 `src/game/spaces/info.ts` 에 있다. 화면과 문서는 그것을 가져다 쓴다. 새 브랜드 카피를 지어내지 않는다. 로고는 기획자가 준 원본 파일만 쓴다(`src/lib/brandAssets.ts` 에 연결). 코드, 글꼴, 이모지, 생성 이미지로 로고를 흉내 내지 않는다. 확정 색: 산넘어산 #345443, 선넘어선 #B7A7D8, 서울路 #91C3E7, 아이보리 #F4F0E7.
2. **하지 않은 것을 했다고 말하지 않는다.** 산넘어산은 신고를 대신 접수하지 않고, 접수 여부를 확인하지 못한다. 신고 여부는 자기 확인이다. 위치 판정은 공인 인증이 아니다. 화면과 문서 어디에서도 그 이상으로 표현하지 않는다.
3. **가짜 데이터를 만들지 않는다.** 다른 이용자의 자물쇠·후기·접속 현황, 확인하지 않은 장소 정보, 테스트 결과나 참여 수치를 지어내지 않는다. 임시 내용에는 "기획 검토용 샘플"이라고 적는다.
4. **가상 튜토리얼과 시연용 기능은 실제 참여와 분리한다.** 가상 발견으로는 아무것도 열리지 않는다. 시연용 기록은 다른 저장 공간을 쓰고 화면에 시연용이라고 표시한다.
5. **블랙아웃은 시야의 재현이 아니다.** 도시의 보행 장벽을 상징한다. 눈이 없는 아바타는 모든 방문객의 디자인 언어이지 장애의 표시가 아니다. 흰지팡이와 안내견은 동반자다.
6. **개인 기록과 서울路의 사진·위치는 기기에만 둔다.** 사진과 위치는 기기 안에서 처리하고, 위치는 자치구 이름과 약 100m 단위 좌표만 저장한다. 서버(Supabase)로 가는 것은 함께 걷기(이름·옷차림·자리, 저장하지 않음)와 방문자가 동의하고 건넨 공동 콘텐츠뿐이다. 서울路의 시민 참여 기록을 공동 콘텐츠로 내보내지 않는다. 브라우저는 표와 저장소에 직접 쓰지 않고 `src/app/api/travel/` 의 서버 경로만 쓴다. 서버 구조(`supabase/migrations/`)는 이미 적용된 이력이므로 다시 실행하거나 재설계하지 않는다. API 키와 비밀정보를 저장소에 넣지 않는다(`.env*` 는 깃에서 제외됨).
7. **실제 민원을 테스트로 접수하지 않는다.** 자동 테스트는 외부 채널 접속을 가로챈다.
8. **외부 자원을 쓰면 출처와 라이선스를 기록한다**(README의 "외부 자원" 표). 합성한 소리를 남산의 현장음이라고 하지 않는다.
9. 첫 화면에서 사회적 메시지를 앞세우지 않는다. 온라인 남산은 참여와 무관하게 누구나 자유롭게 쓴다.

## 기록 의무 (평가 자료)

작업 단위를 마칠 때마다 갱신한다.

- `docs/위임로그/이채로운.md`: 6칸 양식. 검증 칸에는 기획자가 실제로 한 행동만 적는다.
- `prompts/NN_이름.md`: 받은 지시 원문과, 이전 판에서 무엇이 왜 바뀌었는지.
- `docs/AI_WORKLOG.md`: AI 실수와 고친 방법. 숨기지 않는다.
- `docs/DECISIONS.md`: 스스로 내린 판단과 포기한 대안, 기획자 결정이 필요한 질문.
- `docs/QA.md`: 점검 항목과 결과. **자동 테스트(모바일 흉내 포함)와 실제 기기 테스트를 구분한다.**
- `docs/DESIGN_REVIEW.md`: 화면 캡처와 개선 제안.

## 코드 구조

```
src/app/                    화면 진입점, PWA 설정, 스타일(globals, features, seoullo)
src/components/             입장 화면, 공간 선택, HUD, 조이스틱, 활동 패널, 대체 화면, 글로 둘러보기
src/game/core/              모든 공간이 함께 쓰는 3D 시스템
src/game/spaces/            공간들: dullegil, library, cablecar, summit, beyond / info.ts(소개), registry.ts(등록)
src/features/escape/        남산탈출기(블랙아웃, 동반자 선택), 튜토리얼 내용
src/features/seoullo/       서울路: 기록 흐름, 사진, 초대장, 발급 기준(policy.ts), 공식 채널(channels.ts)
src/features/regions/       매거진: 지역, 장소, 기획전, 발자취
src/features/journey/       나의 서울路
src/features/shared/        공동 콘텐츠: 화면(SharedScreen), 서버 호출(api), 사진·소리 손보기(media), 녹음·재생(Sound), 3D 사물(props3d)
src/features/admin/         관리자 화면(/admin)
src/server/                 서버만 쓰는 코드: 비밀 키 연결, 사진·소리 검증, 등록·검수·삭제·만료 정리
src/app/api/travel/         공동 콘텐츠의 서버 경로
src/content/                콘텐츠 데이터(seoullo.json: 지역, 장소, 기획전, 편집 테마, 오리지널 화보), 서울 자치구 경계(seoul-districts.json)
public/brand/, public/photos/   기획자가 건넨 공식 로고와 직접 찍은 사진(전망대 원경, 화보). 다른 사진이나 생성 그림을 넣지 않는다
src/lib/                    브랜드 문구, 기기 저장(profile, journal, photoStore), 위치(geo), 타이머, 서버 연결(supabase), 공동 콘텐츠 규칙(travel)
tests/                      Playwright 자동 점검
scripts/                    화면 캡처(capture, shot, capture-together), 배포(deploy-committed.sh), 아이콘, 관리자 계정(admin-account), 서버 검증(verify-server)
supabase/migrations/        이미 적용된 서버 구조의 이력(다시 실행하지 않는다)
docs/, prompts/             기록
```

### 공간을 만드는 방법

`src/game/core/types.ts` 가 계약이다. 공간은 `defineSpace({ createWorld, Scene, environment, ambience, Overlay?, actions?, onLeave?, Tour? })` 를 내보낸다.

- `createWorld()` 의 `runtime`: 땅 높이(`heightAt`), 걸을 수 있는 범위(`constrain`), 충돌체, 상호작용 대상, 출발 지점, 점검용 출발 지점(`anchors`).
- 상호작용 종류: `seat`(앉기), `sign`(읽기), `activity`(자세 + 기준점 + 카메라 구도, 공간의 `Overlay` 가 `activity` 이름을 보고 화면을 띄움), `action`(공간이 등록한 함수 호출).
- 활동 중 화면은 `ActivityPanel` 안에 넣는다(풍경을 가리지 않게 구석에 작게, 접을 수 있음).
- `Tour` 는 글로 둘러보기에 들어간다. 3D 없이도 핵심 기능을 쓸 수 있게 한다.
- 기록은 `src/lib/journal.ts` 에 저장한다. 새 저장소를 만들지 않는다.
- 공간 폴더에서 `registry.ts` 를 import 하지 않는다(순환 참조). 공간 소개는 `info.ts` 에서 가져온다.
- 캐릭터, 카메라, 입력, HUD는 공통 시스템이 붙인다. 공간에서 다시 만들지 않는다.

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
| `npm run test:e2e` | 자동 점검 전체 (설치된 Chrome 사용) |
| `npm run capture` | 대표 화면을 `docs/screenshots/` 에 저장 |
| `node scripts/shot.mjs "<옵션>" <이름> [--phone] [--do "..."] [--sample-locks 개수]` | 한 장면만 찍기(`docs/screenshots/work/`). `--sample-locks` 는 서버 응답을 "기획 검토용 샘플" 자물쇠로 바꿔 끼워 난간의 모습을 본다(실제 서버에는 보내지 않음) |
| `bash scripts/deploy-committed.sh` | **커밋된 상태만** 운영 주소로 배포 |
| `node scripts/verify-server.mjs` | 공동 콘텐츠 서버 검증(권한, 등록, 검수, 삭제, 만료 정리). 시험 계정과 게시물을 만들고 끝나면 지운다 |
| `node scripts/admin-account.mjs` | 관리자 계정 만들기·비밀번호 새로 정하기(`.admin-login.txt` 에 기록, 깃 제외) |

점검용 주소 옵션: `?space=dullegil|library|cablecar|summit|beyond`, `?spawn=<이름>`, `?open=escape|seoullo|journey`, `?view=text`, `?webgl=off`, `?quality=high|low`, `?demo=1`(시연용 저장 공간), `?peek=오른쪽,위,앞`(앉거나 누운 동안 카메라를 그 자리로 옮겨 자세를 바깥에서 봄), `?server=on`(자동 점검 브라우저도 실제 서버에 접속. 붙이지 않으면 자동 점검은 서버에 접속하지 않는다), `?open=shared:forest|bookmark|lock|postcard`(공동 콘텐츠 화면을 바로 엶), `?open=seoullo:region:huam|place:<장소>|exhibition:<기획전>|essay:namsan-today`(매거진의 한 화면을 바로 엶). 케이블카 전용: `?ride=fast`(이동을 10초쯤으로), `?season=spring|summer|autumn|winter`, `?spawn=board|upper|upperboard|bench`.

## 작업을 마쳤다고 말하기 전에

타입 검사, 규칙 검사, 빌드, 자동 점검을 돌리고, 화면이 바뀌었으면 캡처해서 직접 본다. 돌리지 못한 것은 못 했다고 보고한다. 배포는 커밋한 뒤 `deploy-committed.sh` 로만 한다(작업 중인 파일을 올리면 빌드가 깨진다).
