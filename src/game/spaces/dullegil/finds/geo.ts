import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * 18차 디자인 보완: 숲길의 작은 발견(작은 새, 그루터기, 들꽃)과 나의 돌탑을 빚는 작은 도구.
 * 공통 도구(core/shapes.ts)는 "밝기의 배율"을 칠하지만, 여기서는 꼭짓점에 실제 색을 칠한다(재질의 색은 흰색).
 * 그래서 한 덩어리 안에서 털·배·부리, 껍질·나이테·이끼처럼 여러 색을 나눠 칠해도 그리기 호출이 늘지 않는다.
 *
 * 약속: 돌려주는 도형은 모두 index 가 없고 position·normal·color 세 속성만 갖는다(서로 이어 붙일 수 있다).
 * 다른 작업자가 고치는 중인 npc/geo.ts 에 기대지 않으려고 이 폴더에 따로 둔다.
 */

export type Painter = (local: THREE.Vector3, normal: THREE.Vector3, out: THREE.Color) => void;

const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _c = new THREE.Color();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

/** 자리·회전·크기로 변환 행렬(크기 → 회전 → 자리). */
export function place(
  position: readonly [number, number, number] = [0, 0, 0],
  rotation: readonly [number, number, number] = [0, 0, 0],
  scale: readonly [number, number, number] | number = 1,
): THREE.Matrix4 {
  const s = typeof scale === "number" ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(scale[0], scale[1], scale[2]);
  return new THREE.Matrix4().compose(new THREE.Vector3(position[0], position[1], position[2]), _q.setFromEuler(_e.set(rotation[0], rotation[1], rotation[2])), s);
}

/**
 * 도형 한 조각을 준비한다. 색은 "변환하기 전" 좌표로 칠한다(단위 공이면 위치가 곧 방향이라 칠하기 쉽다).
 * smooth 가 참이면 매끈한 법선(새의 몸), 거짓이면 면마다 각진 법선을 쓴다.
 */
export function part(geometry: THREE.BufferGeometry, paint: Painter | THREE.ColorRepresentation, transform?: THREE.Matrix4 | THREE.Matrix4[], smooth = true): THREE.BufferGeometry {
  if (smooth && !geometry.getAttribute("normal")) geometry.computeVertexNormals();
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (g !== geometry) geometry.dispose();
  if (!smooth || !g.getAttribute("normal")) g.computeVertexNormals();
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
  if (transform) for (const m of Array.isArray(transform) ? transform : [transform]) g.applyMatrix4(m);
  g.morphAttributes = {};
  g.clearGroups();
  return g;
}

/** 면 하나에 한 색: 면의 가운데와 기울기로 색을 고른다(돌·껍질처럼 각진 것). 색은 변환한 뒤의 좌표로 고른다. */
export function facePaint(geometry: THREE.BufferGeometry, pick: (center: THREE.Vector3, normal: THREE.Vector3, out: THREE.Color) => void): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (g !== geometry) geometry.dispose();
  for (const name of Object.keys(g.attributes)) if (name !== "position") g.deleteAttribute(name);
  g.computeVertexNormals();
  const pos = g.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const center = new THREE.Vector3();
  const normal = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    center.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    normal.subVectors(b, a).cross(c.sub(a)).normalize();
    pick(center, normal, _c);
    for (let q = 0; q < 3; q++) colors.set([_c.r, _c.g, _c.b], (i + q) * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

/** 여러 조각을 한 덩어리로 잇는다. 원래 조각은 정리한다. */
export function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged.computeBoundingSphere();
  return merged;
}

/** 두 점을 잇는 가늘어지는 막대(다리, 발가락, 줄기, 뿌리). 양 끝은 열려 있다(다른 조각에 묻힌다). */
export function rod(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  radiusA: number,
  radiusB: number,
  paint: Painter | THREE.ColorRepresentation,
  radial = 6,
  smooth = true,
): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const length = from.distanceTo(to);
  const g = new THREE.CylinderGeometry(radiusB, radiusA, length, radial, 1, true);
  const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
  m.setPosition(from.clone().add(to).multiplyScalar(0.5));
  return part(g, paint, m, smooth);
}

/** 위치로 정해지는 고른 잡음(0..1). 같은 자리의 꼭짓점은 같은 값을 받는다. */
export function hash3(x: number, y: number, z: number, seed: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.19) * 43758.5453;
  return s - Math.floor(s);
}

const MOSS = [new THREE.Color("#6E9462"), new THREE.Color("#86AC6E"), new THREE.Color("#5C8352")];

/** 이끼 덩어리: 납작하고 울퉁불퉁한 방석(그루터기와 돌탑이 함께 쓴다). 아랫면은 평평해 바닥이나 나무에 붙는다. */
export function moss(seed: number, at: readonly [number, number, number], size: readonly [number, number, number], turn = 0): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const k = 0.82 + hash3(Math.round(x * 30), Math.round(y * 30), Math.round(z * 30), seed) * 0.36;
    pos.setXYZ(i, x * k, Math.max(y * k, -0.25), z * k);
  }
  g.applyMatrix4(place(at, [0, turn, 0], size));
  return facePaint(g, (c, n, out) => {
    out.copy(MOSS[Math.floor(hash3(Math.round(c.x * 60), Math.round(c.y * 60), Math.round(c.z * 60), seed) * 3) % 3]);
    out.multiplyScalar(0.8 + Math.max(0, n.y) * 0.3);
  });
}

/** 부드러운 계단(가장자리를 흐리게 칠할 때). */
export function soft(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
