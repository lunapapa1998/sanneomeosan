import type { ComponentType } from "react";

/**
 * 공통 3D 시스템과 개별 공간 사이의 약속.
 * 공간은 "어디를 걸을 수 있고 무엇과 상호작용할 수 있는지"만 알려 주고,
 * 캐릭터 이동·카메라·조작·UI는 공통 시스템이 맡는다.
 */

export type SpaceId = "dullegil" | "library" | "cablecar" | "summit" | "beyond";

export interface XZ {
  x: number;
  z: number;
}

export interface CircleCollider {
  x: number;
  z: number;
  r: number;
}

interface InteractableBase {
  id: string;
  /** 다가갔을 때 보이는 행동 이름. 버튼과 안내 문구에 그대로 쓴다. */
  label: string;
  /**
   * 다가갔을 때 화면 읽기 프로그램에 전하는 한 문장(16차). 없으면 행동 이름만 전한다.
   * "돌 하나 올리기 할 수 있습니다."처럼 이름에 말을 덧붙여 어색해지지 않게, 필요한 곳만 문장을 따로 둔다.
   */
  invite?: string;
  x: number;
  z: number;
  /** 이 거리 안으로 들어오면 행동할 수 있다. */
  radius: number;
}

/** 앉아서 머무는 자리(벤치, 평상 등). */
export interface SeatInteractable extends InteractableBase {
  kind: "seat";
  exitLabel: string;
  /** 앉아 있는 동안 화면 아래에 보이는 한 줄. */
  restingLine: string;
  seat: { x: number; y: number; z: number; heading: number };
}

/** 글을 읽는 대상(안내판 등). */
export interface SignInteractable extends InteractableBase {
  kind: "sign";
  title: string;
  body: string[];
  /** 읽던 글을 덮는 버튼의 이름. 없으면 "안내판 덮기". */
  closeLabel?: string;
}

/** 방문자가 남긴 흔적이 기기에 저장되는 대상. */
export interface CairnInteractable extends InteractableBase {
  kind: "cairn";
  doneLabel: string;
  /** 아래 메뉴로 왔을 때 설 자리(돌탑의 앞). */
  stand?: { x: number; z: number; heading: number };
  /** 돌을 올릴 때 날다람쥐가 곁에서 건네는 말의 풀(17차). 올릴 때마다 하나를 고르고, 바로 앞의 말은 다시 고르지 않는다. */
  cheers?: readonly string[];
  /** 돌탑을 쓰기 시작할 때(돌탑 창이 뜰 때) 한 번 건네는 말(17차). */
  welcome?: string;
}

/** 기준점. 캐릭터가 자리 잡는 곳이며, 카메라 구도도 이 점을 기준으로 잡는다. heading의 정면이 +z. */
export interface Anchor {
  x: number;
  y: number;
  z: number;
  heading: number;
}

/**
 * 활동 중의 카메라 구도("활동에 따른 카메라 전환").
 * 위치와 시선은 기준점 기준의 [오른쪽, 위, 앞] 좌표다.
 */
export interface CameraShot {
  offset: [number, number, number];
  look: [number, number, number];
  fov?: number;
  /** 화면을 밀어 둘러볼 수 있는 범위(라디안, 좌우 각각). 없으면 고정 구도. */
  yawRange?: number;
  /** 위아래로 둘러볼 수 있는 범위(라디안, 위아래 각각). */
  pitchRange?: number;
  /**
   * 화면에 담아도 되는 좌우 전체 각도(라디안). 정해 두면 화면의 양 끝이 이 범위를 넘지 않게 둘러보기를 막는다
   * (화면이 넓을수록 덜 돌아간다). 실제 사진을 원경으로 쓸 때, 사진에 담기지 않은 곳을 보여 주지 않기 위한 값이다.
   */
  viewSpan?: number;
}

/**
 * 공간이 정의하는 활동(눕기, 창가에 앉기, 케이블카 타기, 야경 보기 등).
 * 다가가서 시작하면 캐릭터가 기준점에 자리 잡고, 카메라가 구도를 바꾸고,
 * 그 공간의 Overlay가 `activity` 이름을 보고 필요한 화면(타이머 등)을 띄운다.
 */
export interface ActivityInteractable extends InteractableBase {
  kind: "activity";
  /** 공간이 붙인 활동 이름. 예: "forest-bed" */
  activity: string;
  exitLabel: string;
  /** 활동 중 화면 아래에 보이는 한 줄(없어도 된다). */
  restingLine?: string;
  /** 캐릭터 자세. hidden은 캐릭터를 그리지 않는다(1인칭 구도일 때). relax·lotus·hug 는 바닥에 앉는 명상 자세다. */
  pose: "sit" | "lie" | "stand" | "hidden" | FloorPose;
  /** 누울 때 등받이가 세워진 각도(라디안). 0이면 완전히 눕는다. */
  recline?: number;
  /** 이 활동을 하는 동안 손에 드는 행동 소품. */
  prop?: "book" | "camera";
  /** 움직이는 탈것이면 공간이 매 프레임 이 값을 직접 바꾼다. */
  anchor: Anchor;
  /** 기준점이 움직일 때 캐릭터가 늦지 않고 딱 붙어 따라가게 한다. */
  rigid?: boolean;
  shot?: CameraShot;
  /** true면 걸으려 해도 저절로 일어나지 않는다(탑승 중 등). 끝내려면 leaveActivity()를 부른다. */
  locked?: boolean;
  /**
   * true면, 아래 행동 메뉴로 멀리서 이 활동을 열었을 때 마친 뒤 누르기 전의 자리로 돌아간다.
   * 풍경을 잠시 바라보는 활동(야경 감상)에 쓴다. 직접 걸어와서 시작했다면 그 자리에 그대로 선다.
   */
  returnAfter?: boolean;
}

/**
 * 바닥에 앉는 명상 자세(16차). relax 편하게 앉기(다리를 앞으로 나란히 뻗고 손으로 뒤를 짚음),
 * lotus 가부좌(다리를 앞에서 포개고 손은 무릎 위), hug 무릎 감싸 안기(무릎을 세우고 두 팔로 감쌈, 고개는 살짝 들어 풍경을 봄).
 */
export type FloorPose = "relax" | "lotus" | "hug";
export const FLOOR_POSES: readonly FloorPose[] = ["relax", "lotus", "hug"];

/** 다가가서 누르면 공간이 등록한 함수(SpaceModule.actions)를 부르는 대상. */
export interface ActionInteractable extends InteractableBase {
  kind: "action";
  action: string;
  /** 아래 메뉴로 왔을 때 설 자리(사물의 앞). 없으면 사물의 자리로 간다. */
  stand?: { x: number; z: number; heading: number };
}

export type Interactable = (
  | SeatInteractable
  | SignInteractable
  | CairnInteractable
  | ActivityInteractable
  | ActionInteractable
) & {
  /** false로 바꾸면 잠시 반응하지 않는다(예: 케이블카가 승강장에 없을 때). 기본은 켜짐. */
  enabled?: boolean;
};

export type AmbienceScene = "forest" | "library" | "dusk" | "night" | "street" | "silent";

/** 공간이 공통 시스템에 제공하는 실행 정보. */
export interface SpaceRuntime {
  heightAt(x: number, z: number): number;
  /** 걸을 수 있는 범위 밖이면 가장 가까운 안쪽 지점으로 되돌린다. */
  constrain(x: number, z: number, out: XZ): XZ;
  colliders: CircleCollider[];
  interactables: Interactable[];
  spawn: { x: number; z: number; heading: number };
  /** 점검용 출발 지점. 주소에 ?spawn=이름 을 붙이면 그 자리에서 시작한다. */
  anchors?: Record<string, { x: number; z: number; heading: number }>;
  /**
   * 날다람쥐(남산의 터줏대감)가 머무는 자리. 정해 준 공간에만 나타난다.
   * y 를 주면 그 높이에(책상 위 등), 없으면 땅 위에 있다. rest 는 쉴 때의 모습(sleep 엎드려 잠, sit 앉아 있음).
   */
  squirrel?: {
    x: number;
    z: number;
    y?: number;
    heading: number;
    rest: "sleep" | "sit";
    /** 이 거리 안으로 여행자가 처음 들어오면 한 번 다가와 말을 건다. 기본 7.5. */
    range?: number;
    /** 이 거리 안에서는 여행자가 날다람쥐를 부를 수 있다. 걸어서 곁에 갈 수 없는 자리라면 넓게 준다. 기본 2.6. */
    callRange?: number;
    /** 곁에 떨어져 있는 간식 부스러기의 자리. 있으면 쉬는 동안 가끔 다가가 주워 먹는다(배경 연출). */
    crumbs?: XZ[];
  };
}

/** 공간마다 고정된 시간대의 빛과 하늘. */
export interface EnvironmentPreset {
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  sunColor: string;
  /** 태양을 향하는 방향. */
  sunDirection: [number, number, number];
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  /** 그림자가 덮어야 하는 범위의 절반 크기. */
  shadowExtent: number;
  /**
   * 18차(디자인 고도화): 하늘에 천천히 흐르는 구름의 양(0이면 없음, 1이면 하늘을 꽤 덮음). 밤하늘처럼 구름이 없어야 하면 비워 둔다.
   * 하늘 셰이더 안에서 계산하므로 모델이나 그림 파일을 더하지 않는다.
   */
  clouds?: number;
  /** 구름의 밝은 쪽 색. 없으면 흰색. */
  cloudColor?: string;
  /** 그림자 가장자리의 부드러움(PCF 표본 반지름). 없으면 1(예전 그대로의 또렷한 그림자). */
  shadowSoftness?: number;
  /** 그림자의 짙기(0~1). 없으면 1. 낮을수록 그림자 속도 밝고 포근하다. */
  shadowStrength?: number;
}

export interface SpaceModule<W extends { runtime: SpaceRuntime } = { runtime: SpaceRuntime }> {
  createWorld(): W;
  /** 3D 풍경. Canvas 안에 그려진다. */
  Scene: ComponentType<{ world: W }>;
  /** 기본 하늘과 빛. 계절처럼 바뀌어야 하면 useGame.getState().setEnvironment()로 덮어쓴다. */
  environment: EnvironmentPreset;
  ambience: AmbienceScene;
  /** 이 공간에서만 쓰는 화면 UI(타이머, 입력 폼 등). HUD 위에 그려지는 일반 React 컴포넌트. */
  Overlay?: ComponentType;
  /** "action" 상호작용이 부르는 함수들. */
  actions?: Record<string, () => void>;
  /** 공간을 떠날 때 정리할 것(타이머 멈추기 등). */
  onLeave?: () => void;
  /** 글로 둘러보기에 들어가는 이 공간의 내용. 3D 없이도 핵심 기능을 쓸 수 있게 한다. */
  Tour?: ComponentType;
}

export interface SpaceInfo {
  id: SpaceId;
  name: string;
  timeOfDay: string;
  /** 다섯 가지 핵심 경험의 동사. 비우다, 채우다, 만나다, 남기다, 넓히다. */
  verb: string;
  /** 공간 카피(두 줄). */
  copy: [string, string];
  /** 대표 콘텐츠 이름. */
  feature: string;
  /** 장소 카드의 한 줄 소개. */
  intro: string;
  /** 아직 만들지 않은 공간은 false. */
  available: boolean;
  /** 공간 선택 메뉴의 공개 공간 목록에 넣지 않는 공간. */
  hidden?: boolean;
}
