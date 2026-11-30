import { useMemo, type RefObject } from "react";
import * as THREE from "three";
import { avatarMaterial, bake, join, lathe, place } from "./build";

/** 흰지팡이. 본체는 언제나 흰색이고 손잡이와 끝부분의 색만 고른다. */
export interface CaneColors {
  handle: string;
  tip: string;
}

/**
 * 18차: 흰지팡이를 다시 빚었다. 흰지팡이는 길의 모양을 먼저 읽어 주는 동반 도구이고, 본체는 언제나 흰색이다.
 * - 손잡이(고른 색): 손에 맞게 가운데가 살짝 부푼 고무 손잡이와 미끄럼을 막는 마디, 둥근 마개, 손목 끈.
 * - 본체(흰색): 접는 지팡이의 이음매 세 군데(옅은 회색 고리).
 * - 끝(고른 색): 길 위를 굴러가며 읽는 둥근 끝.
 * 들고 있는 자리와 각도, 걸을 때 좌우로 길을 살피는 움직임은 예전과 같다.
 */
function buildCane({ handle, tip }: CaneColors): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const white = "#FBFBF7";
  const soft = (k: number) => (_q: THREE.Vector3, n: THREE.Vector3) => k + n.x * 0.06 + n.y * 0.04;
  // 본체: 위는 조금 굵고 아래로 가늘어진다.
  parts.push(bake(place(new THREE.CylinderGeometry(0.02, 0.017, 0.94, 10, 1, true), [0, -0.56, 0]), white, soft(0.95), 0.12));
  for (const y of [-0.33, -0.56, -0.79]) {
    parts.push(bake(place(new THREE.TorusGeometry(0.0195, 0.0035, 4, 10), [0, y, 0], [Math.PI / 2, 0, 0]), "#D9D9D2", soft(0.92), 0.08));
  }
  // 손잡이: 가운데가 살짝 부푼 고무.
  const grip = lathe(
    [
      [0.001, -0.125],
      [0.024, -0.124],
      [0.03, -0.11],
      [0.034, -0.04],
      [0.035, 0.02],
      [0.032, 0.09],
      [0.026, 0.115],
      [0.001, 0.122],
    ],
    14,
  );
  parts.push(bake(grip, handle, soft(0.9), 0.08));
  for (let i = 0; i < 3; i++) {
    parts.push(bake(place(new THREE.TorusGeometry(0.0335, 0.0045, 4, 12), [0, -0.07 + i * 0.06, 0], [Math.PI / 2, 0, 0]), handle, soft(0.8), 0.06));
  }
  // 손목 끈: 손잡이 위에서 바깥으로 늘어진 고리.
  parts.push(bake(place(new THREE.TorusGeometry(0.05, 0.0055, 4, 18, Math.PI * 1.6), [0.03, 0.1, 0], [0, 0, -0.9 - Math.PI * 0.3], [1, 1.5, 1]), handle, soft(0.82), 0.06));
  // 끝: 목(가는 이음)과 둥근 굴림 끝.
  parts.push(bake(place(new THREE.CylinderGeometry(0.017, 0.022, 0.05, 10), [0, -1.045, 0]), tip, soft(0.9), 0.08));
  parts.push(bake(place(new THREE.SphereGeometry(1, 14, 10), [0, -1.09, 0], [0, 0, 0], [0.036, 0.034, 0.036]), tip, soft(0.92), 0.08));
  return join(parts);
}

const cache = new Map<string, THREE.BufferGeometry>();
let material: THREE.MeshLambertMaterial | null = null;
/** 모든 흰지팡이가 나눠 쓰는 재질(색은 꼭짓점에 구워 둔다). */
function caneMaterial(): THREE.MeshLambertMaterial {
  if (!material) material = avatarMaterial();
  return material;
}

export function Cane({ colors, swing }: { colors: CaneColors; swing: RefObject<THREE.Group | null> }) {
  const key = `${colors.handle}|${colors.tip}`;
  const geometry = useMemo(() => {
    let g = cache.get(key);
    if (!g) {
      g = buildCane({ handle: colors.handle, tip: colors.tip });
      cache.set(key, g);
    }
    return g;
    // key 가 두 색을 모두 담고 있다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const mat = useMemo(() => caneMaterial(), []);
  return (
    <group position={[0, -0.3, 0.02]} rotation={[-0.72, 0, 0]} scale={0.66}>
      <group ref={swing}>
        <mesh geometry={geometry} material={mat} castShadow dispose={null} />
      </group>
    </group>
  );
}
