"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import { useGame } from "@/game/core/store";
import { prefersReducedMotion } from "@/lib/webgl";
import type { Pose } from "../world";
import { CAIRN_SCALE, cairnLayoutOnce, cairnMaterialOnce } from "./stones";

/**
 * 나의 돌탑의 3D 모양(18차 디자인 보완). 방문자가 올린 돌의 수만큼 자란다. 수는 이 기기에만 저장된다(서버로 보내지 않는다).
 * 돌을 하나 올리면 그 돌이 조금 위에서 내려앉아, 톡 부딪혀 한두 번 흔들리다 자리를 잡는다(움직임 줄이기에서는 바로 놓인다).
 * 처음 공간에 들어왔을 때(저장된 돌을 불러올 때)나 돌탑을 허물 때는 움직이지 않는다.
 */

/** 내려앉는 데 걸리는 시간(초)과 떨어지는 높이(돌탑 기준 단위, 공간에서는 1.5배). */
const SETTLE = 0.62;
const DROP = 0.24;

export function CairnStones({ pose }: { pose: Pose }) {
  const added = useGame((s) => s.profile.cairnStones);
  const layout = useMemo(() => cairnLayoutOnce(), []);
  const material = useMemo(() => cairnMaterialOnce(), []);
  const still = useMemo(() => prefersReducedMotion(), []);
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  const settle = useRef<{ index: number; start: number } | null>(null);
  const before = useRef<number | null>(null);
  const mountedAt = useRef(0);

  useEffect(() => {
    mountedAt.current = performance.now();
  }, []);

  // 돌이 하나 늘었을 때만 내려앉는다. 화면에 그리기 전에 정해 두어, 새 돌이 제자리에 한 번 보였다가 튀어 오르지 않게 한다.
  useLayoutEffect(() => {
    const prev = before.current;
    before.current = added;
    if (prev === null || still) return;
    // 공간에 들어온 직후에 저장된 돌을 불러오며 수가 바뀌는 것은 "올린" 것이 아니다.
    if (added === prev + 1 && performance.now() - mountedAt.current > 1200) settle.current = { index: added - 1, start: performance.now() };
    else settle.current = null;
  }, [added, still]);

  useFrame(() => {
    const s = settle.current;
    if (!s) return;
    const mesh = meshes.current[s.index];
    const spec = layout.stones[s.index];
    if (!mesh || !spec) {
      settle.current = null;
      return;
    }
    const p = (performance.now() - s.start) / 1000 / SETTLE;
    if (p >= 1) {
      mesh.position.set(spec.x, spec.y, spec.z);
      mesh.rotation.set(0, 0, 0);
      mesh.scale.set(1, 1, 1);
      settle.current = null;
      return;
    }
    let dy = 0;
    let rx = 0;
    let rz = 0;
    let ry = 0;
    let squash = 0;
    if (p < 0.4) {
      // 떨어진다: 처음엔 천천히, 점점 빠르게. 떨어지는 동안 아주 조금 돈다.
      const q = p / 0.4;
      dy = DROP * (1 - q * q);
      ry = 0.3 * (1 - q);
    } else {
      // 닿는 순간 살짝 눌렸다가, 한두 번 흔들리며 자리를 잡는다.
      const q = (p - 0.4) / 0.6;
      const fade = (1 - q) * (1 - q);
      dy = Math.max(0, Math.sin(q * Math.PI * 2)) * 0.018 * (1 - q);
      squash = Math.sin(Math.min(1, q * 3) * Math.PI) * 0.09 * (1 - q);
      rx = Math.sin(q * Math.PI * 3) * 0.11 * fade;
      rz = Math.sin(q * Math.PI * 3 + 1.3) * 0.08 * fade;
    }
    mesh.position.set(spec.x, spec.y + dy, spec.z);
    mesh.rotation.set(rx, ry, rz);
    mesh.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
  });

  return (
    <group position={[pose.x, pose.y - 0.04, pose.z]} scale={CAIRN_SCALE}>
      <mesh geometry={layout.base} material={material} castShadow receiveShadow />
      {layout.stones.slice(0, added).map((stone, i) => (
        <mesh
          key={i}
          ref={(m) => {
            meshes.current[i] = m;
          }}
          geometry={stone.geometry}
          material={material}
          position={[stone.x, stone.y, stone.z]}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  );
}
