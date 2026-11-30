"use client";

import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { prefersReducedMotion } from "@/lib/webgl";
import { input } from "./input";
import { foliageClear, foliageFade, foliageTarget } from "./instancing";
import { clamp, damp, lerp, wrapAngle } from "./math";
import { SELF_NAME } from "./Player";
import { live, useGame } from "./store";
import type { CameraShot, SpaceRuntime } from "./types";

const DEFAULT_PITCH = 0.15;
const DEFAULT_DISTANCE = 8.6;
/** 캐릭터를 화면 아래쪽 1/3에 두고 풍경을 넓게 보여 주기 위한 높이. */
const LOOK_LIFT = 2.6;
const MIN_HORIZONTAL_FOV = THREE.MathUtils.degToRad(46);

const followPos = new THREE.Vector3();
const followLook = new THREE.Vector3();
const shotPos = new THREE.Vector3();
const shotLook = new THREE.Vector3();
const dir = new THREE.Vector3();
const right = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const viewInverse = new THREE.Matrix4();

/**
 * 점검용: 주소에 ?peek=오른쪽,위,앞 을 붙이면 활동 중 카메라를 그 자리로 옮겨 캐릭터의 자세를 바깥에서 본다.
 * 자세와 가구 크기를 눈으로 확인하려는 것이며 평소 화면에는 영향이 없다.
 */
let peek: [number, number, number] | null | undefined;
function peekOffset() {
  if (peek === undefined) {
    const raw = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("peek");
    const v = raw ? raw.split(",").map(Number) : [];
    peek = v.length === 3 && v.every(Number.isFinite) ? [v[0], v[1], v[2]] : null;
  }
  return peek;
}

/**
 * 18h(지시 8: 명상 캐릭터 가시성): 명상 구도(live.focus)의 카메라 자리를 고른다.
 * 예전에는 언제나 여행자의 앞쪽 오른편 비스듬한 곳(정면 3/4)에 카메라를 두었고, 고정 구도라 잎의 비침도 꺼 두었다.
 * 그래서 그 방향에 덤불·나무·울타리·평상이 있으면 앉은 몸과 자세가 그대로 가려졌다.
 * 이제 같은 거리의 몇 자리(왼편 3/4, 조금 높은 곳, 정면, 조금 더 가까운 곳 …)를 정해진 순서로 살펴,
 * 카메라에서 여행자의 몸(가슴·머리·발·두 무릎)으로 곧게 그은 선을 가로막는 것이 가장 적은 자리를 쓴다.
 * 나무와 덤불은 그대로 두고 카메라만 옮긴다. 남는 잎은 시선이 지나는 길목만 비운다(foliageClear).
 * 명상을 시작하거나 자리가 바뀔 때만 잰다(매 프레임 재지 않는다).
 */
const ray = new THREE.Raycaster();
const rayFrom = new THREE.Vector3();
const rayAim = new THREE.Vector3();
const rayDir = new THREE.Vector3();
/** 여행자의 몸에서 보여야 하는 곳(기준점의 [오른쪽, 위, 앞]): 가슴, 머리, 앞으로 뻗은 발, 양 무릎. 바닥에 앉은 몸에 맞춘 높이다. */
const BODY_POINTS: readonly (readonly [number, number, number])[] = [
  [0, 0.5, 0],
  [0, 0.95, 0.02],
  [0, 0.16, 0.5],
  [0.28, 0.3, 0.25],
  [-0.28, 0.3, 0.25],
];
const DEG = Math.PI / 180;

/** 맞은 것이 시선을 가리는 것인지: 단단한 것(solid), 시선이 지나면 비워지는 잎(leaf), 셈하지 않음(null). */
function blocker(object: THREE.Object3D): "solid" | "leaf" | null {
  const mesh = object as THREE.Mesh;
  if (!mesh.isMesh) return null;
  for (let o: THREE.Object3D | null = object; o; o = o.parent) if (!o.visible || o.name === SELF_NAME) return null;
  const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material | undefined;
  if (!material || !material.visible) return null;
  // 빛줄기·안개처럼 비쳐 보이는 것은 가리지 않는다.
  if (material.transparent && (material.opacity < 0.6 || !material.depthWrite)) return null;
  return material.userData.seeThrough ? "leaf" : "solid";
}

/** 이보다 큰 한 덩어리(땅, 흙길, 먼 산과 도시)는 선을 긋지 않고 땅 높이로 따로 잰다(큰 덩어리에 선을 그으면 느리다). */
const LARGE_RADIUS = 30;
const _scale = new THREE.Vector3();

/** 선을 그어 볼 사물: 보이는 메시 가운데 큰 한 덩어리를 뺀 것. 나무·덤불·풀처럼 여럿을 한 번에 그리는 것(인스턴스)은 그대로 넣는다. */
function blockersIn(scene: THREE.Object3D): THREE.Object3D[] {
  const list: THREE.Object3D[] = [];
  scene.traverseVisible((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!(mesh as THREE.InstancedMesh).isInstancedMesh) {
      const g = mesh.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      mesh.getWorldScale(_scale);
      if ((g.boundingSphere?.radius ?? 0) * Math.max(_scale.x, _scale.y, _scale.z) > LARGE_RADIUS) return;
    }
    list.push(o);
  });
  return list;
}

/** 카메라 자리 from 에서 여행자의 몸이 얼마나 가려지는지(가린 곳의 수, 잎은 가볍게). 언덕이 가리는지는 땅 높이로 잰다. */
function hiddenScore(
  objects: THREE.Object3D[],
  camera: THREE.Camera,
  runtime: SpaceRuntime,
  from: THREE.Vector3,
  a: { x: number; y: number; z: number; heading: number },
): number {
  const sin = Math.sin(a.heading);
  const cos = Math.cos(a.heading);
  let score = 0;
  ray.camera = camera;
  for (const p of BODY_POINTS) {
    rayAim.set(a.x + cos * p[0] + sin * p[2], a.y + p[1], a.z - sin * p[0] + cos * p[2]);
    // 땅: 선 위의 몇 곳이 땅보다 낮으면(언덕이 가로막으면) 가린 것으로 본다.
    let underground = false;
    for (let k = 1; k < 8 && !underground; k++) {
      rayDir.lerpVectors(from, rayAim, k / 8);
      if (rayDir.y < runtime.heightAt(rayDir.x, rayDir.z) - 0.04) underground = true;
    }
    if (underground) {
      score += 1;
      continue;
    }
    rayDir.subVectors(rayAim, from);
    const length = rayDir.length();
    if (length < 0.6) continue;
    ray.set(from, rayDir.divideScalar(length));
    ray.near = 0.05;
    ray.far = length - 0.25;
    for (const hit of ray.intersectObjects(objects, false)) {
      const kind = blocker(hit.object);
      if (!kind) continue;
      score += kind === "leaf" ? 0.35 : 1;
      break;
    }
  }
  return score;
}

/** 살펴볼 카메라 자리(기준점의 [오른쪽, 위, 앞]). 앞의 것일수록 먼저 고른다(처음 것이 원래의 정면 3/4 구도). */
function focusCandidates(base: readonly [number, number, number]): [number, number, number][] {
  const [r, up, f] = base;
  const radius = Math.hypot(r, f);
  const angle = Math.atan2(r, f);
  const at = (turn: number, height: number, k: number): [number, number, number] => [Math.sin(turn) * radius * k, height, Math.cos(turn) * radius * k];
  return [
    [r, up, f],
    at(-angle, up, 1),
    at(angle, up + 1.2, 1),
    at(-angle, up + 1.2, 1),
    at(0, up + 0.5, 1),
    at(angle + 28 * DEG, up, 1),
    at(-angle - 28 * DEG, up, 1),
    at(angle, up - 0.2, 0.7),
    at(-angle, up - 0.2, 0.7),
    at(angle + 28 * DEG, up + 1.2, 1),
    at(-angle - 28 * DEG, up + 1.2, 1),
    at(0, up + 1.6, 0.75),
    at(angle, up + 2.4, 0.85),
    at(-angle, up + 2.4, 0.85),
  ];
}

/** 가장 덜 가려지는 자리. 똑같이 가려지면 앞의 것(원래 구도에 가까운 것). 땅속이나 땅에 붙은 자리는 쓰지 않는다. */
function pickFocusOffset(
  base: readonly [number, number, number],
  a: { x: number; y: number; z: number; heading: number },
  scene: THREE.Object3D,
  camera: THREE.Camera,
  runtime: SpaceRuntime,
): [number, number, number] {
  const sin = Math.sin(a.heading);
  const cos = Math.cos(a.heading);
  const list = focusCandidates(base);
  const objects = blockersIn(scene);
  let best = list[0];
  let bestScore = Infinity;
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    rayFrom.set(a.x + cos * o[0] + sin * o[2], a.y + o[1], a.z - sin * o[0] + cos * o[2]);
    if (rayFrom.y < runtime.heightAt(rayFrom.x, rayFrom.z) + 0.45) continue;
    const hidden = hiddenScore(objects, camera, runtime, rayFrom, a);
    // 하나도 가리지 않는 자리를 찾으면 거기서 멈춘다(순서가 곧 선호다).
    if (hidden === 0) return o;
    const score = hidden + i * 0.02;
    if (score < bestScore) {
      bestScore = score;
      best = o;
    }
  }
  return best;
}

/**
 * 3인칭 추적 카메라 + 활동별 구도.
 * - 평소: 캐릭터 뒤를 따라간다. 드래그로 둘러볼 수 있고, 손을 떼고 걸으면 천천히 뒤로 돌아온다
 *   (조이스틱 하나만으로도 방향을 바꿀 수 있게 하기 위한 동작).
 * - 활동 중: 공간이 정한 구도(CameraShot)로 부드럽게 옮겨 간다. 허용된 범위 안에서 둘러볼 수 있다.
 */
export function FollowCamera({ runtime }: { runtime: SpaceRuntime }) {
  const size = useThree((s) => s.size);
  const cam = useRef({
    ready: false,
    yaw: 0,
    pitch: 0.2,
    userPitch: DEFAULT_PITCH,
    distance: 12.5,
    userDistance: DEFAULT_DISTANCE,
    tx: 0,
    ty: 0,
    tz: 0,
    settle: 0,
    wasPlaying: false,
    wasHeld: false,
    calm: prefersReducedMotion(),
    blend: 0,
    shotYaw: 0,
    shotPitch: 0,
    shotFov: 0,
    /** 18h: 명상 구도의 무게(0..1). 이 동안에는 잎의 비침을 끄지 않고 시선의 길목만 비운다. */
    focusWeight: 0,
  });
  /** 18h: 명상 구도에서 고른 카메라 자리(target)와, 부드럽게 따라가는 지금의 자리(offset). 어디서 잰 것인지도 적어 둔다. */
  const focus = useRef({
    ready: false,
    base: null as CameraShot | null,
    x: 0,
    z: 0,
    heading: 0,
    at: -Infinity,
    target: new THREE.Vector3(),
    offset: new THREE.Vector3(),
  });

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const c = cam.current;
    const game = useGame.getState();
    const playing = game.phase === "playing";
    const held = !!game.seatedId;
    // 점검용 ?peek 는 바닥에 앉은 명상 자세(16차)에도 쓴다. 이때의 기준점은 여행자가 앉은 자리다.
    const onFloor = live.pose === "relax" || live.pose === "lotus" || live.pose === "hug";
    const peeking = live.shot || onFloor ? peekOffset() : null;
    const now = state.clock.elapsedTime;
    const camera = state.camera as THREE.PerspectiveCamera;
    // 18h: 명상 구도는 여행자를 가리지 않는 카메라 자리를 골라 쓴다(pickFocusOffset). 자리를 잡거나 옮길 때만 다시 잰다.
    const f = focus.current;
    const focusing = !peeking && !live.shot && held && !!live.focus;
    if (focusing && live.focus) {
      const moved = !f.ready || f.base !== live.focus || Math.hypot(live.playerX - f.x, live.playerZ - f.z) > 0.25 || Math.abs(wrapAngle(live.heading - f.heading)) > 0.25;
      if (moved && now - f.at > 0.4) {
        const pick = pickFocusOffset(live.focus.offset, { x: live.playerX, y: live.playerY, z: live.playerZ, heading: live.heading }, state.scene, camera, runtime);
        f.target.set(pick[0], pick[1], pick[2]);
        if (!f.ready || c.blend < 0.05) f.offset.copy(f.target);
        f.ready = true;
        f.base = live.focus;
        f.x = live.playerX;
        f.z = live.playerZ;
        f.heading = live.heading;
        f.at = now;
      }
      f.offset.lerp(f.target, damp(2.5, dt));
    } else if (!held) {
      f.ready = false;
      f.at = -Infinity;
    }
    // 16차: 활동 중에 잠시 다른 곳을 바라보는 구도(숲의 침대의 하늘·나무 바라보기)가 있으면 그것을 쓴다.
    const shot = peeking
      ? { offset: peeking, look: (onFloor && !live.shot ? [0, 0.45, 0] : [0, 0.7, -0.5]) as [number, number, number], fov: 50 }
      : live.shot
        ? (live.gaze ?? live.shot.shot)
        : held && live.focus
          ? { ...live.focus, offset: [f.offset.x, f.offset.y, f.offset.z] as [number, number, number] }
          : null;

    if (!c.ready) {
      c.ready = true;
      c.tx = live.playerX;
      c.ty = live.playerY;
      c.tz = live.playerZ;
      // 첫 화면은 캐릭터의 앞모습이 비스듬히 보이는 쪽에서 시작한다.
      c.yaw = live.heading + 0.7;
    }
    if (live.cameraReturn) {
      // 잠시 바라보는 활동(야경 감상)을 마치고 누르기 전의 자리로 돌아갈 때: 카메라도 그때 보던 방향으로, 미끄러지지 않고 바로 선다.
      c.yaw = live.cameraReturn.yaw;
      c.settle = 0;
      c.tx = live.playerX;
      c.ty = live.playerY;
      c.tz = live.playerZ;
      if (--live.cameraReturn.frames <= 0) live.cameraReturn = null;
    }
    if (playing && !c.wasPlaying) c.settle = 1.8;
    if (held && !c.wasHeld) {
      c.settle = 1.5;
      c.shotYaw = 0;
      c.shotPitch = 0;
    }
    c.wasPlaying = playing;
    c.wasHeld = held;

    if (playing) {
      if (input.lookDX !== 0 || input.lookDY !== 0) {
        if (shot) {
          c.shotYaw = c.shotYaw - input.lookDX * 0.004;
          c.shotPitch = clamp(c.shotPitch - input.lookDY * 0.0035, -(shot.pitchRange ?? 0), shot.pitchRange ?? 0);
        } else {
          c.yaw -= input.lookDX * 0.0052;
          c.userPitch = clamp(c.userPitch + input.lookDY * 0.004, -0.1, 0.95);
          c.settle = 0;
        }
        input.lastLookAt = now;
      }
      if (input.zoom !== 0 && !shot) c.userDistance = clamp(c.userDistance + input.zoom, 5, 15);
    }
    input.lookDX = 0;
    input.lookDY = 0;
    input.zoom = 0;

    let targetPitch = c.userPitch;
    let targetDistance = c.userDistance;
    const behind = live.heading + Math.PI;
    if (!playing) {
      // 입장 전: 캐릭터 둘레를 천천히 돈다.
      if (!c.calm) c.yaw += dt * 0.07;
      targetPitch = 0.2;
      targetDistance = 12.5;
    } else if (c.settle > 0) {
      c.settle -= dt;
      c.yaw += wrapAngle(behind - c.yaw) * damp(3.2, dt);
    } else if (!held && live.moving > 0.15 && now - input.lastLookAt > 2.2) {
      c.yaw += Math.sin(wrapAngle(behind - c.yaw)) * 1.15 * dt * Math.min(1, live.moving);
    }

    c.pitch = lerp(c.pitch, targetPitch, damp(4, dt));
    c.distance = lerp(c.distance, targetDistance, damp(4, dt));
    const follow = damp(9, dt);
    c.tx = lerp(c.tx, live.playerX, follow);
    c.tz = lerp(c.tz, live.playerZ, follow);
    c.ty = lerp(c.ty, live.playerY, damp(6, dt));

    const aspect = size.width / Math.max(1, size.height);
    const distance = c.distance * (aspect < 0.8 ? 1.15 : 1);
    const cp = Math.cos(c.pitch);
    followPos.set(
      c.tx + Math.sin(c.yaw) * cp * distance,
      c.ty + LOOK_LIFT + Math.sin(c.pitch) * distance,
      c.tz + Math.cos(c.yaw) * cp * distance,
    );
    const floor = runtime.heightAt(followPos.x, followPos.z) + 0.9;
    if (followPos.y < floor) followPos.y = floor;
    followLook.set(c.tx, c.ty + LOOK_LIFT, c.tz);

    if (shot) {
      // 좌우로 돌릴 수 있는 범위. 사진 원경처럼 볼 수 있는 폭이 정해진 구도는 화면 폭만큼 덜 돌아간다.
      let yawLimit = shot.yawRange ?? 0;
      if (shot.viewSpan) {
        const shown = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * aspect);
        yawLimit = Math.min(yawLimit || Infinity, Math.max(0, (shot.viewSpan - shown) / 2));
      }
      c.shotYaw = clamp(c.shotYaw, -yawLimit, yawLimit);
    }

    // 활동 구도: 기준점의 [오른쪽, 위, 앞] 좌표를 세계 좌표로 옮긴다.
    c.blend = lerp(c.blend, shot ? 1 : 0, damp(shot ? 2.6 : 4, dt));
    if (shot) {
      const a = live.shot?.anchor ?? { x: live.playerX, y: live.playerY, z: live.playerZ, heading: live.heading };
      const sin = Math.sin(a.heading);
      const cos = Math.cos(a.heading);
      const place = (v: [number, number, number], out: THREE.Vector3) =>
        out.set(a.x + cos * v[0] + sin * v[2], a.y + v[1], a.z - sin * v[0] + cos * v[2]);
      place(shot.offset, shotPos);
      place(shot.look, shotLook);
      // 둘러보기: 시선 방향을 좌우·위아래로 돌린다.
      dir.subVectors(shotLook, shotPos);
      const reach = dir.length() || 1;
      dir.normalize();
      dir.applyAxisAngle(UP, c.shotYaw);
      right.crossVectors(dir, UP);
      if (right.lengthSq() < 1e-4) right.set(cos, 0, -sin);
      right.normalize();
      dir.applyAxisAngle(right, c.shotPitch);
      shotLook.copy(shotPos).addScaledVector(dir, reach);
      c.shotFov = shot.fov ?? 0;
    }
    if (c.blend > 0.001) {
      followPos.lerp(shotPos, c.blend);
      followLook.lerp(shotLook, c.blend);
    }
    // 고정 구도에서는 가까운 나무도 온전히 보이게 한다.
    // 18h: 명상 구도에서는 예외로, 잎의 비침을 끄지 않고 카메라와 여행자 사이의 잎만 비운다(앉은 몸과 자세가 보이게).
    c.focusWeight = lerp(c.focusWeight, focusing ? 1 : 0, damp(4, dt));
    foliageFade.value = lerp(1, 0.02, c.blend * (1 - c.focusWeight));
    foliageClear.value = c.blend * c.focusWeight;
    camera.position.copy(followPos);
    camera.lookAt(followLook);
    live.cameraYaw = c.yaw;
    // 18차(최종): 여행자의 가슴 높이를 카메라 기준 좌표로 알려 준다. 잎은 카메라와 여행자 사이에 들 때만 비친다.
    camera.updateMatrixWorld();
    // 18h: 명상 구도에서는 바닥에 앉은 몸의 가운데(허리 높이)를 겨눈다. 가슴 높이(0.9)를 겨누면 앞으로 뻗은 발 둘레의 잎이 길목 밖이라 남았다.
    foliageTarget.value
      .set(live.playerX, live.playerY + lerp(0.9, 0.45, c.focusWeight), live.playerZ)
      .applyMatrix4(viewInverse.copy(camera.matrixWorld).invert());

    // 세로 화면에서도 좌우가 너무 좁아지지 않게 시야각을 넓힌다.
    let fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(MIN_HORIZONTAL_FOV / 2) / aspect)), 52, 82);
    if (c.shotFov > 0 && c.blend > 0.001) fov = lerp(fov, Math.max(c.shotFov, aspect < 0.8 ? c.shotFov + 14 : c.shotFov), c.blend);
    if (Math.abs(camera.fov - fov) > 0.1) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  });

  return null;
}
