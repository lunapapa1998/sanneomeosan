import * as THREE from "three";
import { mulberry32 } from "@/game/core/math";
import { faceted } from "@/game/core/shapes";
import { facePaint, hash3, join, moss } from "./geo";

/**
 * 18차 디자인 보완: 이끼 낀 그루터기. 예전에는 원기둥 하나에 판 하나, 공 세 개였다.
 * 이제는 한 덩어리(그리기 호출 하나) 안에 다음을 빚는다:
 * - 밑동이 벌어지고 세로 골이 진 나무껍질, 땅속으로 파고드는 뿌리 다섯 가닥.
 * - 톱으로 자른 면: 껍질의 테두리, 옅은 변재, 번갈아 짙고 옅은 나이테, 한쪽으로 치우친 고갱이, 마르며 갈라진 금 하나.
 * - 자른 면의 가장자리와 밑동에 앉은 이끼 덩어리, 밑동의 작은 버섯들(갓 아래의 주름까지).
 * 면마다 한 색을 칠해(각진 명암) 숲의 다른 로우폴리 사물과 어울린다. 크기와 자리(충돌 반지름 0.34)는 예전 그대로다.
 */

const SIDES = 14;
const BARK = new THREE.Color("#5E4433");
const BARK_LIGHT = new THREE.Color("#7A5A42");
const BARK_DARK = new THREE.Color("#3F2E23");
const SAP = new THREE.Color("#E2C79B");
const RING_LIGHT = new THREE.Color("#D2AE7C");
const RING_DARK = new THREE.Color("#B48D5E");
const PITH = new THREE.Color("#8A6744");
const CRACK = new THREE.Color("#6E5238");
const STEM = new THREE.Color("#F1E6D0");
const GILL = new THREE.Color("#E6D6B8");

/** 자른 면의 높이와 고갱이의 자리(가운데에서 조금 비켜 있다). */
const TOP = 0.335;
const PITH_AT: [number, number] = [0.035, -0.025];

/** 껍질의 세로 골: 옆면마다 반지름을 조금씩 달리한다(같은 각도의 꼭짓점은 같은 값을 받아 틈이 벌어지지 않는다). */
function ridge(s: number): number {
  return 1 + (s % 2 === 0 ? 0.045 : -0.035) + Math.sin(s * 2.7) * 0.02;
}

/** 높이 t 에서의 반지름: 밑동은 넓게 벌어지고 위로 갈수록 조금 좁아진다. */
function radiusAt(y: number): number {
  const t = THREE.MathUtils.clamp((y + 0.12) / (TOP + 0.12), 0, 1);
  return 0.27 + 0.1 * Math.pow(1 - t, 2.4);
}

function buildBark(): THREE.BufferGeometry {
  const levels = [-0.12, -0.02, 0.07, 0.16, 0.25, TOP - 0.004];
  const ring = (y: number) =>
    Array.from({ length: SIDES }, (_, s) => {
      const a = (s / SIDES) * Math.PI * 2;
      const r = radiusAt(y) * ridge(s);
      return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    });
  const positions: number[] = [];
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => positions.push(a.x, a.y, a.z, d.x, d.y, d.z, b.x, b.y, b.z, b.x, b.y, b.z, d.x, d.y, d.z, c.x, c.y, c.z);
  let lower = ring(levels[0]);
  for (let k = 1; k < levels.length; k++) {
    const upper = ring(levels[k]);
    for (let s = 0; s < SIDES; s++) {
      const n = (s + 1) % SIDES;
      quad(lower[s], lower[n], upper[n], upper[s]);
    }
    lower = upper;
  }
  // 껍질의 윗면(자른 면을 둘러싼 테두리): 바깥 가장자리에서 안쪽 변재까지 살짝 비스듬히.
  const inner = Array.from({ length: SIDES }, (_, s) => {
    const a = (s / SIDES) * Math.PI * 2;
    const r = 0.232 * (1 + (ridge(s) - 1) * 0.4);
    return new THREE.Vector3(Math.cos(a) * r, TOP, Math.sin(a) * r);
  });
  for (let s = 0; s < SIDES; s++) {
    const n = (s + 1) % SIDES;
    quad(lower[s], lower[n], inner[n], inner[s]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return facePaint(g, (c, n, out) => {
    // 세로 결: 옆면마다 밝기가 다르고, 골(어두운 면)과 등(밝은 면)이 번갈아 난다. 아래는 흙에 젖어 짙다.
    const streak = hash3(Math.round(Math.atan2(c.z, c.x) * 4), Math.round(c.y * 9), 0, 5);
    out.copy(BARK).lerp(streak > 0.6 ? BARK_LIGHT : BARK_DARK, Math.abs(streak - 0.5) * 0.9);
    out.multiplyScalar(0.86 + Math.max(0, n.y) * 0.25 + THREE.MathUtils.clamp(c.y, -0.1, 0.3) * 0.5);
    if (n.y > 0.6) out.copy(BARK_DARK).lerp(BARK, 0.6);
  });
}

/** 자른 면: 고갱이에서 바깥으로 고리를 나눠 나이테를 칠한다. 고리는 둥글지 않고 조금씩 일렁인다. */
function buildCut(): THREE.BufferGeometry {
  const rings = [0, 0.03, 0.06, 0.09, 0.12, 0.15, 0.18, 0.205, 0.232];
  const seg = SIDES * 2;
  const point = (k: number, s: number) => {
    const a = (s / seg) * Math.PI * 2;
    const f = rings[k] / 0.232;
    // 고갱이가 비켜 있으니, 안쪽 고리일수록 고갱이 쪽으로 쏠린다. 바깥 고리는 껍질의 테두리와 맞물린다.
    const wobble = 1 + Math.sin(a * 3 + k) * 0.035 * f;
    const r = rings[k] * wobble * (s % 2 === 0 ? 1 : 1 + (ridge(s / 2) - 1) * 0.4 * f);
    const cx = PITH_AT[0] * (1 - f);
    const cz = PITH_AT[1] * (1 - f);
    return new THREE.Vector3(cx + Math.cos(a) * r, TOP + 0.002 - f * 0.002, cz + Math.sin(a) * r);
  };
  const positions: number[] = [];
  const band: number[] = [];
  for (let k = 0; k < rings.length - 1; k++) {
    for (let s = 0; s < seg; s++) {
      const n = (s + 1) % seg;
      const a = point(k, s);
      const b = point(k, n);
      const c = point(k + 1, n);
      const d = point(k + 1, s);
      // 위에서 보아 반시계 방향(면이 위를 보게).
      if (k === 0) positions.push(a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
      else positions.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z);
      // 마르며 갈라진 금: 한 방향(s 가 3~4)으로 고갱이에서 바깥까지.
      const crack = s === 3 && k > 0 && k < rings.length - 2;
      const id = crack ? -1 : k;
      for (let q = 0; q < (k === 0 ? 1 : 2); q++) band.push(id);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  let face = 0;
  return facePaint(g, (_c, _n, out) => {
    const k = band[face++];
    if (k === -1) out.copy(CRACK);
    else if (k === 0) out.copy(PITH);
    else if (k === rings.length - 2) out.copy(SAP);
    else out.copy(k % 2 ? RING_LIGHT : RING_DARK).multiplyScalar(0.97 + (k / rings.length) * 0.06);
  });
}

/** 땅으로 파고드는 뿌리 하나: 밑동에서 나와 둥글게 휘어 흙에 묻힌다. */
function buildRoot(angle: number, length: number, girth: number): THREE.BufferGeometry {
  // 밑동에서 짧게 나와 곧 땅속으로 파고든다. 그루터기가 비탈에 있어, 길게 뻗으면 내리막 쪽 뿌리 끝이 말뚝처럼 드러났다.
  const pts = [
    [0.2, 0.12],
    [0.27 + length * 0.3, 0.05],
    [0.27 + length * 0.6, -0.03],
    [0.27 + length * 0.85, -0.17],
  ];
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [r0, y0] = pts[i];
    const [r1, y1] = pts[i + 1];
    const from = new THREE.Vector3(Math.cos(angle) * r0, y0, Math.sin(angle) * r0);
    const to = new THREE.Vector3(Math.cos(angle) * r1, y1, Math.sin(angle) * r1);
    const ga = girth * (1 - i * 0.2);
    const gb = girth * (1 - (i + 1) * 0.2);
    const g = new THREE.CylinderGeometry(gb, ga, from.distanceTo(to) + ga * 0.6, 6, 1, false);
    const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
    m.setPosition(from.clone().add(to).multiplyScalar(0.5));
    g.applyMatrix4(m);
    parts.push(
      facePaint(g, (c, n, out) => {
        out.copy(BARK).lerp(BARK_LIGHT, Math.max(0, n.y) * 0.5);
        out.multiplyScalar(0.85 + hash3(Math.round(c.x * 40), Math.round(c.y * 40), Math.round(c.z * 40), 2) * 0.2);
      }),
    );
  }
  return join(parts);
}

/** 버섯 하나: 살짝 기운 대, 둥근 갓, 갓 아래의 주름(옅은 원판). */
function buildMushroom(x: number, z: number, height: number, cap: number, color: THREE.Color, lean: number): THREE.BufferGeometry {
  const tip = new THREE.Vector3(x + Math.sin(lean) * height * 0.25, height, z + Math.cos(lean) * height * 0.08);
  const stem = new THREE.CylinderGeometry(cap * 0.28, cap * 0.36, height + 0.03, 7, 1, false);
  const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().sub(new THREE.Vector3(x, -0.03, z)).normalize()));
  m.setPosition(new THREE.Vector3(x, -0.03, z).add(tip).multiplyScalar(0.5));
  stem.applyMatrix4(m);
  const dome = new THREE.SphereGeometry(cap, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  dome.scale(1, 0.62, 1);
  dome.translate(tip.x, tip.y - cap * 0.05, tip.z);
  const gills = new THREE.CircleGeometry(cap * 0.96, 10);
  gills.rotateX(Math.PI / 2);
  gills.translate(tip.x, tip.y - cap * 0.05 - 0.001, tip.z);
  const light = color.clone().lerp(new THREE.Color("#F3E2C4"), 0.45);
  return join([
    facePaint(stem, (_c, n, out) => out.copy(STEM).multiplyScalar(0.88 + (n.x + 1) * 0.06)),
    facePaint(dome, (c, n, out) => out.copy(light).lerp(color, THREE.MathUtils.smoothstep(c.y, tip.y + cap * 0.1, tip.y + cap * 0.5)).multiplyScalar(0.9 + Math.max(0, n.y) * 0.15)),
    facePaint(gills, (_c, _n, out) => out.copy(GILL)),
  ]);
}

let stumpMaterial: THREE.MeshLambertMaterial | null = null;

/** 면마다 각진 색을 쓰는 재질(공통 도구의 faceted, 꼭짓점의 색이 곧 실제 색). */
export function stumpMaterialOnce(): THREE.MeshLambertMaterial {
  if (!stumpMaterial) stumpMaterial = faceted("#ffffff");
  return stumpMaterial;
}

let stumpGeometry: THREE.BufferGeometry | null = null;

/** 그루터기 한 덩어리(숲길에 하나뿐이라 한 번 만들어 다시 쓴다). 기준: 땅의 가운데, 위가 +y. */
export function stumpGeometryOnce(): THREE.BufferGeometry {
  if (stumpGeometry) return stumpGeometry;
  const rng = mulberry32(911);
  const parts: THREE.BufferGeometry[] = [buildBark(), buildCut()];
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + 0.35 + (rng() - 0.5) * 0.5;
    parts.push(buildRoot(angle, 0.16 + rng() * 0.12, 0.062 + rng() * 0.02));
  }
  // 이끼: 자른 면의 가장자리 두 곳에 걸치고, 밑동 한쪽(그늘진 북쪽)을 덮는다.
  parts.push(moss(3, [0.19, TOP + 0.005, 0.1], [0.085, 0.032, 0.07], 0.6));
  parts.push(moss(7, [-0.08, TOP + 0.004, -0.2], [0.075, 0.028, 0.06], 1.2));
  parts.push(moss(11, [-0.27, 0.13, 0.12], [0.07, 0.11, 0.1], 0.3));
  parts.push(moss(13, [-0.3, 0.03, -0.06], [0.1, 0.06, 0.13], 0.9));
  parts.push(moss(17, [0.05, 0.01, -0.36], [0.12, 0.04, 0.08], 0.2));
  // 버섯: 예전과 같은 자리(밑동의 해 드는 쪽)에 셋, 그 곁에 아주 작은 것 둘.
  parts.push(buildMushroom(0.36, 0.05, 0.11, 0.048, new THREE.Color("#D9B38C"), 0.4));
  parts.push(buildMushroom(0.44, 0.16, 0.08, 0.054, new THREE.Color("#C98F5E"), -0.3));
  parts.push(buildMushroom(0.3, 0.24, 0.07, 0.06, new THREE.Color("#D9B38C"), 0.8));
  parts.push(buildMushroom(0.41, 0.0, 0.04, 0.026, new THREE.Color("#C98F5E"), 0.2));
  parts.push(buildMushroom(0.25, 0.31, 0.035, 0.022, new THREE.Color("#D9B38C"), -0.5));
  stumpGeometry = join(parts);
  return stumpGeometry;
}
