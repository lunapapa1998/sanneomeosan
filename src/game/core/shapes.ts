import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry32 } from "./math";

/**
 * 18차 디자인 보완(실제 조형 개선): 코드로 빚는 모양의 도구 상자. 모든 공간이 함께 쓴다.
 * 모델 파일이나 바깥의 그림을 쓰지 않고, 기본 도형을 깎고 붙여 산넘어산만의 로우폴리 모양을 만든다.
 *
 * 약속:
 * - 돌려주는 도형은 모두 "꼭짓점을 나눠 가진 적 없는(non-indexed)" 도형이고 color 속성을 갖는다.
 *   그래서 서로 이어 붙일 수 있고(mergeGeometries), 면마다 각진 명암이 나온다.
 * - color 는 "밝기의 배율"이다(1이 기본). 재질의 색이나 인스턴스 색에 곱해진다. 윗면은 조금 밝게, 아랫면은 그늘지게 미리 칠해 둔다.
 * - 같은 씨앗(seed)을 주면 언제나 같은 모양이 나온다(새로 고쳐도 숲의 모습이 바뀌지 않는다).
 */

const _v = new THREE.Vector3();

/** 위치로 정해지는 고른 잡음(0..1). 같은 자리의 꼭짓점은 같은 값을 받아 면이 벌어지지 않는다. */
function hash3(x: number, y: number, z: number, seed: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.19) * 43758.5453;
  return s - Math.floor(s);
}

/** 도형에 color 속성을 채운다. shade 가 돌려주는 밝기(배율)에 tint 를 곱한다. */
export function paint(
  geometry: THREE.BufferGeometry,
  shade: (position: THREE.Vector3, normal: THREE.Vector3) => number = () => 1,
  tint: THREE.ColorRepresentation = "#ffffff",
): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.computeVertexNormals();
  const pos = g.getAttribute("position");
  const nor = g.getAttribute("normal");
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color(tint);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i);
    const k = shade(p, n);
    colors[i * 3] = c.r * k;
    colors[i * 3 + 1] = c.g * k;
    colors[i * 3 + 2] = c.b * k;
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  // 이어 붙일 때 속성이 서로 달라 실패하지 않게, 쓰지 않는 uv 는 뗀다.
  g.deleteAttribute("uv");
  return g;
}

/** 여러 도형을 하나로 잇는다(모두 paint 를 거친 도형이어야 한다). 원래 도형은 정리한다. */
export function fuse(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged.computeBoundingSphere();
  return merged;
}

export interface LumpOptions {
  /** 면의 수: 0이면 20면, 1이면 80면. */
  detail?: number;
  /** 울퉁불퉁한 정도(반지름의 비율). */
  jitter?: number;
  /** 가로·세로·깊이의 비율. */
  squash?: [number, number, number];
  /** 아랫면의 밝기와 윗면의 밝기. */
  shade?: [number, number];
}

/**
 * 울퉁불퉁한 덩어리. 잎 뭉치, 덤불, 바위, 돌탑의 돌에 쓴다.
 * 정이십면체를 한 번 쪼갠 뒤 꼭짓점마다 안팎으로 조금씩 밀어, 매끈한 공이 아니라 손으로 빚은 듯한 덩어리를 만든다.
 */
export function lump(seed: number, options: LumpOptions = {}): THREE.BufferGeometry {
  const { detail = 1, jitter = 0.2, squash = [1, 1, 1], shade = [0.72, 1.1] } = options;
  // 정이십면체는 이미 면마다 꼭짓점이 따로라(index 없음) toNonIndexed 를 부르면 경고만 쌓인다(한 번 불러올 때 160여 건).
  const ico = new THREE.IcosahedronGeometry(1, detail);
  const g = ico.index ? ico.toNonIndexed() : ico;
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i);
    const key = [Math.round(_v.x * 40), Math.round(_v.y * 40), Math.round(_v.z * 40)];
    const k = 1 + (hash3(key[0], key[1], key[2], seed) - 0.5) * 2 * jitter;
    pos.setXYZ(i, _v.x * k * squash[0], _v.y * k * squash[1], _v.z * k * squash[2]);
  }
  const top = squash[1];
  return paint(g, (p, n) => {
    // 높이와 면의 기울기를 함께 본다: 위를 본 면은 볕을 받고, 아래를 본 면은 그늘진다.
    const h = THREE.MathUtils.clamp((p.y / top + 1) / 2, 0, 1);
    const up = (n.y + 1) / 2;
    return THREE.MathUtils.lerp(shade[0], shade[1], h * 0.55 + up * 0.45);
  });
}

/** 덩어리 여러 개를 자리에 놓아 하나의 수관(나무의 잎 전체)이나 덤불로 잇는다. */
export function cluster(
  seed: number,
  lobes: readonly (readonly [x: number, y: number, z: number, radius: number, flatten?: number])[],
  options: LumpOptions = {},
): THREE.BufferGeometry {
  const rng = mulberry32(seed * 977 + 13);
  const parts = lobes.map(([x, y, z, r, flatten = 1], i) => {
    const g = lump(seed * 31 + i * 7, { ...options, squash: [1, flatten, 1] });
    g.rotateY(rng() * Math.PI * 2);
    g.scale(r, r, r);
    g.translate(x, y, z);
    return g;
  });
  return fuse(parts);
}

/**
 * 가지: 굵은 쪽에서 가는 쪽으로 좁아지는 기둥. 줄기에서 잎 뭉치까지 잇는다.
 * from 과 to 는 나무 기준 좌표.
 */
export function limb(from: readonly [number, number, number], to: readonly [number, number, number], radius: number, sides = 5): THREE.BufferGeometry {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const length = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(radius * 0.55, radius, length, sides, 1, true);
  g.translate(0, length / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  g.translate(a.x, a.y, a.z);
  return paint(g, (_p, n) => 0.82 + n.y * 0.1 + (n.x + 1) * 0.06);
}

export interface TrunkOptions {
  /** 옆면의 수. */
  sides?: number;
  /** 높이를 나눈 칸의 수(휘어짐이 부드러워진다). */
  rings?: number;
  /** 뿌리 쪽이 벌어지는 정도(밑동 반지름의 배율). */
  flare?: number;
  /** 꼭대기의 굵기(밑동이 1일 때). */
  top?: number;
  /** 휘어진 정도(밑동 반지름이 1인 단위). 밑동과 꼭대기는 제자리이고 가운데가 휜다. */
  bend?: number;
  /** 줄기의 아래쪽과 위쪽의 밝기(소나무는 위가 붉고 밝다). */
  shade?: [number, number];
}

/**
 * 나무 줄기. 높이 1, 밑동 반지름 1인 단위 모양이라, 나무마다 [굵기, 키, 굵기]로 늘려 쓴다(예전 원기둥과 같은 약속).
 * 뿌리 쪽이 살짝 벌어지고, 위로 갈수록 가늘어지며, 가운데가 조금 휘어 있다. 나무껍질의 결은 면마다 밝기를 달리해 낸다.
 */
export function trunk(seed: number, options: TrunkOptions = {}): THREE.BufferGeometry {
  const { sides = 7, rings = 5, flare = 1.35, top = 0.55, bend = 0.8, shade = [0.8, 1.05] } = options;
  const rng = mulberry32(seed * 131 + 7);
  const turn = rng() * Math.PI * 2;
  const wobble = Array.from({ length: sides }, () => 0.9 + rng() * 0.2);
  const ring = (k: number) => {
    const t = k / rings;
    // 밑동은 벌어지고(뿌리), 그 위로는 고르게 가늘어진다.
    const radius = THREE.MathUtils.lerp(1, top, t) + (flare - 1) * Math.pow(1 - t, 6);
    // 가운데가 휘는 S자: 밑동과 꼭대기에서는 0.
    const off = Math.sin(t * Math.PI) * bend + Math.sin(t * Math.PI * 2) * bend * 0.35;
    const cx = Math.cos(turn) * off;
    const cz = Math.sin(turn) * off;
    return Array.from({ length: sides }, (_, s) => {
      const a = (s / sides) * Math.PI * 2;
      const r = radius * wobble[s];
      return new THREE.Vector3(cx + Math.cos(a) * r, t, cz + Math.sin(a) * r);
    });
  };
  const positions: number[] = [];
  let lower = ring(0);
  for (let k = 1; k <= rings; k++) {
    const upper = ring(k);
    for (let s = 0; s < sides; s++) {
      const n = (s + 1) % sides;
      const a = lower[s];
      const b = lower[n];
      const c = upper[n];
      const d = upper[s];
      positions.push(a.x, a.y, a.z, d.x, d.y, d.z, b.x, b.y, b.z, b.x, b.y, b.z, d.x, d.y, d.z, c.x, c.y, c.z);
    }
    lower = upper;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return paint(g, (p, n) => {
    // 껍질의 결: 옆면마다 밝기가 조금씩 다르고, 위로 갈수록 밝아진다.
    const streak = 0.9 + hash3(Math.round(Math.atan2(n.z, n.x) * 3), Math.round(p.y * 4), 0, seed) * 0.2;
    return THREE.MathUtils.lerp(shade[0], shade[1], p.y) * streak;
  });
}

/**
 * 줄기가 높이 t(0..1)에서 가운데로부터 얼마나 비켜나 있는지(밑동 반지름이 1인 단위). trunk 와 같은 씨앗·휘어짐을 주면 같은 값이다.
 * 가지를 줄기의 휜 자리에 정확히 붙일 때 쓴다.
 */
export function trunkOffset(seed: number, bend: number, t: number): [number, number] {
  const turn = mulberry32(seed * 131 + 7)() * Math.PI * 2;
  const off = Math.sin(t * Math.PI) * bend + Math.sin(t * Math.PI * 2) * bend * 0.35;
  return [Math.cos(turn) * off, Math.sin(turn) * off];
}

/**
 * 침엽수의 한 단: 가장자리가 들쭉날쭉하고 끝이 살짝 처진 치마 모양. 높이 1, 밑 반지름 1(예전 원뿔과 같은 약속).
 * 매끈한 원뿔을 쌓은 것보다 가지 끝이 살아 있는 전나무·잣나무처럼 보인다.
 */
export function firTier(seed: number, points = 9): THREE.BufferGeometry {
  const rng = mulberry32(seed * 53 + 3);
  const rim: THREE.Vector3[] = [];
  const mid: THREE.Vector3[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2;
    const tip = i % 2 === 0;
    // 가지 끝(tip)은 바깥으로 길고 아래로 처진다. 그 사이는 안으로 들어가 있다.
    const r = tip ? 1 + rng() * 0.14 : 0.68 + rng() * 0.1;
    rim.push(new THREE.Vector3(Math.cos(a) * r, tip ? -0.06 - rng() * 0.06 : 0.1, Math.sin(a) * r));
    mid.push(new THREE.Vector3(Math.cos(a) * r * 0.5, 0.48, Math.sin(a) * r * 0.5));
  }
  const apex = new THREE.Vector3(0, 1, 0);
  const center = new THREE.Vector3(0, 0.12, 0);
  const positions: number[] = [];
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  const count = rim.length;
  for (let i = 0; i < count; i++) {
    const n = (i + 1) % count;
    tri(rim[i], mid[i], rim[n]);
    tri(rim[n], mid[i], mid[n]);
    tri(mid[i], apex, mid[n]);
    // 밑면(아래에서 올려다볼 때 뚫려 보이지 않게).
    tri(rim[n], center, rim[i]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return paint(g, (p, n) => (n.y < -0.3 ? 0.62 : THREE.MathUtils.lerp(0.8, 1.1, p.y) + (hash3(Math.round(p.x * 9), 0, Math.round(p.z * 9), seed) - 0.5) * 0.08));
}

/** 풀 한 포기: 뿌리에서 바깥으로 휘어지는 얇은 잎 여러 장. 양면 재질로 그린다. */
export function grassTuft(seed: number, blades = 6): THREE.BufferGeometry {
  const rng = mulberry32(seed * 71 + 5);
  const positions: number[] = [];
  const shades: number[] = [];
  for (let b = 0; b < blades; b++) {
    const turn = (b / blades) * Math.PI * 2 + rng() * 0.6;
    const height = 0.32 + rng() * 0.26;
    const lean = 0.12 + rng() * 0.2;
    const width = 0.05 + rng() * 0.025;
    const dx = Math.cos(turn);
    const dz = Math.sin(turn);
    // 잎의 옆 방향(잎의 너비가 놓이는 쪽).
    const sx = -dz;
    const sz = dx;
    const steps = 3;
    let prev: [THREE.Vector3, THREE.Vector3] | null = null;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const out = lean * t * t * 1.6 + 0.03;
      const w = width * (1 - t * 0.92);
      const cx = dx * out;
      const cz = dz * out;
      const y = height * t;
      const l = new THREE.Vector3(cx - sx * w, y, cz - sz * w);
      const r = new THREE.Vector3(cx + sx * w, y, cz + sz * w);
      if (prev) {
        const [pl, pr] = prev;
        positions.push(pl.x, pl.y, pl.z, pr.x, pr.y, pr.z, l.x, l.y, l.z, pr.x, pr.y, pr.z, r.x, r.y, r.z, l.x, l.y, l.z);
        const lo = 0.72 + (t - 1 / steps) * 0.4;
        const hi = 0.72 + t * 0.4;
        shades.push(lo, lo, hi, lo, hi, hi);
      }
      prev = [l, r];
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.computeVertexNormals();
  const colors = new Float32Array(shades.length * 3);
  shades.forEach((s, i) => colors.set([s, s, s], i * 3));
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

/**
 * 들꽃 한 송이를 세 부분으로 돌려준다: 꽃잎(인스턴스 색을 받는다), 꽃술, 줄기와 잎.
 * 꽃잎은 납작한 다섯 장이 살짝 위로 벌어진 모양이다.
 */
export function flowerParts(seed: number): { petals: THREE.BufferGeometry; heart: THREE.BufferGeometry; stem: THREE.BufferGeometry } {
  const rng = mulberry32(seed * 17 + 9);
  const height = 0.2 + rng() * 0.08;
  const petals: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const g = new THREE.SphereGeometry(0.05, 5, 3);
    g.scale(1, 0.32, 0.62);
    g.translate(0.052, 0, 0);
    g.rotateZ(0.32);
    g.rotateY((i / 5) * Math.PI * 2 + rng() * 0.2);
    g.translate(0, height, 0);
    petals.push(paint(g, (_p, n) => 0.9 + n.y * 0.14));
  }
  const heart = new THREE.SphereGeometry(0.026, 5, 4);
  heart.translate(0, height + 0.012, 0);
  const stalk = new THREE.CylinderGeometry(0.007, 0.011, height, 4, 1, true);
  stalk.translate(0, height / 2, 0);
  const leaf = new THREE.SphereGeometry(0.045, 4, 3);
  leaf.scale(1, 0.18, 0.5);
  leaf.rotateZ(0.5);
  leaf.translate(0.04, height * 0.38, 0);
  leaf.rotateY(rng() * 6.28);
  return { petals: fuse(petals), heart: paint(heart), stem: fuse([paint(stalk), paint(leaf, (_p, n) => 0.9 + n.y * 0.15)]) };
}

/** 모서리를 깎은 판자·각재. 가구와 시설물의 기본 조각이다. bevel 은 깎는 깊이. */
export function chamferBox(width: number, height: number, depth: number, bevel = 0.012): THREE.BufferGeometry {
  const w = width / 2;
  const h = height / 2;
  const d = depth / 2;
  const b = Math.min(bevel, w * 0.45, h * 0.45, d * 0.45);
  // 위아래 면을 조금 줄인 팔각 기둥 꼴: 윗면·아랫면의 가장자리가 비스듬히 깎여 빛을 받는다.
  const shape = new THREE.Shape();
  shape.moveTo(-w + b, -d);
  shape.lineTo(w - b, -d);
  shape.lineTo(w, -d + b);
  shape.lineTo(w, d - b);
  shape.lineTo(w - b, d);
  shape.lineTo(-w + b, d);
  shape.lineTo(-w, d - b);
  shape.lineTo(-w, -d + b);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: height - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, steps: 1 });
  // Extrude 는 z 로 솟는다. y 로 세우고 가운데로 옮긴다.
  g.rotateX(-Math.PI / 2);
  g.translate(0, -h + b, 0);
  return paint(g, (_p, n) => 0.86 + n.y * 0.16 + n.x * 0.03);
}

/** 재질: 꼭짓점의 밝기와 (있으면) 인스턴스 색을 함께 쓰는 각진 재질. */
export function faceted(color: THREE.ColorRepresentation = "#ffffff", extra: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color, vertexColors: true, flatShading: true, ...extra });
}
