"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { damp, lerp, wrapAngle } from "./math";
import { live } from "./store";
import type { SpaceRuntime } from "./types";

const COAT = "#D9BE8E";
const COAT_DARK = "#B99A6B";
const HARNESS = "#3F6B4F";

function Flat({ color }: { color: string }) {
  return <meshLambertMaterial color={color} flatShading />;
}

/**
 * 안내견. 이동을 함께하는 동반자로 표현한다.
 * 수집하거나 능력치를 겨루는 대상이 아니므로 종류는 하나이고 꾸미기 요소도 없다.
 * 방문자의 왼쪽에서 반걸음 앞서 걷는다.
 */
export function GuideDog({ runtime }: { runtime: SpaceRuntime }) {
  const group = useRef<THREE.Group>(null);
  const legs = useRef<(THREE.Group | null)[]>([]);
  const tail = useRef<THREE.Mesh>(null);
  const state = useRef({ ready: false, x: 0, z: 0, heading: 0, phase: 0 });

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const s = state.current;
    const h = live.heading;
    // 왼쪽으로 0.62, 앞으로 0.4
    const tx = live.playerX + Math.cos(h) * 0.62 + Math.sin(h) * 0.4;
    const tz = live.playerZ - Math.sin(h) * 0.62 + Math.cos(h) * 0.4;
    if (!s.ready) {
      s.ready = true;
      s.x = tx;
      s.z = tz;
      s.heading = h;
    }
    const k = damp(8, dt);
    const moved = Math.hypot(tx - s.x, tz - s.z);
    s.x = lerp(s.x, tx, k);
    s.z = lerp(s.z, tz, k);
    s.heading += wrapAngle(h - s.heading) * damp(7, dt);
    s.phase += Math.min(moved * 9, 14 * dt * (live.moving > 0.05 ? 1 : 0));
    const walk = Math.min(1, live.moving);
    if (group.current) {
      group.current.position.set(s.x, runtime.heightAt(s.x, s.z), s.z);
      group.current.rotation.y = s.heading;
    }
    for (let i = 0; i < 4; i++) {
      const leg = legs.current[i];
      if (leg) leg.rotation.x = Math.sin(s.phase + (i % 2 === 0 ? 0 : Math.PI) + (i > 1 ? Math.PI : 0)) * 0.5 * walk;
    }
    if (tail.current) tail.current.rotation.z = Math.sin(clock.elapsedTime * 3.2) * 0.35;
  });

  const legSpots: [number, number][] = [
    [0.1, 0.3],
    [-0.1, 0.3],
    [0.1, -0.26],
    [-0.1, -0.26],
  ];

  return (
    <group ref={group}>
      {/* 몸통 */}
      <mesh position={[0, 0.48, 0]} castShadow>
        <boxGeometry args={[0.3, 0.3, 0.78]} />
        <Flat color={COAT} />
      </mesh>
      {/* 하네스와 손잡이 */}
      <mesh position={[0, 0.5, 0.14]}>
        <boxGeometry args={[0.33, 0.33, 0.1]} />
        <Flat color={HARNESS} />
      </mesh>
      <mesh position={[0, 0.82, -0.05]} rotation={[0.9, 0, 0]}>
        <boxGeometry args={[0.2, 0.03, 0.46]} />
        <Flat color={HARNESS} />
      </mesh>
      {/* 머리 */}
      <group position={[0, 0.7, 0.46]}>
        <mesh castShadow>
          <boxGeometry args={[0.26, 0.24, 0.26]} />
          <Flat color={COAT} />
        </mesh>
        <mesh position={[0, -0.04, 0.2]}>
          <boxGeometry args={[0.15, 0.12, 0.18]} />
          <Flat color={COAT_DARK} />
        </mesh>
        {[0.11, -0.11].map((x) => (
          <mesh key={x} position={[x, 0.04, -0.04]} rotation={[0, 0, x > 0 ? -0.25 : 0.25]}>
            <boxGeometry args={[0.07, 0.2, 0.14]} />
            <Flat color={COAT_DARK} />
          </mesh>
        ))}
      </group>
      {/* 다리 */}
      {legSpots.map(([x, z], i) => (
        <group
          key={i}
          position={[x, 0.36, z]}
          ref={(g) => {
            legs.current[i] = g;
          }}
        >
          <mesh position={[0, -0.18, 0]} castShadow>
            <boxGeometry args={[0.09, 0.36, 0.1]} />
            <Flat color={COAT} />
          </mesh>
        </group>
      ))}
      {/* 꼬리 */}
      <mesh ref={tail} position={[0, 0.6, -0.44]} rotation={[-0.7, 0, 0]}>
        <boxGeometry args={[0.07, 0.07, 0.3]} />
        <Flat color={COAT_DARK} />
      </mesh>
    </group>
  );
}
