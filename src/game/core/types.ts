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
}

/** 방문자가 남긴 흔적이 기기에 저장되는 대상. */
export interface CairnInteractable extends InteractableBase {
  kind: "cairn";
  doneLabel: string;
}

export type Interactable = SeatInteractable | SignInteractable | CairnInteractable;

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
}

export interface SpaceModule<W extends { runtime: SpaceRuntime } = { runtime: SpaceRuntime }> {
  createWorld(): W;
  Scene: ComponentType<{ world: W }>;
  environment: EnvironmentPreset;
}

export interface SpaceInfo {
  id: SpaceId;
  name: string;
  timeOfDay: string;
  description: string;
  /** 아직 만들지 않은 공간은 false. */
  available: boolean;
  /** 방문자에게 드러내지 않는 공간. */
  hidden?: boolean;
}
