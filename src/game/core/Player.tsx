"use client";

import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useJournal } from "@/lib/journal";
import { regionIdsOf, resolveLook } from "@/lib/traveler";
import type { Companion } from "@/lib/journal";
import { Avatar, AVATAR_HIP, type AvatarMotion } from "./Avatar";
import { GuideDog } from "./GuideDog";
import { isRunning, readMove } from "./input";
import { clamp, damp, lerp, wrapAngle } from "./math";
import { live, MEDITATE_SPOT, useGame } from "./store";
import { FLOOR_POSES, type ActivityInteractable, type Anchor, type FloorPose, type SeatInteractable, type SpaceRuntime, type XZ } from "./types";

/** 방문자 자신의 캐릭터 묶음의 이름. 명상 구도를 고를 때 자기 몸은 가리는 것으로 치지 않는다(FollowCamera). */
export const SELF_NAME = "traveler-self";

const WALK_SPEED = 4.2;
const RUN_SPEED = 6.8;
const BODY_RADIUS = 0.35;
/** 허벅지 두께만큼은 좌판 위로 올라온다. */
const SEAT_OFFSET = AVATAR_HIP - 0.1;

/**
 * 이 자리에 바닥에 앉아도 되는지(16차, 자유 명상). 비탈이 가파르거나 나무·바위·시설물에 너무 붙어 있으면
 * 앉은 몸이 땅이나 사물에 파묻힌다. 그럴 때는 다른 곳으로 옮기지 않고, 선 채로 명상하게 둔다.
 */
function canSitOnFloor(runtime: SpaceRuntime, x: number, z: number, heading: number): boolean {
  const h = runtime.heightAt(x, z);
  const fx = Math.sin(heading);
  const fz = Math.cos(heading);
  // 뻗은 다리가 닿는 앞쪽과 몸의 양옆, 뒤쪽의 땅 높이를 잰다.
  const probes: [number, number][] = [
    [fx * 0.55, fz * 0.55],
    [fz * 0.4, -fx * 0.4],
    [-fz * 0.4, fx * 0.4],
    [-fx * 0.35, -fz * 0.35],
  ];
  for (const [dx, dz] of probes) if (Math.abs(runtime.heightAt(x + dx, z + dz) - h) > 0.16) return false;
  for (const c of runtime.colliders) if (Math.hypot(x + fx * 0.3 - c.x, z + fz * 0.3 - c.z) < c.r + 0.42) return false;
  return true;
}

type Pose = ActivityInteractable["pose"];

/** 18h: 발밑 땅의 기울기를 잴 때 양쪽으로 떨어뜨리는 거리(발 길이 정도). */
const SLOPE_REACH = 0.3;
/**
 * 18h: (x, z)에서 (dx, dz) 쪽으로 1m 갈 때 땅이 오르는 높이. 앞뒤 두 쪽의 기울기가 크게 다르면(데크 가장자리처럼 높이가 뚝 끊기는 곳)
 * 완만한 쪽을 쓴다. 끊긴 턱을 비탈로 잘못 읽어 발이 곤두서지 않게.
 */
function slopeAcross(runtime: SpaceRuntime, x: number, z: number, h0: number, dx: number, dz: number): number {
  const ahead = (runtime.heightAt(x + dx * SLOPE_REACH, z + dz * SLOPE_REACH) - h0) / SLOPE_REACH;
  const behind = (h0 - runtime.heightAt(x - dx * SLOPE_REACH, z - dz * SLOPE_REACH)) / SLOPE_REACH;
  if (Math.abs(ahead - behind) > 0.4) return Math.abs(ahead) < Math.abs(behind) ? ahead : behind;
  return (ahead + behind) / 2;
}

/**
 * 방문자의 캐릭터. 어떤 공간에서든 같은 방식으로 걷고, 앉고, 눕고, 다가간다.
 * 공간은 "어디에 어떤 자세로"만 알려 주면 된다(types.ts의 Seat·Activity).
 */
export function Player({ runtime, companion }: { runtime: SpaceRuntime; companion?: Companion | null }) {
  const group = useRef<THREE.Group>(null);
  const motion = useRef<AvatarMotion>({ phase: 0, moving: 0, sit: 0, lie: 0, recline: 0, floor: 0 });
  /** 바닥 명상 자세를 이 자리에서 그대로 쓸 수 있는지(자리를 잡을 때 한 번 잰다). */
  const floorOk = useRef<{ id: string; x: number; z: number; ok: boolean } | null>(null);
  const body = useRef({ x: 0, y: 0, z: 0, heading: 0, vx: 0, vz: 0, heldFor: 0, recline: 0 });
  const move = useRef({ x: 0, y: 0 });
  const spot = useRef<XZ>({ x: 0, z: 0 });
  const outfit = useGame((s) => s.profile.outfit);
  const hat = useGame((s) => s.profile.hat);
  const heart = useGame((s) => s.profile.heart);
  const nickname = useGame((s) => s.profile.nickname);
  const stamps = useJournal((s) => s.stamps);
  const visited = useJournal((s) => s.visited);
  // 옷과 눈 모양은 받은 스탬프로, 왕돈까스 장식은 다녀온 공간으로 정해진다. 하트 색은 여행자가 고른다.
  const look = resolveLook({ outfit, hat, heart }, { regionIds: regionIdsOf(stamps), visited });

  useEffect(() => {
    const b = body.current;
    const named = new URLSearchParams(window.location.search).get("spawn");
    const start = (named && runtime.anchors?.[named]) || runtime.spawn;
    b.x = start.x;
    b.z = start.z;
    b.y = runtime.heightAt(b.x, b.z);
    b.heading = start.heading;
    b.vx = 0;
    b.vz = 0;
    live.playerX = b.x;
    live.playerY = b.y;
    live.playerZ = b.z;
    live.heading = b.heading;
    live.shot = null;
    live.canSitOnFloor = (x, z, heading) => canSitOnFloor(runtime, x, z, heading);
    useGame.getState().setInteractables(runtime.interactables);
    return () => {
      live.shot = null;
      live.canSitOnFloor = null;
    };
  }, [runtime]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const game = useGame.getState();
    const b = body.current;
    const m = motion.current;
    if (live.warp) {
      // 행동 메뉴로 고른 자리에 바로 선다.
      b.x = live.warp.x;
      b.z = live.warp.z;
      b.heading = live.warp.heading;
      b.y = runtime.heightAt(b.x, b.z);
      b.vx = 0;
      b.vz = 0;
      live.warp = null;
    }
    const playing = game.phase === "playing";
    const held = game.seatedId ? game.interactables.find((i) => i.id === game.seatedId) : undefined;
    const seat = held?.kind === "seat" ? (held as SeatInteractable) : undefined;
    const activity = held?.kind === "activity" ? (held as ActivityInteractable) : undefined;
    const anchor: Anchor | undefined = seat?.seat ?? activity?.anchor;
    let pose: Pose | undefined = seat ? "sit" : activity?.pose;
    if (activity && anchor && FLOOR_POSES.includes(pose as FloorPose)) {
      const f = floorOk.current;
      if (!f || f.id !== activity.id || f.x !== anchor.x || f.z !== anchor.z) {
        floorOk.current = { id: activity.id, x: anchor.x, z: anchor.z, ok: canSitOnFloor(runtime, anchor.x, anchor.z, anchor.heading) };
      }
      // 앉기 어려운 자리에서는 선 채로 명상한다(자리를 옮기지 않는다).
      if (!floorOk.current?.ok) pose = "stand";
    }
    const floorPose = FLOOR_POSES.includes(pose as FloorPose) ? (pose as FloorPose) : null;

    readMove(move.current);
    let speed = 0;
    let groundY: number;

    if (anchor && pose) {
      b.heldFor += dt;
      const snap = activity?.rigid && b.heldFor > 0.7;
      const k = snap ? 1 : damp(7, dt);
      b.x = lerp(b.x, anchor.x, k);
      b.z = lerp(b.z, anchor.z, k);
      b.heading += wrapAngle(anchor.heading - b.heading) * k;
      b.vx = 0;
      b.vz = 0;
      groundY = pose === "sit" ? anchor.y - SEAT_OFFSET : anchor.y;
      if (snap) b.y = groundY;
      // 18h: 바닥 명상은 앉은 자리의 실제 땅 높이에 앉는다. 자리를 잡을 때 적어 둔 높이(anchor.y)는 그때 서 있던 곳의 높이라,
      // 가까운 평평한 곳으로 옮겨 앉으면 그만큼 땅에 잠기거나 떴다.
      if (floorPose && activity?.id === MEDITATE_SPOT) groundY = runtime.heightAt(anchor.x, anchor.z);
      b.recline = activity?.recline ?? 0;
      m.recline = b.recline;
      // 걸으려고 하면 자연스럽게 일어난다(잠긴 활동은 store가 걸러 낸다).
      // 걸어서 일어난 것은 그 자리에서 걸어가려는 뜻이므로, 기억해 둔 자리로 되돌리지 않는다.
      // 17차: 명상처럼 자세를 지키는 동안(pinned)에는 걷기 입력으로 일어나지 않는다.
      if (!game.pinned && b.heldFor > 0.5 && Math.hypot(move.current.x, move.current.y) > 0.6) {
        live.returnTo = null;
        game.standUp();
      }
    } else {
      b.heldFor = 0;
      const active = playing && !game.menuOpen && !game.overlay;
      const ix = active ? move.current.x : 0;
      const iy = active ? move.current.y : 0;
      const amount = Math.hypot(ix, iy);

      // 조작 방향은 화면(카메라) 기준.
      const yaw = live.cameraYaw;
      const wx = Math.cos(yaw) * ix - Math.sin(yaw) * iy;
      const wz = -Math.sin(yaw) * ix - Math.cos(yaw) * iy;
      const top = isRunning() ? RUN_SPEED : WALK_SPEED;
      const k = damp(amount > 0.01 ? 9 : 13, dt);
      b.vx = lerp(b.vx, wx * top, k);
      b.vz = lerp(b.vz, wz * top, k);

      let nx = b.x + b.vx * dt;
      let nz = b.z + b.vz * dt;
      for (const c of runtime.colliders) {
        const dx = nx - c.x;
        const dz = nz - c.z;
        const reach = c.r + BODY_RADIUS;
        const d2 = dx * dx + dz * dz;
        if (d2 < reach * reach && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          nx = c.x + (dx / d) * reach;
          nz = c.z + (dz / d) * reach;
        }
      }
      runtime.constrain(nx, nz, spot.current);
      speed = Math.hypot(spot.current.x - b.x, spot.current.z - b.z) / dt;
      b.x = spot.current.x;
      b.z = spot.current.z;

      if (amount > 0.05) {
        b.heading += wrapAngle(Math.atan2(wx, wz) - b.heading) * damp(10, dt);
        game.markMoved();
      }
      groundY = runtime.heightAt(b.x, b.z);
    }

    b.y = lerp(b.y, groundY, damp(anchor ? 8 : 18, dt));
    // 18h(신발이 흙에 잠김): 걸어서 오르막을 오를 때 높이가 땅을 뒤따라오느라 발이 땅에 몇 cm 잠겼다.
    // 걷는 동안에는 땅보다 낮아지지 않게 한다(내려갈 때만 부드럽게 따라 내려온다).
    if (!anchor && b.y < groundY) b.y = groundY;
    // 18h: 발밑 땅의 기울기(몸 기준). 발바닥을 땅에 맞추는 데 쓴다(Avatar 의 groundFoot). 서 있을 때만 의미가 있다.
    if (anchor) {
      m.slopeX = 0;
      m.slopeZ = 0;
    } else {
      const h0 = runtime.heightAt(b.x, b.z);
      const sx = Math.cos(b.heading);
      const sz = -Math.sin(b.heading);
      const fx = Math.sin(b.heading);
      const fz = Math.cos(b.heading);
      const slopeX = slopeAcross(runtime, b.x, b.z, h0, sx, sz);
      const slopeZ = slopeAcross(runtime, b.x, b.z, h0, fx, fz);
      const ks = damp(12, dt);
      m.slopeX = lerp(m.slopeX ?? 0, slopeX, ks);
      m.slopeZ = lerp(m.slopeZ ?? 0, slopeZ, ks);
    }
    m.prop = live.holding ?? (activity?.prop ? (live.studyProp ?? activity.prop) : null);
    m.sit = lerp(m.sit, pose === "sit" ? 1 : 0, damp(8, dt));
    m.lie = lerp(m.lie, pose === "lie" ? 1 : 0, damp(5, dt));
    if (floorPose) m.floorPose = floorPose;
    // 천천히 앉고, 일어날 때도 천천히 일어난다.
    m.floor = lerp(m.floor ?? 0, floorPose ? 1 : 0, damp(4.5, dt));
    m.moving = lerp(m.moving, clamp(speed / WALK_SPEED, 0, 1.4), damp(10, dt));
    m.phase += speed * dt * 2.3;

    if (group.current) {
      group.current.position.set(b.x, b.y, b.z);
      // 누울 때는 발을 축으로 뒤로 넘어가듯 눕는다. recline만큼 등받이가 세워져 있다.
      group.current.rotation.set(-(Math.PI / 2 - b.recline) * m.lie, b.heading, 0, "YXZ");
      group.current.visible = !live.hideAvatar && !(pose === "hidden" && b.heldFor > 0.45);
    }
    live.playerX = b.x;
    live.playerY = b.y;
    live.playerZ = b.z;
    live.heading = b.heading;
    live.moving = m.moving;
    live.shot = activity?.shot ? activity : null;
    live.pose = pose ?? "stand";
    live.recline = pose === "lie" ? b.recline : 0;
    live.prop = m.prop ?? null;

    // 가까이 있는 대상 찾기
    if (held) {
      game.setNearby(held.id);
    } else if (playing) {
      let best: string | null = null;
      let bestD = Infinity;
      for (const it of game.interactables) {
        if (it.enabled === false) continue;
        const d = Math.hypot(it.x - b.x, it.z - b.z);
        if (d < it.radius && d < bestD) {
          bestD = d;
          best = it.id;
        }
      }
      game.setNearby(best);
    }
  });

  return (
    <>
      {/* 이름은 명상 구도가 여행자를 가리는 것을 잴 때 자기 몸을 빼려고 붙인다(FollowCamera). */}
      <group ref={group} name={SELF_NAME}>
        <Avatar
          outfit={look.outfit}
          eyes={look.eyes}
          hat={look.hat}
          heart={look.heart}
          word={look.word}
          name={nickname}
          motion={motion}
          cane={companion?.type === "cane" ? { handle: companion.handle, tip: companion.tip } : null}
        />
      </group>
      {companion?.type === "dog" && <GuideDog runtime={runtime} />}
    </>
  );
}
