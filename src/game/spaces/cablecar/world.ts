import { sharedContentOn } from "@/lib/travel";
import * as THREE from "three";
import { clamp, fbm2, lerp, mulberry32, smoothstep, valueNoise2 } from "@/game/core/math";
import type { ActivityInteractable, Anchor, CameraShot, CircleCollider, Interactable, SpaceRuntime, XZ } from "@/game/core/types";
import { CABLECAR_TEXT as T } from "./content";

/**
 * 남산케이블카의 지형·승강장·줄·나무·도시 배치를 계산한다.
 * 모델 파일 없이 숫자만으로 만든다. 실제 남산의 측량값이 아니라 분위기를 옮긴 것이다.
 *
 * 방위: 산 위쪽 = -z, 산 아래(도시) = +z, 해가 지는 쪽 = -x.
 * 높이: 줄의 한가운데가 원점 높이에 오도록 잡았다. 그림자가 원점을 중심으로 그려지기 때문에,
 * 두 승강장이 그림자 범위에 똑같이 들어오게 하려는 것이다.
 */

/** 도시 바닥 높이. */
export const FLOOR_Y = -54;
/** 승강장 바닥 높이. */
export const LOWER_Y = -33;
export const UPPER_Y = 33;
export const SUMMIT_Y = 50;
/**
 * 줄 두 가닥의 좌우 위치. 방문자가 타는 쪽은 동쪽(+x) 줄이다.
 * 따라가는 카메라를 줄 바깥(동쪽)에 두면, 객차 너머로 해가 지는 서쪽이 함께 보인다.
 */
export const LINE_X = 3;
export const RIDE_X = LINE_X;
/** 객차가 멈춰 서는 자리(객차 한가운데). */
export const DOCK_LOWER_Z = 112;
export const DOCK_UPPER_Z = -112;
/** 줄에서 객차 바닥까지의 길이. */
export const HANG = 5.75;
/** 승강장 끝의 큰 바퀴. 줄이 여기서 돌아 나간다. */
export const WHEEL_Z = 116.5;
export const PYLON_Z: readonly number[] = [37.33, -37.33];
/** 승강장 데크(아래 승강장 기준. 위 승강장은 z 부호만 뒤집는다). */
export const DECK = { halfWidth: 8.2, edge: 113.9, back: 134 } as const;
/** 걸을 수 있는 범위. 난간 안쪽이다. */
export const WALK = { halfWidth: 7.3, front: 114.7, back: 133.2 } as const;
export const CABIN = { halfWidth: 1.2, halfLength: 1.7, wall: 0.95, roof: 2.5 } as const;
export const TOWER = { x: 6, z: -206 } as const;
export const RIDE_ACTIVITY = "ride";
/**
 * 17차(지시 11-4): 추억이 걸리는 난간. 산 위 승강장의 서쪽 난간 안쪽, 위아래 가로대 사이에 작은 엽서 카드를 건다.
 * 위 가로대(1.05m)보다 낮게 걸어 서울 쪽 조망을 가리지 않는다. 카드의 크기와 간격은 모두 같다.
 */
export const MEMORY_RAIL = { x: -(8.2 - 0.2) + 0.08, z0: -129.6, z1: -118.4, y: 0.8, count: 9 } as const;

/** 줄이 걸리는 점들 (z, 높이). 철탑에서 살짝 들어 올려 객차가 숲 위로 뜨게 한다. */
const SUPPORTS: readonly [number, number][] = [
  [DOCK_LOWER_Z, LOWER_Y + HANG],
  [PYLON_Z[0], -2.25],
  [PYLON_Z[1], 20.75],
  [DOCK_UPPER_Z, UPPER_Y + HANG],
];
/** 지점 사이에서 줄이 처지는 깊이. */
const SAG = 1.9;

/** z 위치에서의 줄 높이. 승강장 안에서는 수평이다. */
export function cableY(z: number): number {
  if (z >= SUPPORTS[0][0]) return SUPPORTS[0][1];
  const last = SUPPORTS[SUPPORTS.length - 1];
  if (z <= last[0]) return last[1];
  for (let i = 0; i < SUPPORTS.length - 1; i++) {
    const a = SUPPORTS[i];
    const b = SUPPORTS[i + 1];
    if (z <= a[0] && z >= b[0]) {
      const t = (a[0] - z) / (a[0] - b[0]);
      return lerp(a[1], b[1], t) - SAG * 4 * t * (1 - t);
    }
  }
  return last[1];
}

/** 객차 바닥이 지나가는 높이. */
export function cabinFloorY(z: number): number {
  return cableY(z) - HANG;
}

/** 줄 바로 아래(산등성이 한가운데)의 땅 높이. */
function ridge(z: number): number {
  const t = (DOCK_LOWER_Z - z) / (DOCK_LOWER_Z - DOCK_UPPER_Z);
  // 아래 승강장 뒤: 도시 쪽으로 내려간다.
  if (t < 0) return lerp(LOWER_Y - 7, FLOOR_Y, smoothstep(0, 1, (z - DOCK_LOWER_Z) / 92));
  // 두 승강장 사이: 가운데가 깊게 패여서 객차가 높이 떠 보인다.
  if (t <= 1) return lerp(LOWER_Y, UPPER_Y, t) - (7 + 11 * Math.sin(Math.PI * t));
  // 위 승강장 뒤: 데크 뒤쪽은 땅에 닿고, 조금 더 오르면 타워가 선 꼭대기다.
  const b = DOCK_UPPER_Z - z;
  if (b < 22) return lerp(UPPER_Y - 7, UPPER_Y - 0.3, b / 22);
  if (b < 88) return lerp(UPPER_Y - 0.3, SUMMIT_Y, smoothstep(22, 88, b));
  if (b < 106) return SUMMIT_Y;
  return lerp(SUMMIT_Y, FLOOR_Y, smoothstep(106, 190, b));
}

/** 수식으로 구한 땅 높이. 격자 바깥(도시)에서도 쓸 수 있다. */
export function groundAt(x: number, z: number): number {
  const rise = ridge(z) - FLOOR_Y;
  const ax = Math.abs(x);
  // 산 아래로 갈수록 폭이 좁아지고, 해가 지는 서쪽이 더 빨리 트인다.
  const narrow = smoothstep(-80, 170, z);
  const w = x < 0 ? lerp(150, 90, narrow) : lerp(184, 114, narrow);
  const side = 1 - smoothstep(22, w, ax);
  // 동쪽으로 이어지는 낮은 어깨 봉우리.
  const sx = (x - 104) / 48;
  const sz = (z + 70) / 82;
  const shoulder = 24 * Math.exp(-(sx * sx + sz * sz)) * smoothstep(12, 44, x);
  let h = rise * side + shoulder;
  const body = Math.min(1, h / 16);
  const rough = fbm2(x * 0.02 + 3.1, z * 0.02 - 1.7, 11, 3);
  const detail = fbm2(x * 0.075, z * 0.075, 29, 2);
  // 줄 바로 아래는 다듬어 두어 승강장과 철탑이 땅에 정확히 앉는다.
  const open = smoothstep(9, 36, ax);
  h += (rough * 5.5 + detail * 1.3) * open * body;
  // 격자 가장자리에서는 도시 바닥과 이어지게 한다.
  h *= 1 - smoothstep(182, 200, ax);
  h *= 1 - smoothstep(-286, -304, z);
  return FLOOR_Y + Math.max(0, h);
}

const CELL = 7;
const GRID_NX = 58;
const GRID_NZ = 74;
const GRID_X0 = -(GRID_NX * CELL) / 2;
const GRID_Z0 = -308;

export interface TreeSpec {
  x: number;
  y: number;
  z: number;
  scale: number;
  tint: number;
  spin: number;
  /** 0 늘푸른나무, 1 활엽수, 2 벚나무 */
  kind: 0 | 1 | 2;
  /** 줄 가까이에 있어 줄기까지 그리는 나무. 먼 나무는 잎 덩어리 하나로 줄인다. */
  near: boolean;
}

export interface BuildingSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  spin: number;
  tone: number;
}

/** 탑승에 쓰는 것들. 장면이 매 프레임 이 값을 직접 바꾼다. */
export interface RideRig {
  anchor: Anchor;
  shot: CameraShot & { fov: number };
  boardLower: ActivityInteractable & { enabled: boolean };
  boardUpper: ActivityInteractable & { enabled: boolean };
}

export interface Placed {
  x: number;
  z: number;
  heading: number;
}

export interface CablecarWorld {
  runtime: SpaceRuntime;
  terrain: THREE.BufferGeometry;
  /** 면마다 색을 다시 칠할 때 쓰는 값 4개: 얼룩, 가파름, 산자락, 밝기. */
  terrainFaces: Float32Array;
  trees: TreeSpec[];
  buildings: BuildingSpec[];
  /** 도시의 불빛 위치(x, y, z 반복). */
  cityLights: Float32Array;
  rig: RideRig;
  bench: Placed;
  signLower: Placed;
  /** 계절을 건너는 길 게시판(17차에 아래 승강장으로). */
  seasonBoard: Placed;
  postbox: Placed;
  lamps: Placed[];
  viewers: Placed[];
  dispose(): void;
}

/**
 * 안내판의 충돌체: 판 가운데와 두 기둥(furniture.ts signStand 의 x = ±0.86).
 * 예전에는 가운데 원 하나라 기둥을 지나 걸을 수 있었다. 18차 후속에 타는 곳 판을 문 곁으로 옮기면서 기둥에도 둔다.
 */
function signColliders(sign: Placed): CircleCollider[] {
  const ax = Math.cos(sign.heading);
  const az = -Math.sin(sign.heading);
  return [
    { x: sign.x, z: sign.z, r: 0.6 },
    { x: sign.x - ax * 0.86, z: sign.z - az * 0.86, r: 0.3 },
    { x: sign.x + ax * 0.86, z: sign.z + az * 0.86, r: 0.3 },
  ];
}

export function createCablecarWorld(): CablecarWorld {
  // ---------- 지형 격자 ----------
  const stride = GRID_NX + 1;
  const heights = new Float32Array(stride * (GRID_NZ + 1));
  for (let iz = 0; iz <= GRID_NZ; iz++) {
    for (let ix = 0; ix <= GRID_NX; ix++) {
      heights[ix + iz * stride] = groundAt(GRID_X0 + ix * CELL, GRID_Z0 + iz * CELL);
    }
  }

  function gridHeight(x: number, z: number): number {
    let gx = (x - GRID_X0) / CELL;
    let gz = (z - GRID_Z0) / CELL;
    if (gx < 0 || gz < 0 || gx > GRID_NX || gz > GRID_NZ) return FLOOR_Y;
    gx = gx > GRID_NX - 0.0001 ? GRID_NX - 0.0001 : gx;
    gz = gz > GRID_NZ - 0.0001 ? GRID_NZ - 0.0001 : gz;
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;
    const k = ix + iz * stride;
    const h00 = heights[k];
    const h10 = heights[k + 1];
    const h01 = heights[k + stride];
    const h11 = heights[k + stride + 1];
    // 지형 메시와 같은 방식으로 삼각형을 나눈다.
    if (fx + fz <= 1) return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
    return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
  }

  const rng = mulberry32(20261201);

  // ---------- 지형 메시 ----------
  // 색은 계절마다 다시 칠하므로, 여기서는 면마다 "어떤 땅인지"만 적어 둔다.
  const tPos: number[] = [];
  const tFace: number[] = [];
  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const pts = [va, vb, vc];
  const pushFace = (i0: number, i1: number, i2: number) => {
    const idx = [i0, i1, i2];
    let cy = 0;
    for (let q = 0; q < 3; q++) {
      const k = idx[q];
      const ix = k % stride;
      const iz = (k - ix) / stride;
      pts[q].set(GRID_X0 + ix * CELL, heights[k], GRID_Z0 + iz * CELL);
      cy += heights[k] / 3;
    }
    // 완전히 평평한 도시 바닥은 큰 원판 하나가 대신한다.
    if (va.y <= FLOOR_Y + 0.01 && vb.y <= FLOOR_Y + 0.01 && vc.y <= FLOOR_Y + 0.01) return;
    e1.subVectors(vb, va);
    e2.subVectors(vc, va);
    e1.cross(e2).normalize();
    const cx = (va.x + vb.x + vc.x) / 3;
    const cz = (va.z + vb.z + vc.z) / 3;
    for (let q = 0; q < 3; q++) tPos.push(pts[q].x, pts[q].y, pts[q].z);
    tFace.push(
      valueNoise2(cx * 0.09, cz * 0.09, 5),
      smoothstep(0.12, 0.5, 1 - Math.abs(e1.y)),
      1 - smoothstep(FLOOR_Y + 0.4, FLOOR_Y + 8, cy),
      0.955 + rng() * 0.09,
    );
  };
  for (let iz = 0; iz < GRID_NZ; iz++) {
    for (let ix = 0; ix < GRID_NX; ix++) {
      const k = ix + iz * stride;
      pushFace(k, k + stride, k + 1);
      pushFace(k + 1, k + stride, k + stride + 1);
    }
  }
  const terrain = new THREE.BufferGeometry();
  terrain.setAttribute("position", new THREE.Float32BufferAttribute(tPos, 3));
  terrain.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(tPos.length).fill(1), 3));
  terrain.computeVertexNormals();
  terrain.computeBoundingSphere();
  const terrainFaces = new Float32Array(tFace);

  // ---------- 나무 ----------
  const trees: TreeSpec[] = [];
  const TREE_TOP = 6.9;
  for (let attempt = 0; attempt < 4800; attempt++) {
    const x = lerp(-196, 196, rng());
    const z = lerp(-296, 200, rng());
    const pick = rng();
    const kindRoll = rng();
    const size = rng();
    const tint = rng();
    const spin = rng() * Math.PI * 2;
    const y = gridHeight(x, z);
    if (y < FLOOR_Y + 2.4) continue;
    const ax = Math.abs(x);
    const near = ax < 58 && z > -175 && z < 150;
    // 승강장 건물, 철탑, 타워 자리는 비운다.
    if (ax < 11.5 && z > 104 && z < 147) continue;
    if (ax < 10.5 && z < -106 && z > -137) continue;
    if (x > 8 && x < 15.5 && z < -126 && z > -137) continue;
    if (Math.hypot(x - TOWER.x, z - TOWER.z) < 15) continue;
    if (Math.hypot(x, z - PYLON_Z[0]) < 3.4 || Math.hypot(x, z - PYLON_Z[1]) < 3.4) continue;
    if (pick > (near ? 0.9 : 0.5)) continue;
    const gap = near ? 5.6 : 9.5;
    let crowded = false;
    for (let i = 0; i < trees.length; i++) {
      const t = trees[i];
      if (Math.abs(t.x - x) < gap && Math.abs(t.z - z) < gap && Math.hypot(t.x - x, t.z - z) < gap) {
        crowded = true;
        break;
      }
    }
    if (crowded) continue;
    let scale = near ? 0.85 + size * 0.5 : 1 + size * 0.45;
    // 줄 아래의 나무는 객차 바닥에 닿지 않을 만큼만 자란다.
    if (ax < 9.5 && z < DOCK_LOWER_Z + 4 && z > DOCK_UPPER_Z - 4) {
      const fit = (cabinFloorY(clamp(z, DOCK_UPPER_Z, DOCK_LOWER_Z)) - 2.6 - y) / TREE_TOP;
      if (fit < 0.6) continue;
      scale = Math.min(scale, fit);
    }
    // 위 승강장 둘레의 나무는 데크보다 낮게 두어 전망을 가리지 않는다.
    if (ax < 38 && z < -98 && z > -140) {
      const fit = (UPPER_Y - 0.8 - y) / TREE_TOP;
      if (fit < 0.6) continue;
      scale = Math.min(scale, fit);
    }
    const kind: 0 | 1 | 2 = kindRoll < 0.26 ? 0 : kindRoll < 0.8 ? 1 : 2;
    trees.push({ x, y, z, scale, tint, spin, kind, near });
  }

  // ---------- 도시 ----------
  // 높은 건물이 모이는 곳 세 군데. 나머지는 낮은 집과 건물이다.
  const HUBS = [
    { x: -430, z: -150, r: 170 },
    { x: -250, z: 400, r: 180 },
    { x: 410, z: 150, r: 160 },
  ];
  const buildings: BuildingSpec[] = [];
  for (let attempt = 0; attempt < 5200 && buildings.length < 470; attempt++) {
    const angle = rng() * Math.PI * 2;
    const dist = lerp(120, 940, Math.pow(rng(), 1.35));
    const x = Math.sin(angle) * dist;
    const z = Math.cos(angle) * dist;
    const tallRoll = rng();
    const wRoll = rng();
    const dRoll = rng();
    const hRoll = rng();
    const spin = (rng() - 0.5) * 0.5;
    const tone = rng();
    if (groundAt(x, z) > FLOOR_Y + 0.3) continue;
    let hub = 0;
    for (const c of HUBS) hub = Math.max(hub, 1 - Math.hypot(x - c.x, z - c.z) / c.r);
    const tall = hub > 0 && tallRoll < 0.2 + hub * 0.55;
    const w = tall ? lerp(14, 24, wRoll) : lerp(12, 34, wRoll);
    const d = tall ? lerp(14, 22, dRoll) : lerp(11, 26, dRoll);
    const h = tall ? lerp(32, 92, hRoll) * (0.65 + hub * 0.5) : lerp(5, 19, hRoll * hRoll);
    let overlap = false;
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      const reach = (Math.max(w, d) + Math.max(b.w, b.d)) * 0.56;
      if (Math.abs(b.x - x) < reach && Math.abs(b.z - z) < reach) {
        overlap = true;
        break;
      }
    }
    if (overlap) continue;
    buildings.push({ x, z, w, d, h, spin, tone });
  }

  // 이른 저녁의 불빛: 건물 옆면에 몇 개씩만 켠다.
  const lights: number[] = [];
  for (const b of buildings) {
    if (rng() > 0.6) continue;
    const count = 1 + Math.floor(rng() * (b.h > 30 ? 5 : 2));
    for (let q = 0; q < count; q++) {
      const face = Math.floor(rng() * 4);
      const along = (rng() - 0.5) * 0.8;
      const lx = face < 2 ? (face === 0 ? 0.52 : -0.52) * b.w : along * b.w;
      const lz = face < 2 ? along * b.d : (face === 2 ? 0.52 : -0.52) * b.d;
      const cos = Math.cos(b.spin);
      const sin = Math.sin(b.spin);
      lights.push(b.x + lx * cos + lz * sin, FLOOR_Y + b.h * lerp(0.25, 0.92, rng()), b.z - lx * sin + lz * cos);
    }
  }
  const cityLights = new Float32Array(lights);

  // ---------- 승강장 시설 ----------
  const bench: Placed = { x: -6.25, z: -125, heading: Math.atan2(-0.95, -0.3) };
  // 18차 후속(지시 14): 두 안내판의 자리를 다시 나눴다. 예전에는 "타는 곳"이 문에서 10m 떨어진 서쪽 난간 곁에 있어
  // 어디서 타는지 알려 주지 못했고, 계절 게시판은 그 뒤 대합실 쪽에 따로 서 있었다.
  // - 타는 곳: 실제로 타는 문(앞 난간이 열린 자리, x = RIDE_X ± 1.3)의 오른쪽. 객차 문을 보고 선 여행자는 -z 를 보므로
  //   그 사람의 오른쪽은 +x 다. 판은 문 앞(타는 자리)과 그리로 걸어오는 승강장 가운데를 함께 보게 서쪽으로 비스듬히 세운다.
  //   기둥과 받침돌은 노란 점자블록과 안전선(타는 곳 끝에서 0.94m 까지) 뒤의 나무 바닥에 둔다. 점자블록 위에는 아무것도 세우지 않는다.
  //   x 는 출발할 때 따라가는 카메라의 줄(x = RIDE_X + 2.6, ride.ts 의 바깥 구도)보다 오른쪽에 글씨판과 기둥이 오게 잡았다
  //   (지붕의 앞 모서리만 0.25m 남짓 넘어온다).
  //   처음에는 판 가운데를 문 옆(x 5.9)에 두었더니, 카메라가 객차를 따라 앞으로 나가는 동안 판의 지붕이 객차의 오른쪽 아래를 덮었다.
  //   카메라 줄의 오른쪽에 있으면 판은 화면에서 언제나 객차보다 오른쪽에 있고, 카메라에는 비스듬히 보여 좁게 지나간다.
  //   지붕의 뒤쪽 끝은 문형 구조의 기둥(x 7.5, z 116.5)과 0.3m 남짓 떨어진다.
  // - 계절을 건너는 길: 예전 타는 곳 안내판의 자리와 방향 그대로. 대합실에서 나와 왼쪽에서 먼저 만나는 판이라,
  //   "계절을 고르고 → 문 옆의 타는 곳으로 가서 탄다"는 순서(17차 지시 11-3의 동선)가 걸음 순서와 같아진다.
  const signLower: Placed = { x: RIDE_X + 3.2, z: DECK.edge + 2.1, heading: -1.2 };
  const seasonBoard: Placed = { x: -4.7, z: 121.4, heading: Math.atan2(0.62, 0.78) };
  const postbox: Placed = { x: 5.2, z: -127.6, heading: Math.atan2(-0.6, 0.8) };
  const lamps: Placed[] = [
    // 아래 승강장의 동쪽에는 세우지 않는다. 출발할 때 따라가는 카메라가 그쪽으로 지나간다.
    { x: -7.05, z: 132.7, heading: 0 },
    { x: -7.05, z: 120.4, heading: 0 },
    { x: -7.05, z: -132.7, heading: 0 },
    { x: 7.05, z: -132.7, heading: 0 },
    { x: -7.2, z: -121.7, heading: 0 },
  ];
  const viewers: Placed[] = [
    { x: -7.15, z: -117.4, heading: -Math.PI / 2 },
    { x: -7.15, z: -131, heading: -Math.PI / 2 },
  ];

  // ---------- 탑승 ----------
  // 기준점과 구도는 하나만 두고, 두 승강장의 탑승 지점이 함께 쓴다.
  const anchor: Anchor = { x: RIDE_X, y: LOWER_Y, z: DOCK_LOWER_Z, heading: Math.PI };
  // 구도 값은 ride.ts가 방향과 시점(안/밖)에 맞춰 매 프레임 다시 넣는다. 여기 값은 처음 한 번만 쓰인다.
  const shot: CameraShot & { fov: number } = {
    offset: [-2.6, 3, -8.2],
    look: [0.3, 1.6, 4],
    fov: 54,
    // 사방을 다 돌아볼 수 있게 한다.
    yawRange: Math.PI,
    pitchRange: 0.75,
  };
  const boarding = (id: string, z: number): ActivityInteractable & { enabled: boolean } => ({
    id,
    kind: "activity",
    activity: RIDE_ACTIVITY,
    label: T.board.label,
    exitLabel: T.ride.exit,
    pose: "stand",
    anchor,
    rigid: true,
    locked: true,
    shot,
    x: RIDE_X,
    z,
    radius: 2.7,
    enabled: false,
  });
  const boardLower = boarding("board-lower", DECK.edge + 0.9);
  const boardUpper = boarding("board-upper", -(DECK.edge + 0.9));

  const benchSeat = {
    x: bench.x + Math.sin(bench.heading) * 0.08,
    y: UPPER_Y + 0.46,
    z: bench.z + Math.cos(bench.heading) * 0.08,
    heading: bench.heading,
  };
  const interactables: Interactable[] = [
    boardLower,
    boardUpper,
    {
      id: "sign-lower",
      kind: "sign",
      label: T.signLower.label,
      title: T.signLower.title,
      body: [...T.signLower.body],
      x: signLower.x,
      z: signLower.z,
      // 18차 후속: 판이 타는 문 곁으로 와서, 예전 반경(3.2m)이면 타기 자리(판에서 3.4m)와 ?spawn=board(3.2m) 근처에서도
      // "탑승 안내 읽기"가 잡혔다. 객차가 아직 오지 않아 타기가 꺼져 있을 때 문 앞의 안내가 읽기로 바뀌지 않게 조금 줄인다.
      radius: 3,
    },
    {
      id: "photo-postbox",
      kind: "action",
      action: "shared-postcard",
      label: "사진 우체통 열어 보기",
      x: postbox.x + Math.sin(postbox.heading) * 0.5,
      z: postbox.z + Math.cos(postbox.heading) * 0.5,
      radius: 2.4,
      enabled: sharedContentOn(),
    },
    {
      // 17차: 아래 승강장으로 옮긴 "계절을 건너는 길" 게시판. 이름(sign-upper)은 예전 그대로 둔다.
      id: "sign-upper",
      kind: "sign",
      label: T.signUpper.label,
      title: T.signUpper.title,
      body: [...T.signUpper.body],
      x: seasonBoard.x,
      z: seasonBoard.z,
      radius: 3.2,
    },
    {
      // 17차(지시 11-4): 산 위 승강장 서쪽 난간에 걸린 여행자들의 사진. 다가가면 사진 우체통의 사진들을 크게 본다.
      id: "memory-rail",
      kind: "action",
      action: "shared-postcard",
      label: T.memoryRail.label,
      x: MEMORY_RAIL.x + 1.1,
      z: MEMORY_RAIL.z0 + (MEMORY_RAIL.z1 - MEMORY_RAIL.z0) / 2,
      radius: 2.6,
      enabled: sharedContentOn(),
    },
    {
      id: "bench-sunset",
      kind: "seat",
      label: T.bench.label,
      exitLabel: T.bench.exitLabel,
      restingLine: T.bench.restingLine,
      x: bench.x,
      z: bench.z,
      radius: 2.3,
      seat: benchSeat,
    },
  ];

  const colliders: CircleCollider[] = [
    { x: -7.5, z: WHEEL_Z, r: 0.5 },
    { x: 7.5, z: WHEEL_Z, r: 0.5 },
    { x: -7.5, z: -WHEEL_Z, r: 0.5 },
    { x: 7.5, z: -WHEEL_Z, r: 0.5 },
    ...signColliders(signLower),
    ...signColliders(seasonBoard),
    ...(sharedContentOn() ? [{ x: postbox.x, z: postbox.z, r: 0.45 }] : []),
    ...lamps.map((l) => ({ x: l.x, z: l.z, r: 0.24 })),
    ...viewers.map((v) => ({ x: v.x, z: v.z, r: 0.34 })),
  ];
  {
    const sideX = Math.cos(bench.heading);
    const sideZ = -Math.sin(bench.heading);
    colliders.push({ x: bench.x + sideX * 0.5, z: bench.z + sideZ * 0.5, r: 0.5 });
    colliders.push({ x: bench.x - sideX * 0.5, z: bench.z - sideZ * 0.5, r: 0.5 });
  }

  /** 승강장 위에서는 데크 높이, 그 밖에서는 땅 높이. */
  function heightAt(x: number, z: number): number {
    if (Math.abs(x) <= DECK.halfWidth + 0.3) {
      const az = Math.abs(z);
      if (az >= DECK.edge - 0.2 && az <= DECK.back + 0.3) return z > 0 ? LOWER_Y : UPPER_Y;
    }
    return gridHeight(x, z);
  }

  /** 걸을 수 있는 곳은 두 승강장뿐이다. 지금 있는 쪽 승강장 안으로 되돌린다. */
  function constrain(x: number, z: number, out: XZ): XZ {
    const az = clamp(Math.abs(z), WALK.front, WALK.back);
    out.x = clamp(x, -WALK.halfWidth, WALK.halfWidth);
    out.z = z < 0 ? -az : az;
    return out;
  }

  const runtime: SpaceRuntime = {
    heightAt,
    constrain,
    colliders,
    interactables,
    // 처음 화면에 케이블카와 지는 해가 함께 들어오도록, 문 쪽을 비스듬히 보고 선다.
    spawn: { x: 4.6, z: 125.6, heading: Math.atan2(RIDE_X - 4.6, DECK.edge - 125.6) },
    anchors: {
      board: { x: RIDE_X, z: DECK.edge + 2.4, heading: Math.PI },
      upper: { x: -0.5, z: -123, heading: 0 },
      upperboard: { x: RIDE_X, z: -(DECK.edge + 2.4), heading: 0 },
      bench: { x: -4.3, z: -124.4, heading: bench.heading },
      postbox: { x: postbox.x + Math.sin(postbox.heading) * 2.4, z: postbox.z + Math.cos(postbox.heading) * 2.4, heading: postbox.heading + Math.PI },
      // 17차: 추억이 걸리는 난간 앞(산 위 승강장 서쪽).
      rail: { x: MEMORY_RAIL.x + 2.2, z: MEMORY_RAIL.z0 + (MEMORY_RAIL.z1 - MEMORY_RAIL.z0) / 2, heading: -Math.PI / 2 },
      // 안내판의 글을 화면에서 대조할 때 쓰는 점검용 자리(판이 보는 쪽으로 두 걸음 앞).
      sign: { x: signLower.x + Math.sin(signLower.heading) * 2, z: signLower.z + Math.cos(signLower.heading) * 2, heading: signLower.heading + Math.PI },
      // 계절을 건너는 길 게시판 앞(17차에 아래 승강장으로 옮김. 이름은 예전 그대로).
      uppersign: { x: seasonBoard.x + Math.sin(seasonBoard.heading) * 2, z: seasonBoard.z + Math.cos(seasonBoard.heading) * 2, heading: seasonBoard.heading + Math.PI },
    },
  };

  return {
    runtime,
    terrain,
    terrainFaces,
    trees,
    buildings,
    cityLights,
    rig: { anchor, shot, boardLower, boardUpper },
    bench,
    signLower,
    seasonBoard,
    postbox,
    lamps,
    viewers,
    dispose: () => terrain.dispose(),
  };
}
