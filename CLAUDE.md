@AGENTS.md

# 산넘어산: AI 협업 지침

온라인 남산을 걷는 반응형 웹 PWA. 마케팅 직군 개인 프로젝트이며 제출 마감은 2026-12-01(화) 오전 9:50이다.
요구사항은 `PRD.md`, 결정 기록은 `docs/DECISIONS.md`, 점검 기록은 `docs/QA.md` 에 있다. 작업 전에 먼저 읽는다.

## 역할

- 기획자(사용자): 콘텐츠 디렉터. 기획과 디자인의 최종 결정권자. 개발자가 아니므로 보고는 쉬운 말로 한다.
- Claude Code: 구현, 문서 초안, 점검. 기술 판단은 근거와 함께 보고하고, 기획 판단은 대신 내리지 않는다.

## 반드시 지킬 것

1. `PRD.md` 에서 [확정] 으로 표시된 기획·디자인 결정을 임의로 바꾸지 않는다. 바꿔야 할 이유가 생기면 구현하기 전에 물어본다.
2. 아래는 기획자의 승인 없이 하지 않는다: 외부 유료 서비스 가입, 원격 저장소 생성, 배포, 커밋과 푸시.
3. 실제 민원 접수 기능과 다중 접속은 만들지 않는다. 테스트 목적으로도 실제 민원을 넣지 않는다.
4. API 키와 개인정보를 저장소에 넣지 않는다. 방문자 정보는 기기(LocalStorage)에만 저장한다.
5. 외부 이미지·음원·모델·글꼴을 추가하면 라이선스와 출처를 `README.md` 의 "외부 자원" 표에 기록한다.
6. 실제 시설·거리·역사·제도 같은 사실 정보는 출처를 확인한 것만 화면에 넣는다. 확인 전에는 분위기를 전하는 문장만 쓴다.
7. 눈이 없는 아바타는 모든 방문객에게 똑같이 적용하는 디자인 언어다. 장애 여부를 외형으로 구분하는 장치로 쓰지 않는다.
8. 첫 방문 화면에서는 사회적 메시지를 드러내지 않는다.

## 기록 의무 (평가 자료)

작업을 마칠 때마다 다음을 갱신한다. 나중에 한꺼번에 만들지 않는다.

- `prompts/NN_이름.md`: 받은 지시 원문, 결과 요약, 다음 지시에 반영할 점. 같은 지시를 고쳐 다시 내렸다면 무엇을 왜 바꿨는지 적는다.
- `docs/AI_WORKLOG.md`: AI가 낸 오류와 고친 방법. 숨기지 않고 그대로 적는다.
- `docs/DECISIONS.md`: 새로 내린 결정과 포기한 대안.
- `docs/QA.md`: 점검한 항목, 결과, 확인하지 못한 항목.

## 코드 구조

```
src/app/                  Next.js 화면 진입점, PWA 설정(manifest.ts), 전역 스타일
src/components/           화면 UI (입장 화면, HUD, 조이스틱, 대체 화면, 글로 둘러보기)
src/game/core/            모든 공간이 함께 쓰는 공통 3D 시스템
src/game/spaces/<이름>/    공간별 풍경과 배치 (지금은 dullegil 하나)
src/lib/                  기기 저장(profile.ts), 환경 감지(webgl.ts)
public/                   서비스 워커, 오프라인 안내, 아이콘
tests/                    Playwright 자동 점검
scripts/                  화면 캡처, 아이콘 생성
```

### 새 공간을 만드는 방법

1. `src/game/spaces/<이름>/` 에 `createWorld()`, `Scene`, `environment` 를 만들고 `defineSpace()` 로 내보낸다. `dullegil/` 을 본보기로 삼는다.
2. `createWorld()` 가 돌려주는 `runtime` 에 땅 높이(`heightAt`), 걸을 수 있는 범위(`constrain`), 충돌체, 상호작용 대상, 출발 지점을 담는다.
3. `src/game/spaces/registry.ts` 에 등록한다.
4. 캐릭터, 카메라, 입력, HUD는 공통 시스템이 붙인다. 공간 쪽에서 다시 만들지 않는다.

상호작용 종류는 `src/game/core/types.ts` 의 `Interactable` 에 정의한다. 새 종류가 필요하면 타입과 `store.ts` 의 `interact()` 를 함께 고친다.

## 구현 원칙

- 모델 파일 대신 기본 도형과 코드로 만든다. 같은 모양이 여러 번 나오면 `buildInstanced()` 를 쓴다.
- 나무처럼 카메라를 가릴 수 있는 재질에는 `enhanceFoliage()` 를 적용한다.
- 매 프레임 바뀌는 값은 React 상태에 넣지 않는다. `input.ts`, `store.ts` 의 `live` 처럼 평범한 객체에 둔다.
- 키보드는 글자(`e.key`)가 아니라 자판 위치(`e.code`)로 읽는다. 한글 입력 상태에서도 동작해야 한다.
- 화면 글귀는 방문자의 말로 쓴다. 버튼 이름은 누르면 일어나는 일을 그대로 말한다.
- 한글 주석을 쓰고, 왜 그렇게 했는지를 적는다.

## 명령어

| 명령 | 용도 |
|---|---|
| `npm run dev` | 로컬 서버 (http://localhost:3000) |
| `npm run build` | 배포용 빌드 |
| `npm run lint` / `npm run typecheck` | 규칙 검사, 타입 검사 |
| `npm run test:e2e` | 자동 점검 (설치된 Chrome 사용) |
| `npm run capture` | 화면 캡처를 `docs/screenshots/` 에 저장 (서버가 켜져 있어야 함) |

점검용 주소 옵션: `?webgl=off`(대체 화면), `?view=text`(글로 둘러보기), `?quality=high|low`(화질 고정), `?spawn=view|sun|peak|rest|cairn`(출발 지점).

## 작업을 마쳤다고 말하기 전에

`npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:e2e` 를 돌리고, 화면이 바뀌었다면 `npm run capture` 로 찍어 직접 본다. 돌리지 못한 것이 있으면 못 했다고 보고한다.
