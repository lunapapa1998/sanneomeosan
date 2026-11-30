import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * 18차(캐릭터 조형 개선): 작은 여행자와 그 소품을 빚는 도구.
 * 공통 도구(core/shapes.ts)는 각진 면을 만드는 데 맞춰져 있어, 둥글고 매끈한 캐릭터에는 따로 둔다.
 *
 * 약속:
 * - 모든 조각은 색을 꼭짓점에 구워 둔다(color 속성, RGBA). RGB 는 색에 그늘(배율)을 곱한 값, A 는 "제 빛"의 세기다.
 *   그래서 서로 다른 색의 조각을 한 덩어리로 이어 붙여 한 번에 그릴 수 있다(그리기 호출을 줄인다).
 * - 제 빛(glow)은 하얀 몸이 그늘과 밤에 탁한 회색으로 가라앉지 않게 하던 예전 재질(Matte 의 glow)을 꼭짓점마다 옮긴 것이다.
 * - 이어 붙이기 전에 uv 는 뗀다(이 도형들은 그림을 입히지 않는다).
 */

export type Vec3 = readonly [number, number, number];
/** 꼭짓점의 자리와 면의 방향을 받아 밝기 배율을 돌려준다(1이 기본). */
export type Shade = (p: THREE.Vector3, n: THREE.Vector3) => number;

const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();

/** 조각을 옮기고 돌리고 늘린다(자리 → 회전 → 크기 순이 아니라 한 번의 행렬로). */
export function place(geometry: THREE.BufferGeometry, position: Vec3 = [0, 0, 0], rotation: Vec3 = [0, 0, 0], scale: Vec3 | number = 1): THREE.BufferGeometry {
  const s = typeof scale === "number" ? [scale, scale, scale] : scale;
  _m.compose(_p.set(...position), _q.setFromEuler(_e.set(...rotation)), _s.set(s[0], s[1], s[2]));
  geometry.applyMatrix4(_m);
  return geometry;
}

/**
 * 조각에 색을 굽는다. shade 는 그늘(아랫면·접힌 곳은 어둡게), glow 는 제 빛의 세기.
 * 이음매에서 명암이 갈라지지 않도록, smooth 가 참이면 같은 자리의 꼭짓점을 하나로 모은 뒤 면의 방향을 다시 잰다.
 */
export function bake(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, shade: Shade = () => 1, glow = 0, smooth = false): THREE.BufferGeometry {
  let g = geometry;
  if (g.getAttribute("uv")) g.deleteAttribute("uv");
  if (smooth) {
    if (g.getAttribute("normal")) g.deleteAttribute("normal");
    g = mergeVertices(g, 1e-5);
  }
  if (!g.getAttribute("normal") || smooth) g.computeVertexNormals();
  const pos = g.getAttribute("position");
  const nor = g.getAttribute("normal");
  const c = new THREE.Color(color);
  const colors = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    _p.fromBufferAttribute(pos, i);
    _n.fromBufferAttribute(nor, i);
    const k = shade(_p, _n);
    colors[i * 4] = c.r * k;
    colors[i * 4 + 1] = c.g * k;
    colors[i * 4 + 2] = c.b * k;
    colors[i * 4 + 3] = glow;
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 4));
  return g;
}

/**
 * 꼭짓점마다 색 자체를 정해 굽는다(빵 껍질의 구운 정도, 접시 테두리의 선처럼 한 조각 안에서 색이 바뀔 때).
 * colorAt 은 out 에 선형 색을 채운다.
 */
export function bakeWith(geometry: THREE.BufferGeometry, colorAt: (p: THREE.Vector3, n: THREE.Vector3, out: THREE.Color) => void, glow = 0): THREE.BufferGeometry {
  const g = geometry;
  if (g.getAttribute("uv")) g.deleteAttribute("uv");
  if (!g.getAttribute("normal")) g.computeVertexNormals();
  const pos = g.getAttribute("position");
  const nor = g.getAttribute("normal");
  const c = new THREE.Color();
  const colors = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    _p.fromBufferAttribute(pos, i);
    _n.fromBufferAttribute(nor, i);
    colorAt(_p, _n, c);
    colors.set([c.r, c.g, c.b, glow], i * 4);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 4));
  return g;
}

const _c2 = new THREE.Color();
/** 두 색(sRGB 글자)을 섞은 선형 색. */
export function mixColor(out: THREE.Color, a: THREE.ColorRepresentation, b: THREE.ColorRepresentation, t: number): THREE.Color {
  return out.set(a).lerp(_c2.set(b), THREE.MathUtils.clamp(t, 0, 1));
}

/** 구운 조각들을 하나로 잇는다. 색인이 있는 것과 없는 것이 섞이면 모두 색인 없는 꼴로 맞춘다. */
export function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const mixed = parts.some((p) => p.index) && parts.some((p) => !p.index);
  const ready = mixed ? parts.map((p) => (p.index ? p.toNonIndexed() : p)) : parts;
  const merged = mergeGeometries(ready, false);
  if (!merged) throw new Error("avatar: 조각을 이을 수 없습니다(속성이 다름)");
  merged.computeBoundingSphere();
  return merged;
}

/** 회전체: [반지름, 높이] 를 아래에서 위로 적으면 면이 바깥을 향한다(위에서 아래로 적은 구간은 안쪽을 향한다). */
export function lathe(profile: readonly (readonly [number, number])[], segments: number): THREE.BufferGeometry {
  return new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
  );
}

/** 높이에 따라 밝기를 바꾸는 그늘: 아래는 lo, 위는 hi. 아래를 본 면은 조금 더 어둡게. */
export function heightShade(y0: number, y1: number, lo: number, hi: number, under = 0.12): Shade {
  return (p, n) => {
    const t = THREE.MathUtils.clamp((p.y - y0) / (y1 - y0), 0, 1);
    return THREE.MathUtils.lerp(lo, hi, t) - Math.max(0, -n.y) * under;
  };
}

/**
 * 몸과 소품의 재질. 꼭짓점 색(RGBA)을 쓰고, 제 빛은 "그 꼭짓점의 색 × A" 만큼 더한다.
 * (예전 Matte 재질은 emissive 를 제 색으로 두었다. 같은 느낌을 조각마다 다른 세기로 낸다.)
 * 무광의 Lambert 라 휴대전화에서도 가볍다.
 */
export function avatarMaterial(color: THREE.ColorRepresentation = "#ffffff", extra: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ color, vertexColors: true, emissive: "#ffffff", emissiveIntensity: 1, ...extra });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      "#include <emissivemap_fragment>\n#ifdef USE_COLOR_ALPHA\n\ttotalEmissiveRadiance *= diffuseColor.rgb * vColor.a;\n#else\n\ttotalEmissiveRadiance *= 0.0;\n#endif",
    );
  };
  material.customProgramCacheKey = () => "sanneomeosan-avatar-glow";
  return material;
}

/** 흔들림 없는 작은 난수(씨앗이 같으면 같은 값). 빵가루·밥알처럼 반복되는 작은 모양에 쓴다. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 울퉁불퉁한 둥근 덩어리(빵가루 입힌 튀김, 밥 한 덩어리, 산 모양 받침). 매끈한 공을 자리마다 조금씩 밀고 당긴다.
 * 같은 자리의 꼭짓점이 같은 값을 받도록 자리로 잡음을 정해 면이 벌어지지 않는다.
 */
export function bumpy(seed: number, widthSegments: number, heightSegments: number, amount: number, scale: Vec3): THREE.BufferGeometry {
  const g = mergeVertices(new THREE.SphereGeometry(1, widthSegments, heightSegments).deleteAttribute("uv").deleteAttribute("normal"), 1e-5);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    _p.fromBufferAttribute(pos, i);
    const h = Math.sin(_p.x * 37.1 + seed * 3.7) * Math.sin(_p.y * 29.3 + seed * 1.3) * Math.sin(_p.z * 33.7 + seed * 2.1);
    const k = 1 + h * amount;
    pos.setXYZ(i, _p.x * k * scale[0], _p.y * k * scale[1], _p.z * k * scale[2]);
  }
  g.computeVertexNormals();
  return g;
}
