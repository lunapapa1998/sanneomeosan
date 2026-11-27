"use client";

import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { prefersReducedMotion } from "@/lib/webgl";
import { input } from "./input";
import { clamp, damp, lerp, wrapAngle } from "./math";
import { live, useGame } from "./store";
import type { SpaceRuntime } from "./types";

const DEFAULT_PITCH = 0.15;
const DEFAULT_DISTANCE = 8.6;
/** 캐릭터를 화면 아래쪽 1/3에 두고 풍경을 넓게 보여 주기 위한 높이. */
const LOOK_LIFT = 2.6;
const MIN_HORIZONTAL_FOV = THREE.MathUtils.degToRad(46);

/**
 * 3인칭 추적 카메라.
 * 드래그로 둘러볼 수 있고, 손을 떼고 걸으면 천천히 캐릭터 뒤로 돌아온다.
 * 조이스틱 하나만으로도 방향을 바꿀 수 있게 하기 위한 동작이다.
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
    wasSeated: false,
    calm: prefersReducedMotion(),
  });

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const c = cam.current;
    const game = useGame.getState();
    const playing = game.phase === "playing";
    const seated = !!game.seatedId;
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
    if (playing && !c.wasPlaying) c.settle = 1.8;
    if (seated && !c.wasSeated) c.settle = 1.5;
    c.wasPlaying = playing;
    c.wasSeated = seated;

    if (playing) {
      if (input.lookDX !== 0 || input.lookDY !== 0) {
        c.yaw -= input.lookDX * 0.0052;
        c.userPitch = clamp(c.userPitch + input.lookDY * 0.004, -0.1, 0.95);
        input.lastLookAt = now;
        c.settle = 0;
      }
      if (input.zoom !== 0) c.userDistance = clamp(c.userDistance + input.zoom, 5, 15);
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
    } else if (!seated && live.moving > 0.15 && now - input.lastLookAt > 2.2) {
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
    const x = c.tx + Math.sin(c.yaw) * cp * distance;
    const z = c.tz + Math.cos(c.yaw) * cp * distance;
    let y = c.ty + LOOK_LIFT + Math.sin(c.pitch) * distance;
    const floor = runtime.heightAt(x, z) + 0.9;
    if (y < floor) y = floor;
    camera.position.set(x, y, z);
    camera.lookAt(c.tx, c.ty + LOOK_LIFT, c.tz);
    live.cameraYaw = c.yaw;

    // 세로 화면에서도 좌우가 너무 좁아지지 않게 시야각을 넓힌다.
    const fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(MIN_HORIZONTAL_FOV / 2) / aspect)), 52, 82);
    if (Math.abs(camera.fov - fov) > 0.1) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  });

  return null;
}
