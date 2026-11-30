import type * as THREE from "three";
import { input } from "@/game/core/input";
import { damp, lerp, smoothstep } from "@/game/core/math";
import { live, useGame } from "@/game/core/store";
import { CABLECAR_TEXT as T } from "./content";
import { CRUISE_SECONDS, rideLive, useCablecar, type RidePhase, type RideStage, type RideView, type Station } from "./state";
import { cabinFloorY, DOCK_LOWER_Z, DOCK_UPPER_Z, HANG, LINE_X, RIDE_ACTIVITY, RIDE_X, type RideRig } from "./world";

/**
 * 케이블카의 움직임. 실제 케이블카의 물리(줄의 장력, 흔들림)는 흉내 내지 않고,
 * 정해진 줄을 따라 "문이 닫히고 → 천천히 출발해 → 일정하게 가다가 → 느려지며 도착하고 → 문이 열리는" 순서만 만든다.
 *
 * 공통 시스템과의 약속(types.ts): 탑승은 "activity" 상호작용이고, 그 기준점(anchor)을 여기서 매 프레임 옮긴다.
 * 캐릭터는 기준점에 붙어 따라오고, 카메라는 기준점 기준의 구도(shot)를 쓴다.
 * 내릴 때는 기준점을 승강장 위로 옮긴 다음 leaveActivity()를 불러 캐릭터를 돌려준다.
 */

/** 장면이 넘겨주는 움직이는 물체들. */
export interface RideParts {
  /** 방문자가 타는 객차와 맞은편 줄의 객차. 원점은 줄을 잡은 자리다. */
  cabinA: THREE.Object3D | null;
  cabinB: THREE.Object3D | null;
  /** 타는 객차의 문짝 네 개: [아래 승강장 쪽 +x, -x, 위 승강장 쪽 +x, -x] */
  gates: (THREE.Object3D | null)[];
  wheels: (THREE.Object3D | null)[];
}

const TRAVEL = DOCK_LOWER_Z - DOCK_UPPER_Z;
const WHEEL_RADIUS = LINE_X;
const DOOR_SECONDS = 1.1;
/** 타고 나서 출발하기까지. 캐릭터가 객차 안에 자리 잡을 시간이다. */
const CLOSE_WAIT = 1.6;
/** 도착한 뒤 아무것도 누르지 않아도 이만큼 지나면 내린다(화면 UI를 숨긴 채 타도 갇히지 않게). */
const AUTO_EXIT = 7;
const EXIT_SECONDS = 2.3;
/**
 * 내릴 때 객차 한가운데에서 승강장 안쪽까지 가는 거리.
 * 내린 뒤의 추적 카메라는 캐릭터 뒤 8~10m에 놓인다. 이 거리가 짧으면 카메라가 객차 지붕 너머에 걸려
 * 지붕과 큰 바퀴가 화면을 가리므로, 카메라가 객차보다 앞에 오도록 충분히 걸어 나온다.
 */
const EXIT_FORWARD = 9;
/** 문을 지난 뒤 승강장 가운데 쪽으로 비켜서는 거리. 내린 뒤의 카메라가 객차에 가리지 않게 한다. */
const EXIT_SIDE = 1.9;
const SWING = (Math.PI / 2) * 0.97;

interface ViewSpec {
  offset: [number, number, number];
  look: [number, number, number];
  fov: number;
}

/**
 * 탑승 중의 구도 두 가지. 첫 값은 서쪽(-)·동쪽(+)으로 적는다.
 * 올라갈 때와 내려갈 때 캐릭터가 반대쪽을 보므로, 실제로 넣을 때 방향에 맞춰 부호를 바꾼다.
 * - outside(기본): 객차 뒤 바깥쪽 위에서 따라간다. 3인칭 그대로, 객차에 탄 내 캐릭터와 풍경이 함께 보인다.
 *   철탑과 승강장 기둥을 피하려고 줄 바깥(동쪽)에 두고, 객차 너머로 해가 지는 서쪽을 본다.
 * - inside: 객차 안에 선 눈높이. 캐릭터가 화면을 가리지 않도록 이때만 캐릭터를 그리지 않는다.
 *   해가 지는 서쪽으로 살짝 틀어 둔다.
 */
const VIEWS: Record<RideView, ViewSpec> = {
  outside: { offset: [2.6, 3, -8.2], look: [-0.3, 1.6, 4], fov: 54 },
  inside: { offset: [0, 1.66, 0.35], look: [-1.6, 1.5, 8.6], fov: 66 },
};

/**
 * 18차 후속: 타는 중 "여행자와 함께" 찍는 구도. 객차(폭 2.4m, 길이 3.4m) 안 앞쪽 모서리, 눈높이보다 조금 높은 곳에서
 * 가운데에 선 여행자를 바라본다. 여행자는 가는 쪽을 보고 서 있으므로 얼굴이 보이고, 뒤로 창과 지나온 비탈이 담긴다.
 */
const SELFIE: ViewSpec = { offset: [0.88, 1.86, 1.48], look: [0, 0.9, -0.25], fov: 76 };

/** 세로 화면은 좌우가 좁다. 객차가 화면 밖으로 밀려나지 않게 바깥 구도를 가운데 쪽으로 당긴다. */
const OUTSIDE_PORTRAIT: ViewSpec = { offset: [1.9, 3.3, -9.8], look: [-0.7, 1.9, 3], fov: 54 };

function cabinZ(u: number): number {
  return lerp(DOCK_LOWER_Z, DOCK_UPPER_Z, u);
}

export function stepRide(rig: RideRig, parts: RideParts, rawDt: number, time: number, calm: boolean, portrait: boolean): void {
  const dt = Math.min(rawDt, 0.05);
  const game = useGame.getState();
  const st = useCablecar.getState();
  const r = rideLive;
  const riding = game.phase === "playing" && game.activity === RIDE_ACTIVITY && game.seatedId !== null;
  let phase: RidePhase = st.phase;
  let station: Station = st.station;
  let direction = 0;
  r.speed = 0;

  if (phase === "docked") {
    r.door = Math.min(1, r.door + dt / DOOR_SECONDS);
    r.cooldown = Math.max(0, r.cooldown - dt);
    if (riding) {
      phase = "closing";
      r.timer = 0;
      r.progress = 0;
      r.away = 0;
      st.patch({ phase, withRider: true, stage: "depart", exitRequested: false });
    } else {
      // 방문자가 케이블카 없는 승강장에 서 있으면(주소 옵션으로 건너뛴 경우 등) 빈 차를 보내 준다.
      const here: Station = live.playerZ < 0 ? "upper" : "lower";
      r.away = game.phase === "playing" && here !== station ? r.away + dt : 0;
      if (r.away > 1.5) {
        phase = "closing";
        r.timer = 0;
        r.progress = 0;
        r.away = 0;
        st.patch({ phase, withRider: false, stage: "depart" });
        game.showToast(T.ride.calling);
      }
    }
  } else if (phase === "closing") {
    r.timer += dt;
    r.door = Math.max(0, r.door - dt / DOOR_SECONDS);
    if (r.timer >= CLOSE_WAIT && r.door <= 0) {
      phase = "moving";
      st.patch({ phase });
    }
  } else if (phase === "moving") {
    // 양 끝에서는 느리고 가운데에서는 일정하다.
    const edge = Math.min(r.progress, 1 - r.progress);
    const ease = 0.16 + 0.84 * smoothstep(0, 0.075, edge);
    // 17차: 건너뛰기를 고르면 아주 빠르게(약 5초) 건너간다. 차는 줄을 따라 그대로 움직이므로 순간이동하지 않는다.
    const boost = st.withRider ? (st.skip ? 11 : st.fast ? 2.2 : 1) : 3;
    r.speed = ease * boost;
    direction = station === "lower" ? 1 : -1;
    r.progress = Math.min(1, r.progress + (dt * r.speed) / CRUISE_SECONDS);
    r.u = station === "lower" ? r.progress : 1 - r.progress;
    const stage: RideStage = r.progress < 0.07 ? "depart" : r.progress < 0.8 ? "cruise" : "approach";
    if (stage !== st.stage) st.patch({ stage });
    if (r.progress >= 1) {
      station = station === "lower" ? "upper" : "lower";
      phase = "opening";
      st.patch({ phase, station });
      if (st.skip) st.setSkip(false);
    }
  } else if (phase === "opening") {
    r.door = Math.min(1, r.door + dt / DOOR_SECONDS);
    if (r.door >= 1) {
      if (st.withRider && riding) {
        phase = "arrived";
        r.timer = 0;
        st.patch({ phase });
      } else {
        phase = "docked";
        r.progress = 0;
        r.cooldown = 0.4;
        st.patch({ phase, withRider: false, exitRequested: false });
      }
    }
  } else if (phase === "arrived") {
    r.timer += dt;
    // 18차 후속(지시 16): 순간 담기를 하는 동안에는 도착해도 저절로 내리지 않는다(예전에는 7초 뒤 촬영 중에도 내려졌다).
    // 창을 닫은 뒤 2초쯤 여유를 두고 평소대로 내린다.
    if (live.snapOpen) r.timer = Math.min(r.timer, AUTO_EXIT - 2);
    if (!riding) {
      phase = "docked";
      r.progress = 0;
      st.patch({ phase, withRider: false, exitRequested: false });
    } else if (st.exitRequested || r.timer > AUTO_EXIT) {
      phase = "exiting";
      r.exit = 0;
      st.patch({ phase });
    }
  } else if (phase === "exiting") {
    r.exit = Math.min(1, r.exit + dt / EXIT_SECONDS);
  }

  // ---------- 기준점: 캐릭터가 서는 자리 ----------
  const z = cabinZ(r.u);
  const floorY = cabinFloorY(z);
  // 도착한 뒤에는 방금 온 방향을, 그 밖에는 이제 갈 방향을 본다.
  const justArrived = phase === "opening" || phase === "arrived" || phase === "exiting";
  const goingUp = justArrived ? station === "upper" : station === "lower";
  const forward = goingUp ? -1 : 1;
  const out = phase === "exiting" ? r.exit : 0;
  const a = rig.anchor;
  // 먼저 문을 똑바로 지나고, 그다음 옆으로 비켜선다.
  a.x = RIDE_X - Math.sign(RIDE_X) * EXIT_SIDE * smoothstep(0.5, 1, out);
  a.y = floorY;
  a.z = z + forward * EXIT_FORWARD * smoothstep(0, 1, out);
  a.heading = goingUp ? Math.PI : 0;

  if (phase === "exiting" && (r.exit >= 1 || !riding)) {
    // 기준점이 승강장 위에 있을 때 캐릭터를 돌려준다. 이후로는 평소처럼 걷는다.
    if (riding) {
      game.leaveActivity();
      game.showToast(station === "upper" ? T.ride.leftUpper : T.ride.leftLower);
    }
    phase = "docked";
    r.exit = 0;
    r.progress = 0;
    r.cooldown = 1.6;
    st.patch({ phase, withRider: false, exitRequested: false });
  }

  // ---------- 카메라 구도 ----------
  // 18차 후속(지시 16): 타는 동안 "여행자와 함께" 담으면 객차 안 앞쪽 모서리에서 여행자를 바라보는 구도로 바꾼다.
  // 예전에는 안에서 보기(1인칭)에서 여행자를 숨긴 채 찍혀 빈 객차만 나왔다. 여행자 뒤로 객차의 창과 지나온 남산이 담긴다.
  const selfie = riding && live.snapPortrait;
  const view = selfie ? SELFIE : st.view === "outside" && portrait ? OUTSIDE_PORTRAIT : VIEWS[st.view];
  const side = goingUp ? -1 : 1;
  // 타고 있지 않을 때는 바로 맞춰 두고, 타는 중에 시점을 바꾸면 부드럽게 옮긴다.
  const k = riding ? damp(3.2, dt) : 1;
  const s = rig.shot;
  s.offset[0] = lerp(s.offset[0], view.offset[0] * side, k);
  s.offset[1] = lerp(s.offset[1], view.offset[1], k);
  s.offset[2] = lerp(s.offset[2], view.offset[2], k);
  s.look[0] = lerp(s.look[0], view.look[0] * side, k);
  s.look[1] = lerp(s.look[1], view.look[1], k);
  s.look[2] = lerp(s.look[2], view.look[2], k);
  s.fov = lerp(s.fov, view.fov, k);
  // 안에서 볼 때는 캐릭터를 숨긴다. 카메라가 객차 안으로 거의 들어온 뒤에 숨겨야 밖에서 사라지는 모습이 보이지 않는다.
  const firstPerson = !selfie && st.view === "inside" && Math.abs(s.offset[2] - VIEWS.inside.offset[2]) < 0.9;
  rig.boardLower.pose = firstPerson ? "hidden" : "stand";
  rig.boardUpper.pose = firstPerson ? "hidden" : "stand";

  // 탑승 중에는 걸을 수 없으므로, 방향키를 둘러보기에 쓴다(마우스 없이도 시점을 바꿀 수 있게).
  if (riding) {
    const keys = input.keys;
    const turn = (keys.has("ArrowRight") || keys.has("KeyD") ? 1 : 0) - (keys.has("ArrowLeft") || keys.has("KeyA") ? 1 : 0);
    const tilt = (keys.has("ArrowDown") || keys.has("KeyS") ? 1 : 0) - (keys.has("ArrowUp") || keys.has("KeyW") ? 1 : 0);
    if (turn !== 0) input.lookDX += turn * 230 * dt;
    if (tilt !== 0) input.lookDY += tilt * 200 * dt;
  }

  // ---------- 탈 수 있는 때 ----------
  const open = phase === "docked" && r.cooldown <= 0 && r.door > 0.9;
  rig.boardLower.enabled = open && station === "lower";
  rig.boardUpper.enabled = open && station === "upper";

  // ---------- 객차·문·바퀴 ----------
  const sway = calm ? 0 : Math.sin(time * 0.9) * 0.006 * Math.min(1, r.speed);
  if (parts.cabinA) {
    parts.cabinA.position.set(RIDE_X, floorY + HANG, z);
    parts.cabinA.rotation.z = sway;
  }
  if (parts.cabinB) {
    // 맞은편 객차는 반대로 움직여서 가운데에서 엇갈린다.
    const zB = cabinZ(1 - r.u);
    parts.cabinB.position.set(-RIDE_X, cabinFloorY(zB) + HANG, zB);
    parts.cabinB.rotation.z = -sway;
  }
  const atLower = r.u < 0.5;
  const lowerOpen = atLower ? smoothstep(0, 1, r.door) : 0;
  const upperOpen = atLower ? 0 : smoothstep(0, 1, r.door);
  const g = parts.gates;
  if (g[0]) g[0].rotation.y = -SWING * lowerOpen;
  if (g[1]) g[1].rotation.y = SWING * lowerOpen;
  if (g[2]) g[2].rotation.y = SWING * upperOpen;
  if (g[3]) g[3].rotation.y = -SWING * upperOpen;
  if (direction !== 0) {
    const spin = ((direction * r.speed * TRAVEL) / CRUISE_SECONDS / WHEEL_RADIUS) * dt;
    for (const wheel of parts.wheels) if (wheel) wheel.rotation.y += spin;
  }
}
