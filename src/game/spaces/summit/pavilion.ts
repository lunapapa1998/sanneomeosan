import * as THREE from "three";
import { enhanceFoliage } from "@/game/core/instancing";
import { lerp } from "@/game/core/math";
import { chamferBox, faceted, fuse, paint } from "@/game/core/shapes";
import { buildLightPoints, type LightPoint } from "./glow";
import { PAVILION } from "./world";

/**
 * 18차 보완(실제 조형 개선): 광장 북서쪽의 팔각정.
 * 예전에는 원기둥과 원뿔을 쌓은 모양이라 지붕이 납작한 깔때기였다. 이제 직접 빚은 정자다(어떤 건물의 도면이나 자산도 베끼지 않았다).
 * - 두 단의 돌 기단과 마루, 동쪽(광장 쪽)의 디딤돌, 입구를 뺀 일곱 면의 낮은 난간
 * - 주춧돌 위의 붉은 기둥 여덟, 기둥머리, 단청을 칠한 두 겹의 들보(끝은 주황 머리초)
 * - 처마 끝이 위로 들린 두 겹의 기와지붕: 오목하게 휜 지붕면, 기왓골, 짙은 처마 끝, 초록 서까래가 비치는 처마 밑, 서까래 끝의 마구리,
 *   모서리마다 흰 추녀마루
 * - 윗층의 붉은 벽과 살창(안에서 새어 나오는 따뜻한 빛), 처마 밑에 매단 등롱, 꼭대기의 절병통
 * 밤의 빛(달빛, 가로등)을 그대로 받는 Lambert 재질이고, 스스로 빛나는 것(창, 등롱)만 따로 그린다.
 * 카메라가 가까이 오면 예전처럼 점점이 비쳐 보인다(enhanceFoliage).
 */

const TAU = Math.PI * 2;
const SIDES = 8;
/** 모서리가 놓이는 방향. 면 하나가 정동(광장 쪽, +x)을 본다. */
const TURN = Math.PI / 8;

const RED = "#A8483F";
const RED_DARK = "#7E3A33";
const GREEN = "#3F7F72";
const GREEN_DARK = "#2E5A55";
const BLUE = "#3E6E86";
const ORANGE = "#C8703F";
const CREAM = "#E2D3A8";
const TILE = "#4A546A";
const RIDGE = "#B9BEC9";
const STONE = "#8E94A4";
const STONE_DARK = "#767D8F";
const STONE_LIGHT = "#A3A9B9";
const WOOD = "#9A7B5E";
const GOLD = "#C9B37A";

/** 윗면은 밝게, 아랫면은 그늘지게. */
const SHADE = (_p: THREE.Vector3, n: THREE.Vector3) => 0.88 + n.y * 0.14;

const cornerAngle = (k: number) => TURN + (k / SIDES) * TAU;

/** 모서리 반지름이 1인 팔각형 둘레의 점. s 는 둘레를 따라 0..SIDES(정수가 모서리). */
function rimPoint(s: number): [number, number] {
  const k = Math.floor(s);
  const f = s - k;
  const a0 = cornerAngle(k);
  const a1 = cornerAngle(k + 1);
  return [lerp(Math.sin(a0), Math.sin(a1), f), lerp(Math.cos(a0), Math.cos(a1), f)];
}

/** 아래가 y0 인 팔각(또는 sides 각) 기둥 조각. 모서리가 지붕의 모서리와 같은 방향이다. */
function drum(rTop: number, rBottom: number, y0: number, h: number, tint: string, x = 0, z = 0, sides = SIDES): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, sides);
  g.rotateY(TURN);
  g.translate(x, y0 + h / 2, z);
  return paint(g, SHADE, tint);
}

/** 두 점 사이에 놓인 들보(모서리 깎은 각재). y 는 들보의 가운데 높이. */
function beam(ax: number, az: number, bx: number, bz: number, y: number, h: number, d: number, tint: string, trim = 0): THREE.BufferGeometry {
  const length = Math.hypot(bx - ax, bz - az) - trim;
  const g = chamferBox(length, h, d, 0.02);
  g.rotateY(Math.atan2(-(bz - az), bx - ax));
  g.translate((ax + bx) / 2, y, (az + bz) / 2);
  return paint(g, SHADE, tint);
}

const UP = new THREE.Vector3(0, 1, 0);

/** 두 점을 잇는 각재(추녀마루). */
function strut(a: THREE.Vector3, b: THREE.Vector3, w: number, tint: string): THREE.BufferGeometry {
  const length = a.distanceTo(b);
  const g = new THREE.BoxGeometry(w, length + w * 0.6, w * 0.8);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return paint(g, SHADE, tint);
}

interface RoofSpec {
  /** 처마 끝(모서리 반지름)과 지붕 위 끝의 반지름. */
  rEave: number;
  rTop: number;
  yEave: number;
  yTop: number;
  /** 모서리의 처마가 들리는 높이. */
  lift: number;
  /** 한 면을 나눈 칸(기왓골의 수). */
  cols: number;
  rows: number;
  /** 처마 끝의 두께. */
  thick: number;
  /** 처마 밑이 들보에 닿는 반지름과 높이. */
  rIn: number;
  yIn: number;
}

/**
 * 처마가 들린 팔각 지붕. 지붕면은 위로 갈수록 가팔라지는 오목한 곡면이고, 모서리로 갈수록 처마가 들리고 바깥으로 뻗는다.
 * 지붕면(기왓골), 처마 끝, 처마 밑(서까래), 서까래 마구리, 추녀마루를 돌려준다.
 */
function roof(spec: RoofSpec): THREE.BufferGeometry[] {
  const { rEave, rTop, yEave, yTop, lift, cols, rows, thick, rIn, yIn } = spec;
  const N = SIDES * cols;
  /** 모서리에 가까운 정도(모서리 1, 면의 가운데 0). */
  const cornerness = (i: number) => {
    const f = (i % cols) / cols;
    return Math.pow(1 - Math.min(f, 1 - f) * 2, 2);
  };
  const point = (i: number, k: number) => {
    const t = k / rows;
    const c = cornerness(i);
    const [ux, uz] = rimPoint(i / cols);
    const r = lerp(rEave, rTop, t) * (1 + 0.07 * c * (1 - t));
    const y = yEave + (yTop - yEave) * Math.pow(t, 1.6) + lift * c * Math.pow(1 - t, 2.4);
    return new THREE.Vector3(ux * r, y, uz * r);
  };

  const top: number[] = [];
  const topColor: number[] = [];
  const under: number[] = [];
  const underColor: number[] = [];
  const n = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  /** 삼각형 하나를 넣는다. want 가 원하는 쪽을 보도록 감는 순서를 맞춘다. */
  const tri = (list: number[], colors: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color, want: (normal: THREE.Vector3, center: THREE.Vector3) => boolean) => {
    e1.subVectors(b, a);
    e2.subVectors(c, a);
    n.crossVectors(e1, e2);
    const center = a.clone().add(b).add(c).multiplyScalar(1 / 3);
    const order = want(n, center) ? [a, b, c] : [a, c, b];
    for (const p of order) {
      list.push(p.x, p.y, p.z);
      colors.push(color.r, color.g, color.b);
    }
  };
  const upward = (normal: THREE.Vector3) => normal.y > 0;
  const downward = (normal: THREE.Vector3) => normal.y < 0;
  const outward = (normal: THREE.Vector3, center: THREE.Vector3) => normal.x * center.x + normal.z * center.z > 0;

  const tile = new THREE.Color(TILE);
  const color = new THREE.Color();
  // 지붕면: 칸마다 밝기를 번갈아 칠해 기왓골(암키와와 수키와의 줄)이 읽힌다.
  for (let k = 0; k < rows; k++) {
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      const a = point(i, k);
      const b = point(j, k);
      const c = point(j, k + 1);
      const d = point(i, k + 1);
      color.copy(tile).multiplyScalar((i % 2 ? 0.8 : 1) * (1 - k * 0.02));
      tri(top, topColor, a, b, c, color, upward);
      tri(top, topColor, a, c, d, color, upward);
    }
  }
  // 처마 끝(짙은 막새 줄)과 처마 밑.
  const fascia = new THREE.Color(TILE).multiplyScalar(0.62);
  const rafter = new THREE.Color(GREEN_DARK);
  const lowered = (i: number) => point(i, 0).sub(new THREE.Vector3(0, thick, 0));
  const inner = (i: number) => {
    const [ux, uz] = rimPoint(i / cols);
    return new THREE.Vector3(ux * rIn, yIn, uz * rIn);
  };
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    const a = point(i, 0);
    const b = point(j, 0);
    const la = lowered(i);
    const lb = lowered(j);
    tri(top, topColor, a, b, lb, fascia, outward);
    tri(top, topColor, a, lb, la, fascia, outward);
    // 처마 밑은 칸마다 밝기를 달리해 서까래가 줄지어 보인다.
    color.copy(rafter).multiplyScalar(i % 2 ? 0.78 : 1);
    const ia = inner(i);
    const ib = inner(j);
    tri(under, underColor, la, lb, ib, color, downward);
    tri(under, underColor, la, ib, ia, color, downward);
  }

  const surface = new THREE.BufferGeometry();
  surface.setAttribute("position", new THREE.Float32BufferAttribute([...top, ...under], 3));
  surface.setAttribute("color", new THREE.Float32BufferAttribute([...topColor, ...underColor], 3));
  surface.computeVertexNormals();

  const parts: THREE.BufferGeometry[] = [surface];
  // 서까래 마구리: 처마 밑에 줄지어 나온 크림색 끝.
  for (let i = 0; i < N; i++) {
    const mid = lowered(i).lerp(lowered((i + 1) % N), 0.5);
    const r = Math.hypot(mid.x, mid.z);
    const g = new THREE.BoxGeometry(0.075, 0.075, 0.12);
    g.rotateY(Math.atan2(mid.x, mid.z));
    g.translate((mid.x / r) * (r - 0.1), mid.y - 0.03, (mid.z / r) * (r - 0.1));
    parts.push(paint(g, SHADE, CREAM));
  }
  // 추녀마루: 모서리마다 처마 끝에서 지붕 위까지 휜 선을 따라 흰 마루를 얹는다.
  for (let s = 0; s < SIDES; s++) {
    const i = s * cols;
    for (let k = 0; k < rows; k++) {
      const a = point(i, k).add(new THREE.Vector3(0, 0.06, 0));
      const b = point(i, k + 1).add(new THREE.Vector3(0, 0.06, 0));
      parts.push(strut(a, b, 0.14, RIDGE));
    }
    // 들린 처마 끝의 작은 뿔(사래 끝).
    const tip = point(i, 0);
    const out = new THREE.Vector3(tip.x, 0, tip.z).normalize().multiplyScalar(0.2);
    parts.push(strut(tip.clone().add(new THREE.Vector3(0, 0.04, 0)), tip.clone().add(out).add(new THREE.Vector3(0, 0.16, 0)), 0.12, RIDGE));
  }
  return parts;
}

export function buildPavilion(): THREE.Object3D[] {
  const parts: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];

  // --- 기단과 마루 ---
  parts.push(drum(4.22, 4.3, 0, 0.3, STONE_DARK));
  parts.push(drum(3.98, 4.04, 0.3, 0.2, STONE));
  parts.push(drum(4.08, 4.08, 0.46, 0.06, STONE_LIGHT));
  parts.push(drum(3.78, 3.78, 0.52, 0.08, WOOD));
  // 동쪽(광장 쪽) 디딤돌 두 단.
  {
    const a = chamferBox(0.5, 0.2, 1.8, 0.02);
    a.translate(4.2, 0.1, 0);
    const b = chamferBox(0.42, 0.4, 1.6, 0.02);
    b.translate(3.82, 0.2, 0);
    parts.push(paint(a, SHADE, STONE_LIGHT), paint(b, SHADE, STONE));
  }

  // --- 기둥: 주춧돌, 붉은 기둥, 기둥머리 ---
  const COLUMN_R = 3.2;
  const corners = Array.from({ length: SIDES }, (_, k) => {
    const a = cornerAngle(k);
    return [Math.sin(a) * COLUMN_R, Math.cos(a) * COLUMN_R] as const;
  });
  for (const [x, z] of corners) {
    parts.push(drum(0.21, 0.27, 0.6, 0.16, STONE_LIGHT, x, z));
    parts.push(drum(0.13, 0.15, 0.76, 2.24, RED, x, z));
    const cap = chamferBox(0.3, 0.12, 0.3, 0.02);
    cap.rotateY(Math.atan2(x, z));
    cap.translate(x, 3.0, z);
    parts.push(paint(cap, SHADE, BLUE));
  }

  // --- 들보: 아래 창방(초록, 끝은 주황 머리초)과 위 평방 ---
  for (let k = 0; k < SIDES; k++) {
    const [ax, az] = corners[k];
    const [bx, bz] = corners[(k + 1) % SIDES];
    parts.push(beam(ax, az, bx, bz, 2.86, 0.2, 0.16, GREEN, 0.1));
    for (const f of [0.14, 0.86]) {
      const cx = lerp(ax, bx, f);
      const cz = lerp(az, bz, f);
      const dx = (bx - ax) * 0.1;
      const dz = (bz - az) * 0.1;
      parts.push(beam(cx - dx, cz - dz, cx + dx, cz + dz, 2.86, 0.215, 0.175, ORANGE));
    }
    parts.push(beam(ax, az, bx, bz, 3.06, 0.14, 0.2, GREEN_DARK, -0.12));
  }
  // 우물천장(처마 밑 안쪽).
  parts.push(drum(3.5, 3.5, 3.16, 0.04, GREEN_DARK));

  // --- 낮은 난간: 입구(동쪽 면)를 뺀 일곱 면 ---
  const RAIL_R = 3.62;
  const railCorners = Array.from({ length: SIDES }, (_, k) => {
    const a = cornerAngle(k);
    return [Math.sin(a) * RAIL_R, Math.cos(a) * RAIL_R] as const;
  });
  // 입구 면: 모서리 1과 2 사이(가운데가 +x).
  const ENTRANCE = 1;
  for (let k = 0; k < SIDES; k++) {
    const [ax, az] = railCorners[k];
    parts.push(drum(0.05, 0.05, 0.6, 0.55, RED_DARK, ax, az, 4));
    if (k === ENTRANCE) continue;
    const [bx, bz] = railCorners[(k + 1) % SIDES];
    parts.push(beam(ax, az, bx, bz, 1.06, 0.06, 0.08, RED_DARK, 0.06));
    parts.push(beam(ax, az, bx, bz, 0.72, 0.05, 0.06, RED_DARK, 0.06));
    for (let q = 1; q <= 4; q++) {
      const f = q / 5;
      const g = chamferBox(0.04, 0.32, 0.04, 0.008);
      g.translate(lerp(ax, bx, f), 0.89, lerp(az, bz, f));
      parts.push(paint(g, SHADE, RED_DARK));
    }
  }

  // --- 아래 지붕 ---
  parts.push(...roof({ rEave: 5.0, rTop: 2.35, yEave: 3.5, yTop: 4.52, lift: 0.55, cols: 6, rows: 5, thick: 0.14, rIn: 3.5, yIn: 3.2 }));
  parts.push(drum(2.3, 2.42, 4.48, 0.12, RIDGE));

  // --- 윗층: 붉은 벽과 살창 ---
  parts.push(drum(2.1, 2.12, 4.56, 0.7, RED));
  const apothem = 2.1 * Math.cos(Math.PI / SIDES);
  const side = 2 * 2.1 * Math.sin(Math.PI / SIDES);
  for (let k = 0; k < SIDES; k++) {
    const a = cornerAngle(k) + Math.PI / SIDES;
    const sx = Math.sin(a);
    const sz = Math.cos(a);
    // 창: 벽보다 조금 앞에 놓인 빛나는 판.
    const pane = new THREE.PlaneGeometry(side * 0.62, 0.42);
    pane.rotateY(a);
    pane.translate(sx * (apothem + 0.012), 4.9, sz * (apothem + 0.012));
    glow.push(paint(pane));
    // 살: 세로 둘, 가로 하나.
    for (const u of [-1, 1]) {
      const g = new THREE.BoxGeometry(0.035, 0.42, 0.03);
      g.rotateY(a);
      const ox = Math.cos(a) * u * side * 0.1;
      const oz = -Math.sin(a) * u * side * 0.1;
      g.translate(sx * (apothem + 0.03) + ox, 4.9, sz * (apothem + 0.03) + oz);
      parts.push(paint(g, SHADE, RED_DARK));
    }
    const bar = new THREE.BoxGeometry(side * 0.62, 0.035, 0.03);
    bar.rotateY(a);
    bar.translate(sx * (apothem + 0.03), 4.9, sz * (apothem + 0.03));
    parts.push(paint(bar, SHADE, RED_DARK));
  }
  parts.push(drum(2.32, 2.32, 5.26, 0.18, GREEN));
  parts.push(drum(2.36, 2.36, 5.44, 0.05, ORANGE));

  // --- 위 지붕과 절병통 ---
  parts.push(...roof({ rEave: 3.5, rTop: 0.34, yEave: 5.6, yTop: 6.95, lift: 0.45, cols: 5, rows: 6, thick: 0.12, rIn: 2.36, yIn: 5.49 }));
  parts.push(drum(0.38, 0.44, 6.88, 0.14, RIDGE));
  parts.push(drum(0.22, 0.3, 7.02, 0.12, GOLD, 0, 0, 10));
  {
    const bulb = new THREE.SphereGeometry(0.2, 10, 6);
    bulb.translate(0, 7.32, 0);
    parts.push(paint(bulb, SHADE, GOLD));
  }
  parts.push(drum(0.08, 0.12, 7.5, 0.12, GOLD, 0, 0, 10));
  parts.push(drum(0.005, 0.06, 7.62, 0.32, GOLD, 0, 0, 6));

  // --- 처마 밑의 등롱: 몸통은 빛나고 위아래 테는 짙은 붉은색 ---
  const LANTERN_R = 2.2;
  const LANTERN_Y = 3.0;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    const x = Math.sin(a) * LANTERN_R;
    const z = Math.cos(a) * LANTERN_R;
    const body = new THREE.CylinderGeometry(0.13, 0.13, 0.22, 8);
    body.translate(x, LANTERN_Y, z);
    glow.push(paint(body));
    parts.push(drum(0.09, 0.145, LANTERN_Y + 0.11, 0.04, RED_DARK, x, z));
    parts.push(drum(0.145, 0.09, LANTERN_Y - 0.15, 0.04, RED_DARK, x, z));
    parts.push(drum(0.008, 0.008, LANTERN_Y + 0.15, 0.03, RED_DARK, x, z, 4));
  }

  const material = faceted();
  enhanceFoliage(material, { fadeNear: 4, fadeFar: 7 });
  const mesh = new THREE.Mesh(fuse(parts), material);
  mesh.position.set(PAVILION.x, PAVILION.y - 0.1, PAVILION.z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  // 창과 등롱: 장면의 빛과 무관하게 따뜻하게 빛난다. 가까이 오면 정자 몸체와 함께 비쳐 보이도록 같은 처리를 한다.
  const glowMaterial = new THREE.MeshLambertMaterial({ color: "#000000", emissive: "#F2B36E", emissiveIntensity: 1, side: THREE.DoubleSide });
  enhanceFoliage(glowMaterial, { fadeNear: 4, fadeFar: 7 });
  const glowMesh = new THREE.Mesh(fuse(glow), glowMaterial);
  glowMesh.position.copy(mesh.position);

  // 등롱 둘레의 빛무리(예전과 같은 자리).
  const WARM = new THREE.Color("#FFD9A0");
  const lanterns: LightPoint[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    lanterns.push({ x: PAVILION.x + Math.sin(a) * LANTERN_R, y: PAVILION.y + 2.9, z: PAVILION.z + Math.cos(a) * LANTERN_R, size: 1.1, color: WARM, power: 0.6 });
  }
  return [mesh, glowMesh, buildLightPoints(lanterns, { soft: 0, seed: 9 })];
}
