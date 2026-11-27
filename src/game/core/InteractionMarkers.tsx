"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { clamp, damp, lerp } from "./math";
import { live, useGame } from "./store";
import type { SpaceRuntime } from "./types";

const SHOW_WITHIN = 15;

/**
 * 앉거나 읽을 수 있는 곳 위에 떠 있는 작은 표식.
 * 가까이 갈수록 또렷해지고, 이미 앉아 있는 자리에서는 사라진다.
 * 설명 없이도 "저기서 뭔가 할 수 있다"는 것을 알리기 위한 최소한의 안내.
 */
export function InteractionMarkers({ runtime }: { runtime: SpaceRuntime }) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const sizes = useRef<number[]>([]);
  const items = runtime.interactables;

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const game = useGame.getState();
    const t = clock.elapsedTime;
    for (let i = 0; i < items.length; i++) {
      const mesh = refs.current[i];
      if (!mesh) continue;
      const it = items[i];
      const d = Math.hypot(it.x - live.playerX, it.z - live.playerZ);
      const visible =
        game.phase === "playing" && !game.uiHidden && !game.seatedId && it.enabled !== false && d < SHOW_WITHIN;
      const target = visible ? clamp(1.25 - d / SHOW_WITHIN, 0.45, 1) : 0;
      const size = lerp(sizes.current[i] ?? 0, target, damp(6, dt));
      sizes.current[i] = size;
      mesh.visible = size > 0.02;
      mesh.scale.setScalar(size);
      mesh.position.y = runtime.heightAt(it.x, it.z) + (it.kind === "sign" ? 2.75 : it.kind === "cairn" ? 1.5 : it.kind === "activity" ? it.anchor.y - runtime.heightAt(it.x, it.z) + 1.5 : 1.75) + Math.sin(t * 1.6 + i) * 0.07;
      mesh.rotation.y = t * 0.8 + i;
    }
  });

  return (
    <group>
      {items.map((it, i) => (
        <mesh
          key={it.id}
          ref={(m) => {
            refs.current[i] = m;
          }}
          position={[it.x, 0, it.z]}
          visible={false}
        >
          <octahedronGeometry args={[0.13, 0]} />
          <meshBasicMaterial color="#F7DC8F" fog={false} />
        </mesh>
      ))}
    </group>
  );
}
