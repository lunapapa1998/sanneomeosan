"use client";

import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { prefersReducedMotion } from "@/lib/webgl";
import { input } from "./input";
import { foliageFade, foliageTarget } from "./instancing";
import { clamp, damp, lerp, wrapAngle } from "./math";
import { live, useGame } from "./store";
import type { SpaceRuntime } from "./types";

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
    // 16차: 활동 중에 잠시 다른 곳을 바라보는 구도(숲의 침대의 하늘·나무 바라보기)가 있으면 그것을 쓴다.
    const shot = peeking
      ? { offset: peeking, look: (onFloor && !live.shot ? [0, 0.45, 0] : [0, 0.7, -0.5]) as [number, number, number], fov: 50 }
      : live.shot
        ? (live.gaze ?? live.shot.shot)
        : held
          ? live.focus
          : null;
    const now = state.clock.elapsedTime;
    const camera = state.camera as THREE.PerspectiveCamera;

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
    foliageFade.value = lerp(1, 0.02, c.blend);
    camera.position.copy(followPos);
    camera.lookAt(followLook);
    live.cameraYaw = c.yaw;
    // 18차(최종): 여행자의 가슴 높이를 카메라 기준 좌표로 알려 준다. 잎은 카메라와 여행자 사이에 들 때만 비친다.
    camera.updateMatrixWorld();
    foliageTarget.value.set(live.playerX, live.playerY + 0.9, live.playerZ).applyMatrix4(viewInverse.copy(camera.matrixWorld).invert());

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
