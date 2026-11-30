import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * 18차 디자인 보완: NPC(남산골 밤주먹, 안내견)를 빚는 작은 도구.
 * 공통 도구(core/shapes.ts)는 면마다 각진 명암을 내는 풍경용이라, 캐릭터에는 이 폴더의 도구를 따로 쓴다.
 * 다른 점: 부드러운 법선을 그대로 두어(털이 둥글게 보이도록) 각진 면이 생기지 않는다.
 *
 * 약속:
 * - 돌려주는 도형은 모두 index 가 없는 도형이고 position·normal·color 세 속성만 갖는다. 그래서 서로 이어 붙일 수 있다.
 * - color 는 꼭짓점의 실제 색이다(재질의 색은 흰색으로 둔다). 한 덩어리 안에서 털·배·목도리의 색을 나눠 칠해
 *   그리기 호출을 늘리지 않고 색을 나눈다.
 */

export type Paint = THREE.ColorRepresentation | ((position: THREE.Vector3, normal: THREE.Vector3, out: THREE.Color) => void);

const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _t = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** 자리·회전·크기로 변환 행렬을 만든다(크기 → 회전 → 자리 순서). */
export function place(
  position: readonly [number, number, number] = [0, 0, 0],
  rotation: readonly [number, number, number] = [0, 0, 0],
  scale: readonly [number, number, number] | number = 1,
): THREE.Matrix4 {
  _t.set(position[0], position[1], position[2]);
  _q.setFromEuler(_e.set(rotation[0], rotation[1], rotation[2]));
  if (typeof scale === "number") _s.set(scale, scale, scale);
  else _s.set(scale[0], scale[1], scale[2]);
  return new THREE.Matrix4().compose(_t, _q, _s);
}

/**
 * 도형 한 조각을 준비한다: 변환을 적용하고, index·uv 를 떼고, 꼭짓점마다 색을 칠한다.
 * 칠하는 함수는 변환을 마친 자리와 법선을 받는다(모델 기준 좌표로 생각하고 칠할 수 있다).
 */
export function piece(geometry: THREE.BufferGeometry, paint: Paint, transform?: THREE.Matrix4 | THREE.Matrix4[]): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (g !== geometry) geometry.dispose();
  if (!g.getAttribute("normal")) g.computeVertexNormals();
  if (transform) for (const m of Array.isArray(transform) ? transform : [transform]) g.applyMatrix4(m);
  for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name);
  const pos = g.getAttribute("position");
  const nor = g.getAttribute("normal");
  const colors = new Float32Array(pos.count * 3);
  if (typeof paint !== "function") _c.set(paint);
  for (let i = 0; i < pos.count; i++) {
    if (typeof paint === "function") {
      _p.fromBufferAttribute(pos, i);
      _n.fromBufferAttribute(nor, i);
      paint(_p, _n, _c);
    }
    colors[i * 3] = _c.r;
    colors[i * 3 + 1] = _c.g;
    colors[i * 3 + 2] = _c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  g.morphAttributes = {};
  g.clearGroups();
  return g;
}

/** 여러 조각을 한 덩어리로 잇는다. 원래 조각은 정리한다. */
export function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged.computeBoundingSphere();
  return merged;
}

/** 타원체(공을 세 방향으로 늘린 것). 털 뭉치, 머리, 볼, 발의 기본 조각. */
export function ball(
  radii: readonly [number, number, number] | number,
  position: readonly [number, number, number],
  paint: Paint,
  options: { rotation?: readonly [number, number, number]; segments?: readonly [number, number] } = {},
): THREE.BufferGeometry {
  const [w, h] = options.segments ?? [14, 10];
  const r = typeof radii === "number" ? ([radii, radii, radii] as const) : radii;
  return piece(new THREE.SphereGeometry(1, w, h), paint, place(position, options.rotation, r));
}

/** 두 점을 잇는 둥근 막대(팔, 다리, 목). radiusB 를 주면 끝으로 갈수록 가늘어진다. */
export function limbBetween(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  radius: number,
  paint: Paint,
  options: { radiusB?: number; radial?: number } = {},
): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const length = from.distanceTo(to);
  const radial = options.radial ?? 10;
  let g: THREE.BufferGeometry;
  if (options.radiusB === undefined || options.radiusB === radius) {
    g = new THREE.CapsuleGeometry(radius, Math.max(0.0001, length), 4, radial);
  } else {
    // 굵기가 달라지는 막대: 양 끝을 반구로 덮은 원뿔대(꼬리, 다리의 아래쪽).
    const rb = options.radiusB;
    const parts = [
      piece(new THREE.CylinderGeometry(rb, radius, length, radial, 1, true), "#ffffff"),
      piece(new THREE.SphereGeometry(radius, radial, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), "#ffffff", place([0, -length / 2, 0])),
      piece(new THREE.SphereGeometry(rb, radial, 6, 0, Math.PI * 2, 0, Math.PI / 2), "#ffffff", place([0, length / 2, 0])),
    ];
    g = join(parts);
  }
  _m.makeRotationFromQuaternion(_q.setFromUnitVectors(UP, to.clone().sub(from).normalize()));
  const m = new THREE.Matrix4().copy(_m).setPosition(from.clone().add(to).multiplyScalar(0.5));
  return piece(g, paint, m);
}

/** 두 색을 t 로 섞는다(0이면 a, 1이면 b). 결과는 out 에 담는다. */
export function mix(out: THREE.Color, a: THREE.Color, b: THREE.Color, t: number): THREE.Color {
  return out.copy(a).lerp(b, THREE.MathUtils.clamp(t, 0, 1));
}

/** 부드러운 계단(가장자리를 흐리게 칠할 때). */
export function soft(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
