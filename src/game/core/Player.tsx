"use client";

import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { outfitHex } from "@/lib/profile";
import { Avatar, AVATAR_HIP, type AvatarMotion } from "./Avatar";
import { isRunning, readMove } from "./input";
import { clamp, damp, lerp, wrapAngle } from "./math";
import { live, useGame } from "./store";
import type { SeatInteractable, SpaceRuntime, XZ } from "./types";

const WALK_SPEED = 4.2;
const RUN_SPEED = 6.8;
const BODY_RADIUS = 0.35;
/** 허벅지 두께만큼은 좌판 위로 올라온다. */
const SEAT_OFFSET = AVATAR_HIP - 0.1;

/** 방문자의 캐릭터. 어떤 공간에서든 같은 방식으로 걷고, 앉고, 다가간다. */
export function Player({ runtime }: { runtime: SpaceRuntime }) {
  const group = useRef<THREE.Group>(null);
  const motion = useRef<AvatarMotion>({ phase: 0, moving: 0, sit: 0 });
  const body = useRef({ x: 0, y: 0, z: 0, heading: 0, vx: 0, vz: 0, seatedFor: 0 });
  const move = useRef({ x: 0, y: 0 });
  const spot = useRef<XZ>({ x: 0, z: 0 });
  const outfit = useGame((s) => s.profile.outfit);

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
    useGame.getState().setInteractables(runtime.interactables);
  }, [runtime]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const game = useGame.getState();
    const b = body.current;
    const m = motion.current;
    const playing = game.phase === "playing";
    const seat = game.seatedId
      ? (game.interactables.find((i) => i.id === game.seatedId && i.kind === "seat") as SeatInteractable | undefined)
      : undefined;

    readMove(move.current);
    let speed = 0;
    let groundY: number;

    if (seat) {
      b.seatedFor += dt;
      const k = damp(7, dt);
      b.x = lerp(b.x, seat.seat.x, k);
      b.z = lerp(b.z, seat.seat.z, k);
      b.heading += wrapAngle(seat.seat.heading - b.heading) * k;
      b.vx = 0;
      b.vz = 0;
      groundY = seat.seat.y - SEAT_OFFSET;
      m.sit = lerp(m.sit, 1, damp(8, dt));
      // 걸으려고 하면 자연스럽게 일어난다.
      if (b.seatedFor > 0.5 && Math.hypot(move.current.x, move.current.y) > 0.6) game.standUp();
    } else {
      b.seatedFor = 0;
      m.sit = lerp(m.sit, 0, damp(9, dt));
      const active = playing && !game.menuOpen;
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

    b.y = lerp(b.y, groundY, damp(seat ? 8 : 18, dt));
    m.moving = lerp(m.moving, clamp(speed / WALK_SPEED, 0, 1.4), damp(10, dt));
    m.phase += speed * dt * 2.3;

    if (group.current) {
      group.current.position.set(b.x, b.y, b.z);
      group.current.rotation.y = b.heading;
    }
    live.playerX = b.x;
    live.playerY = b.y;
    live.playerZ = b.z;
    live.heading = b.heading;
    live.moving = m.moving;

    // 가까이 있는 대상 찾기
    if (seat) {
      game.setNearby(seat.id);
    } else if (playing) {
      let best: string | null = null;
      let bestD = Infinity;
      for (const it of game.interactables) {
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
    <group ref={group}>
      <Avatar outfit={outfitHex(outfit)} motion={motion} />
    </group>
  );
}
