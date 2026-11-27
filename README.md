# 산넘어산

링크 하나로 걷는 온라인 남산. 가입도 설치도 없이, 새소리가 들리는 아침의 남산둘레길을 걷는다.

![남산둘레길 출발 지점](docs/screenshots/02-walk-desktop.png)

현재 단계는 **최초 프로토타입**이다. 네 개의 공개 공간 가운데 남산둘레길 하나와, 모든 공간이 함께 쓸 공통 3D 시스템을 만들었다. 아직 배포하지 않았다.

- 무엇을 왜 만드는지: [PRD.md](PRD.md)
- 어떤 결정을 내렸는지: [docs/DECISIONS.md](docs/DECISIONS.md)
- 무엇을 점검했는지: [docs/QA.md](docs/QA.md)
- AI와 어떻게 일했는지: [prompts/](prompts/), [docs/AI_WORKLOG.md](docs/AI_WORKLOG.md)

## 지금 할 수 있는 것

| 기능 | 설명 |
|---|---|
| 입장 | 옷 색(5가지)과 이름(선택)을 고르고 바로 걷는다. 이 기기에만 저장된다 |
| 걷기 | PC는 WASD·방향키, 모바일은 왼쪽 아래 조이스틱. 화면을 끌어 둘러본다 |
| 앉기 | 벤치 네 곳과 숲속 평상에 앉아 풍경을 본다 |
| 읽기 | 출발 지점의 안내판을 읽는다 |
| 돌 올리기 | 돌탑에 돌을 올린다. 올린 수가 기기에 남는다 |
| 소리 | 바람, 새 지저귐, 뻐꾸기. 음원 파일 없이 브라우저에서 합성한다. 끌 수 있다 |
| 글로 둘러보기 | 3D를 쓰기 어려운 환경에서 같은 길을 글과 버튼으로 둘러본다 |
| 홈 화면에 추가 | PWA 설정과 오프라인 안내 화면 |

## 실행 방법

Node.js 20.9 이상이 필요하다. (개발 환경: Node.js 24.21.0, npm 11.19.0, Windows 11)

```bash
npm install
npm run dev
```

브라우저에서 http://localhost:3000 을 연다.

같은 와이파이에 있는 휴대전화로 보려면 PC의 IP 주소로 접속한다(예: `http://192.168.0.10:3000`). 접속이 막히면 `next.config.ts` 에 `allowedDevOrigins` 설정이 필요할 수 있다.

| 명령 | 용도 |
|---|---|
| `npm run build` 후 `npm run start` | 배포와 같은 상태로 실행 (서비스 워커는 이때만 등록된다) |
| `npm run typecheck`, `npm run lint` | 타입 검사, 규칙 검사 |
| `npm run test:e2e` | 자동 점검 13건. PC에 설치된 Chrome을 쓴다 |
| `npm run capture` | 화면 캡처를 `docs/screenshots/` 에 저장 |

## 신규 기술 활용 표

2차 프로젝트 가이드의 기술 메뉴 가운데 실제로 쓴 것.

| 기술 | 어디에 썼나 | 확인할 파일 |
|---|---|---|
| Next.js | 서비스 전체의 뼈대 (App Router, 정적 사전 렌더링, 글꼴 자체 호스팅) | `src/app/`, `next.config.ts` |
| PWA | 홈 화면 추가용 매니페스트, 아이콘, 서비스 워커, 오프라인 안내 | `src/app/manifest.ts`, `public/sw.js`, `public/offline.html` |
| Playwright QA | 입장·걷기·상호작용·대체 경로를 자동으로 점검, 화면 캡처 | `tests/smoke.spec.ts`, `scripts/capture.mjs` |

가이드 메뉴에는 없지만 핵심인 기술: Three.js, React Three Fiber, Drei (브라우저 3D), Zustand (상태 관리), LocalStorage (기기 저장), Web Audio API (환경음 합성).

적용한 버전: Next.js 16.4.6, React 19.3.0, three 0.187.0, @react-three/fiber 9.8.2, @react-three/drei 10.7.9, zustand 5.1.0, TypeScript 5.9.3, @playwright/test 1.65.1.

## AI 사용 지도

| 단계 | 사람(기획자) | ChatGPT | Claude Code |
|---|---|---|---|
| 아이디어와 문제의식 | 제안, 결정 | 구조화, 반론 제시 | - |
| 아트 디렉션 | 선택지 중 결정 | 선택지와 추천안 제시 | 결정된 방향을 3D로 구현 |
| 작업 지시 | 검토 후 전달 | 최초 작업지시서 초안 | 지시 수행, 결과 보고 |
| 환경 점검과 프로젝트 생성 | - | - | 수행 |
| 3D 공간과 공통 시스템 | 결과물 확인, 판단 | - | 코드 작성, 화면 캡처로 자체 검수 |
| 설계 문서 | 검토, 승인 | - | 초안 작성 |
| 점검 | 실제 사용 경험 평가 (예정) | - | 자동 점검 작성과 실행 |

AI가 낸 오류와 고친 과정은 [docs/AI_WORKLOG.md](docs/AI_WORKLOG.md) 에 그대로 적었다.

## 폴더 구조

```
src/app/                  화면 진입점, PWA 설정, 전역 스타일
src/components/           입장 화면, HUD, 조이스틱, 대체 화면, 글로 둘러보기
src/game/core/            공통 3D 시스템 (캐릭터, 카메라, 입력, 상호작용, 하늘과 빛, 환경음)
src/game/spaces/dullegil/ 남산둘레길 (지형, 숲, 시설물, 원경)
src/lib/                  기기 저장, 환경 감지
public/                   서비스 워커, 오프라인 안내, 아이콘
tests/                    자동 점검
scripts/                  화면 캡처, 아이콘 생성
docs/                     결정 기록, 점검 기록, AI 작업 기록, 화면 캡처
prompts/                  AI에게 준 지시와 결과
```

공간을 하나 더 만들 때는 `src/game/spaces/` 에 폴더를 추가하고 등록하면 된다. 캐릭터와 카메라, 조작, 화면 UI는 공통 시스템이 그대로 붙는다. 자세한 방법은 [CLAUDE.md](CLAUDE.md) 에 있다.

## 외부 자원

| 자원 | 용도 | 출처와 라이선스 |
|---|---|---|
| Hahmlet (글꼴) | 제목 | Google Fonts, SIL Open Font License 1.1. 빌드할 때 내려받아 직접 제공한다 |
| Gowun Dodum (글꼴) | 본문 | Google Fonts, SIL Open Font License 1.1. 위와 같다 |

3D 모델, 이미지, 음원은 외부에서 가져온 것이 없다. 지형과 나무, 건물, 캐릭터는 코드로 만든 기본 도형이고, 소리는 브라우저에서 합성하며, 아이콘은 직접 그린 SVG에서 만들었다. 글꼴 라이선스는 배포 전에 Google Fonts 페이지에서 한 번 더 확인한다.

레퍼런스 서비스(기획 참고용, 코드나 에셋을 가져오지 않음): [온라인 사우나 고요](https://saunagoyo.com/), [온라인 절 산사](https://sansatemple.net/)

## 개인정보

서버로 보내는 방문자 정보가 없다. 이름, 옷 색, 소리 설정, 돌탑에 올린 돌의 수만 브라우저의 LocalStorage(`sanneomeosan:v1:profile`)에 저장한다.
