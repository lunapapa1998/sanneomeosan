import * as THREE from "three";
import { chamferBox, lump, paint } from "@/game/core/shapes";

/**
 * 18차 디자인 보완(실제 조형 개선): 남산둘레길의 시설물(벤치, 평상, 안내판, 울타리, 가로등, 숲의 침대)을 빚는 작은 도구들.
 * 공통 도구(core/shapes)의 모서리 깎은 각재와 덩어리를 자리에 놓고, 놓은 뒤의 방향으로 다시 칠한다(윗면은 밝고 아랫면은 그늘진다).
 * 돌려주는 도형의 color 는 "그 부품의 색 × 밝기"다. 재질은 흰 바탕(faceted)으로 두고 색은 여기서 굽는다.
 * 그래서 한 시설물을 도형 하나로 이어 붙여 한 번에 그릴 수 있다.
 */

export type V3 = readonly [number, number, number];

const UP = new THREE.Vector3(0, 1, 0);

/** 놓은 뒤의 면 방향으로 정하는 밝기. 윗면은 볕을 받고, 아랫면은 그늘지며, 해가 드는 쪽(+x, +z)이 조금 밝다. */
export function light(n: THREE.Vector3): number {
  return 0.86 + n.y * 0.14 + n.x * 0.02 + n.z * 0.02;
}

/** 도형의 color 에 색을 곱한다(이미 칠해진 밝기는 그대로 두고 색만 입힌다). */
export function tint(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, k = 1): THREE.BufferGeometry {
  const c = new THREE.Color(color);
  const col = geometry.getAttribute("color") as THREE.BufferAttribute;
  for (let i = 0; i < col.count; i++) col.setXYZ(i, col.getX(i) * c.r * k, col.getY(i) * c.g * k, col.getZ(i) * c.b * k);
  return geometry;
}

export interface BoardOptions {
  bevel?: number;
  /** 돌리는 각(라디안). X → Y → Z 순서. */
  rx?: number;
  ry?: number;
  rz?: number;
  /** 밝기 배율(널마다 조금씩 달리해 나뭇결의 차이를 낸다). */
  k?: number;
  /** 나뭇결의 방향(가장 긴 변)을 정하지 않으면 스스로 고른다. 결의 끝(마구리)은 조금 어둡다. */
  endGrain?: number;
}

/**
 * 모서리를 깎은 널·각재 하나. 크기(w, h, d)로 만들어 돌린 뒤 at 에 놓는다.
 * 나무의 마구리(결이 끝나는 면)는 결을 따라 깎인 면보다 어둡게 칠해, 상자가 아니라 켜 낸 나무처럼 보이게 한다.
 */
export function board(w: number, h: number, d: number, at: V3, color: THREE.ColorRepresentation, options: BoardOptions = {}): THREE.BufferGeometry {
  const g = chamferBox(w, h, d, options.bevel ?? Math.min(0.012, Math.min(w, h, d) * 0.22));
  const euler = new THREE.Euler(options.rx ?? 0, options.ry ?? 0, options.rz ?? 0);
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(euler));
  g.translate(at[0], at[1], at[2]);
  // 가장 긴 변이 나뭇결의 방향이다.
  const axis = (w >= h && w >= d ? new THREE.Vector3(1, 0, 0) : h >= d ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1)).applyEuler(euler);
  const k = options.k ?? 1;
  const end = options.endGrain ?? 0.8;
  return paint(g, (_p, n) => light(n) * k * (Math.abs(n.dot(axis)) > 0.9 ? end : 1), color);
}

/** 두 점을 잇는 네모 각재(기울어진 다리, 등받이 기둥, 버팀대). */
export function beam(a: V3, b: V3, width: number, depth: number, color: THREE.ColorRepresentation, k = 1, roll = 0): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const length = from.distanceTo(to);
  const g = chamferBox(width, length, depth, Math.min(0.01, width * 0.2));
  g.rotateY(roll);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, to.clone().sub(from).normalize()));
  g.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  const axis = to.clone().sub(from).normalize();
  return paint(g, (_p, n) => light(n) * k * (Math.abs(n.dot(axis)) > 0.9 ? 0.8 : 1), color);
}

/** 바닥이 at 인 원기둥·각기둥 조각(받침, 띠, 기둥, 갓). sides 가 4면 네모뿔·네모기둥이다(모서리가 x·z 축을 본다). */
export function drum(rTop: number, rBottom: number, h: number, sides: number, at: V3, color: THREE.ColorRepresentation, k = 1, open = false): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, sides, 1, open);
  if (sides === 4) g.rotateY(Math.PI / 4);
  g.translate(at[0], at[1] + h / 2, at[2]);
  return paint(g, (_p, n) => light(n) * k, color);
}

/** 두 점을 잇는 둥근 막대(난간, 금속 관, 가로대). */
export function rod(a: V3, b: V3, radius: number, sides: number, color: THREE.ColorRepresentation, k = 1, rEnd = radius): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const length = from.distanceTo(to);
  const g = new THREE.CylinderGeometry(rEnd, radius, length, sides, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, to.clone().sub(from).normalize()));
  g.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  return paint(g, (_p, n) => light(n) * k, color);
}

/** 점들을 부드럽게 잇는 굽은 관(침대의자의 금속 틀). */
export function tube(points: readonly V3[], radius: number, segments: number, sides: number, color: THREE.ColorRepresentation, k = 1): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(...p)),
    false,
    "centripetal",
  );
  return paint(new THREE.TubeGeometry(curve, segments, radius, sides, false), (_p, n) => light(n) * k, color);
}

/** 납작한 돌(주춧돌, 울타리 기둥의 받침돌). 위를 본 면이 밝다. */
export function stone(seed: number, radius: number, squash: V3, at: V3, color: THREE.ColorRepresentation, detail = 0): THREE.BufferGeometry {
  const g = lump(seed, { detail, jitter: 0.18, squash: [squash[0], squash[1], squash[2]], shade: [0.74, 1.08] });
  g.scale(radius, radius, radius);
  g.translate(at[0], at[1], at[2]);
  return tint(g, color);
}

/** 나무 색 하나를 조금씩 밝고 어둡게 흔든 값(널마다의 차이). 같은 i 는 언제나 같은 값. */
export function grain(i: number, spread = 0.1): number {
  const s = Math.sin(i * 91.7 + 13.1) * 43758.5453;
  return 1 + (s - Math.floor(s) - 0.5) * spread * 2;
}
