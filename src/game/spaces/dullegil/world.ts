import { sharedContentOn } from "@/lib/travel";
import * as THREE from "three";
import { fbm2, lerp, mulberry32, smoothstep, valueNoise2 } from "@/game/core/math";
import type { ActivityInteractable, CircleCollider, Interactable, SpaceRuntime, XZ } from "@/game/core/types";
import { DULLEGIL_TEXT as T } from "./content";
import { SQUIRREL_LINES } from "@/game/core/squirrelState";

/**
 * 남산둘레길의 지형·길·배치를 계산한다.
 * 모델 파일 없이 숫자만으로 만들기 때문에 외부 에셋과 라이선스 문제가 없다.
 * 방위: 북쪽 = -z, 남쪽 = +z, 동쪽 = +x.
 */

export const PATH_HALF_WIDTH = 1.7;
export const MIST_LEVEL = -20;
/** 벤치 좌판 높이. */
export const BENCH_SEAT = 0.46;
export const DECK_SEAT = 0.4;

// 숲을 한 바퀴 도는 길의 기준점 (x, z).
const CONTROL: [number, number][] = [
  [46, 4],
  [38, 26],
  [16, 34],
  [-8, 27],
  [-30, 33],
  [-48, 14],
  [-44, -12],
  [-24, -28],
  [2, -24],
  [26, -34],
  [44, -18],
];

const N = 360;
const GRID_NX = 106;
const GRID_NZ = 96;
const CELL = 2.4;
const GRID_X0 = -(GRID_NX * CELL) / 2;
const GRID_Z0 = -(GRID_NZ * CELL) / 2;

export interface Pose {
  x: number;
  y: number;
  z: number;
  heading: number;
}

export interface TreeSpec extends Pose {
  /** 0 소나무, 1 활엽수, 2 침엽수, 3 단풍나무, 4 벚나무 */
  type: 0 | 1 | 2 | 3 | 4;
  scale: number;
  tint: number;
  lean: number;
}

export interface ScatterSpec extends Pose {
  scale: number;
  tint: number;
}

/** 숲길의 작은 발견 하나(14차): 울타리 위의 작은 새, 이끼 낀 그루터기, 길가의 들꽃. */
export interface FindSpec extends Pose {
  id: string;
  kind: "bird" | "stump" | "flowers";
}

export interface RailSpec {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  length: number;
}

export interface DullegilWorld {
  runtime: SpaceRuntime;
  terrain: THREE.BufferGeometry;
  pathRibbon: THREE.BufferGeometry;
  trees: TreeSpec[];
  bushes: ScatterSpec[];
  rocks: ScatterSpec[];
  grass: ScatterSpec[];
  flowers: ScatterSpec[];
  fencePosts: Pose[];
  fenceRails: RailSpec[];
  lamps: Pose[];
  benches: Pose[];
  deck: Pose;
  sign: Pose;
  /** 숲의 관찰소: 여행자들이 남산에서 만난 것을 건네고 보는 게시대. */
  watch: Pose;
  cairn: Pose;
  bed: ForestBed;
  /** 관찰소를 옮기며 걷어 낸 나무의 수(점검용 기록). */
  treesMovedForWatch: number;
  /** 숲길의 작은 발견. */
  finds: FindSpec[];
  /** 18차: 숲길에 비쳐 드는 햇살(빛줄기와 떠다니는 꽃가루)의 자리. 모양만 있고 부딪히지 않는다. */
  sunbeams: Pose[];
}

/** 숲의 침대: 나무 데크 위에 침대의자 세 개가 놓인 쉼터. */
export interface ForestBed {
  /** 데크 중심. heading은 길에서 숲 안쪽을 바라보는 방향. */
  deck: Pose;
  /** 데크 윗면 높이. */
  top: number;
  width: number;
  depth: number;
  loungers: Pose[];
  /** 데크를 뚫고 자라는 소나무의 자리. */
  trunks: Pose[];
  railPosts: Pose[];
  rails: RailSpec[];
}

export const DECK_WIDTH = 13;
export const DECK_DEPTH = 8;
const DECK_RISE = 0.28;
/** 침대의자에 누울 때 몸이 세워진 각도. 머리가 등받이에 닿도록 등받이 기울기(약 0.53)보다 조금 더 세운다. */
export const LOUNGER_RECLINE = 0.688;

interface PathHit {
  /** 길 위 위치(0..N). */
  u: number;
  /** 길 중심선까지의 거리. 바깥쪽 +, 안쪽 -. */
  s: number;
  cx: number;
  cz: number;
  nx: number;
  nz: number;
}

function circularDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 1;
  return d > 0.5 ? 1 - d : d;
}

function bump(f: number, center: number, width: number): number {
  const d = circularDistance(f, center) / width;
  return Math.exp(-d * d);
}

export function createDullegilWorld(): DullegilWorld {
  // ---------- 길 ----------
  const curve = new THREE.CatmullRomCurve3(
    CONTROL.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    true,
    "centripetal",
  );
  const spaced = curve.getSpacedPoints(N);
  const px = new Float32Array(N);
  const pz = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    px[i] = spaced[i].x;
    pz[i] = spaced[i].z;
  }
  let area = 0;
  let pathLength = 0;
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    area += px[i] * pz[j] - px[j] * pz[i];
    pathLength += Math.hypot(px[j] - px[i], pz[j] - pz[i]);
  }
  const outward = area > 0 ? 1 : -1;
  const tx = new Float32Array(N);
  const tz = new Float32Array(N);
  const nx = new Float32Array(N);
  const nz = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = (i - 1 + N) % N;
    const b = (i + 1) % N;
    const dx = px[b] - px[a];
    const dz = pz[b] - pz[a];
    const len = Math.hypot(dx, dz) || 1;
    tx[i] = dx / len;
    tz[i] = dz / len;
    nx[i] = (dz / len) * outward;
    nz[i] = (-dx / len) * outward;
  }

  function nearest(x: number, z: number, out: PathHit): PathHit {
    let best = Infinity;
    let bi = 0;
    let bt = 0;
    for (let i = 0; i < N; i++) {
      const j = i + 1 === N ? 0 : i + 1;
      const ax = px[i];
      const az = pz[i];
      const abx = px[j] - ax;
      const abz = pz[j] - az;
      const apx = x - ax;
      const apz = z - az;
      let t = (apx * abx + apz * abz) / (abx * abx + abz * abz);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = apx - abx * t;
      const dz = apz - abz * t;
      const d2 = dx * dx + dz * dz;
      if (d2 < best) {
        best = d2;
        bi = i;
        bt = t;
      }
    }
    const j = (bi + 1) % N;
    const cx = px[bi] + (px[j] - px[bi]) * bt;
    const cz = pz[bi] + (pz[j] - pz[bi]) * bt;
    let hx = lerp(nx[bi], nx[j], bt);
    let hz = lerp(nz[bi], nz[j], bt);
    const hl = Math.hypot(hx, hz) || 1;
    hx /= hl;
    hz /= hl;
    const d = Math.sqrt(best);
    out.u = bi + bt;
    out.s = (x - cx) * hx + (z - cz) * hz >= 0 ? d : -d;
    out.cx = cx;
    out.cz = cz;
    out.nx = hx;
    out.nz = hz;
    return out;
  }

  const hit: PathHit = { u: 0, s: 0, cx: 0, cz: 0, nx: 0, nz: 1 };
  const fractionNear = (x: number, z: number) => nearest(x, z, hit).u / N;

  // 길 위의 주요 지점(한 바퀴를 0..1로 본 위치).
  const F_SPAWN = fractionNear(46, 4);
  const F_VIEW = fractionNear(6, 32);
  const F_REST = fractionNear(-34, -22);
  const F_PEAK = fractionNear(24, -33);
  const F_SUN = fractionNear(43, 16);
  const F_CAIRN = fractionNear(-47, 2);
  const F_BED = fractionNear(-28, 31);

  const outerWidth = (f: number) => 6.5 + 7.5 * bump(f, F_VIEW, 0.03);
  const innerWidth = (f: number) => 6 + 8 * bump(f, F_REST, 0.028) + 9.5 * bump(f, F_BED, 0.034);
  const pathHeight = (f: number) =>
    1.3 * Math.sin(Math.PI * 2 * (2 * f) + 0.6) + 0.55 * Math.sin(Math.PI * 2 * (3 * f) + 2.1);

  function rawHeight(x: number, z: number): number {
    nearest(x, z, hit);
    const f = hit.u / N;
    const base = pathHeight(f);
    const rough = fbm2(x * 0.045, z * 0.045, 7, 3);
    const detail = fbm2(x * 0.16, z * 0.16, 31, 2);
    if (hit.s >= 0) {
      const w = outerWidth(f);
      const k = smoothstep(w + 0.8, w + 58, hit.s);
      const edge = smoothstep(w, w + 16, hit.s);
      const shoulder = smoothstep(PATH_HALF_WIDTH, PATH_HALF_WIDTH + 2.5, hit.s);
      return base * (1 - 0.6 * k) - 29 * k + (rough * 2.6 + detail * 0.7) * edge + detail * 0.1 * shoulder;
    }
    const a = -hit.s;
    const w = innerWidth(f);
    const k = smoothstep(w, w + 30, a);
    const edge = smoothstep(w, w + 12, a);
    const shoulder = smoothstep(PATH_HALF_WIDTH, PATH_HALF_WIDTH + 2.5, a);
    return base * (1 - k) + 10.5 * k + (rough * 2.2 + detail * 0.8) * edge + detail * 0.1 * shoulder;
  }

  // ---------- 지형 격자 ----------
  const stride = GRID_NX + 1;
  const heights = new Float32Array(stride * (GRID_NZ + 1));
  const signed = new Float32Array(heights.length);
  const beyond = new Float32Array(heights.length);
  for (let iz = 0; iz <= GRID_NZ; iz++) {
    for (let ix = 0; ix <= GRID_NX; ix++) {
      const x = GRID_X0 + ix * CELL;
      const z = GRID_Z0 + iz * CELL;
      const k = ix + iz * stride;
      heights[k] = rawHeight(x, z);
      // rawHeight가 마지막으로 계산한 hit을 그대로 쓴다.
      signed[k] = hit.s;
      const f = hit.u / N;
      beyond[k] = hit.s >= 0 ? hit.s - outerWidth(f) : -hit.s - innerWidth(f);
    }
  }

  function terrainHeightAt(x: number, z: number): number {
    let gx = (x - GRID_X0) / CELL;
    let gz = (z - GRID_Z0) / CELL;
    gx = gx < 0 ? 0 : gx > GRID_NX - 0.0001 ? GRID_NX - 0.0001 : gx;
    gz = gz < 0 ? 0 : gz > GRID_NZ - 0.0001 ? GRID_NZ - 0.0001 : gz;
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;
    const k = ix + iz * stride;
    const h00 = heights[k];
    const h10 = heights[k + 1];
    const h01 = heights[k + stride];
    const h11 = heights[k + stride + 1];
    // 지형 메시와 같은 방식으로 삼각형을 나눠야 발이 땅에 정확히 닿는다.
    if (fx + fz <= 1) return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
    return h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
  }

  // 데크 위에서는 데크 윗면이 곧 땅이다. 데크 자리는 아래에서 정한 뒤 채운다.
  const deckFrame = { x: 0, z: 0, sin: 0, cos: 1, top: -1000, ready: false };
  function heightAt(x: number, z: number): number {
    const ground = terrainHeightAt(x, z);
    if (!deckFrame.ready) return ground;
    const dx = x - deckFrame.x;
    const dz = z - deckFrame.z;
    const lx = deckFrame.cos * dx - deckFrame.sin * dz;
    const lz = deckFrame.sin * dx + deckFrame.cos * dz;
    if (Math.abs(lx) > DECK_WIDTH / 2 || lz > DECK_DEPTH / 2 || lz < -DECK_DEPTH / 2 - 0.9) return ground;
    // 길 쪽 가장자리는 완만한 경사로 올라선다.
    const ramp = smoothstep(-DECK_DEPTH / 2 - 0.9, -DECK_DEPTH / 2, lz);
    return Math.max(ground, lerp(ground, deckFrame.top, ramp));
  }

  const rng = mulberry32(20261128);

  // ---------- 지형 메시 (면마다 색이 다른 로우폴리) ----------
  const GRASS_A = new THREE.Color("#8DB276");
  const GRASS_B = new THREE.Color("#A3C282");
  const SLOPE = new THREE.Color("#6E9462");
  const FOREST_FLOOR = new THREE.Color("#7A9E68");
  const DIRT = new THREE.Color("#BDB68C");
  const MIST = new THREE.Color("#E9EDDF");
  const tPos: number[] = [];
  const tCol: number[] = [];
  /** 꼭짓점마다 격자의 번호(18차: 이웃 면의 색과 명암을 격자점마다 고르게 섞을 때 쓴다). */
  const tKey: number[] = [];
  const color = new THREE.Color();
  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();

  const pushFace = (i0: number, i1: number, i2: number) => {
    const idx = [i0, i1, i2];
    let cy = 0;
    let cs = 0;
    let cb = 0;
    const pts = [va, vb, vc];
    for (let q = 0; q < 3; q++) {
      const k = idx[q];
      const ix = k % stride;
      const iz = (k - ix) / stride;
      pts[q].set(GRID_X0 + ix * CELL, heights[k], GRID_Z0 + iz * CELL);
      cy += heights[k] / 3;
      cs += signed[k] / 3;
      cb += beyond[k] / 3;
    }
    if (va.y < MIST_LEVEL - 1.5 && vb.y < MIST_LEVEL - 1.5 && vc.y < MIST_LEVEL - 1.5) return;
    e1.subVectors(vb, va);
    e2.subVectors(vc, va);
    e1.cross(e2).normalize();
    const slope = 1 - Math.abs(e1.y);
    const cx = (va.x + vb.x + vc.x) / 3;
    const cz = (va.z + vb.z + vc.z) / 3;
    color.copy(GRASS_A).lerp(GRASS_B, valueNoise2(cx * 0.11, cz * 0.11, 5));
    color.lerp(SLOPE, smoothstep(0.1, 0.45, slope) * 0.7);
    if (cs < 0) color.lerp(FOREST_FLOOR, smoothstep(0, 10, cb) * 0.6);
    const a = Math.abs(cs);
    color.lerp(DIRT, (1 - smoothstep(PATH_HALF_WIDTH, PATH_HALF_WIDTH + 1.8, a)) * 0.55);
    color.lerp(MIST, smoothstep(-6, MIST_LEVEL + 1, cy) * 0.82);
    color.multiplyScalar(0.955 + rng() * 0.09);
    for (let q = 0; q < 3; q++) {
      tPos.push(pts[q].x, pts[q].y, pts[q].z);
      tCol.push(color.r, color.g, color.b);
      tKey.push(idx[q]);
    }
  };

  for (let iz = 0; iz < GRID_NZ; iz++) {
    for (let ix = 0; ix < GRID_NX; ix++) {
      const k = ix + iz * stride;
      pushFace(k, k + stride, k + 1);
      pushFace(k + 1, k + stride, k + stride + 1);
    }
  }
  // 18차(디자인 고도화): 땅을 부드럽게. 면마다 따로 칠한 색과 각진 명암을, 격자점마다 맞닿은 면들의 색과 기울기를 고르게 섞은 값으로 바꾼다.
  // 위치·높이(heightAt)·걷는 범위는 그대로이고, 면의 색을 정하는 계산(난수를 쓰는 순서 포함)도 그대로라 나무와 돌의 자리가 바뀌지 않는다.
  const gridCount = stride * (GRID_NZ + 1);
  const nAcc = new Float32Array(gridCount * 3);
  const cAcc = new Float32Array(gridCount * 3);
  const hits = new Uint16Array(gridCount);
  for (let v = 0; v < tKey.length; v += 3) {
    va.set(tPos[v * 3], tPos[v * 3 + 1], tPos[v * 3 + 2]);
    vb.set(tPos[v * 3 + 3], tPos[v * 3 + 4], tPos[v * 3 + 5]);
    vc.set(tPos[v * 3 + 6], tPos[v * 3 + 7], tPos[v * 3 + 8]);
    e1.subVectors(vb, va);
    e2.subVectors(vc, va);
    e1.cross(e2).normalize();
    for (let q = 0; q < 3; q++) {
      const k = tKey[v + q];
      nAcc[k * 3] += e1.x;
      nAcc[k * 3 + 1] += e1.y;
      nAcc[k * 3 + 2] += e1.z;
      cAcc[k * 3] += tCol[(v + q) * 3];
      cAcc[k * 3 + 1] += tCol[(v + q) * 3 + 1];
      cAcc[k * 3 + 2] += tCol[(v + q) * 3 + 2];
      hits[k] += 1;
    }
  }
  const tNormal = new Float32Array(tPos.length);
  const tSmooth = new Float32Array(tCol.length);
  for (let v = 0; v < tKey.length; v++) {
    const k = tKey[v];
    e1.set(nAcc[k * 3], nAcc[k * 3 + 1], nAcc[k * 3 + 2]).normalize();
    tNormal[v * 3] = e1.x;
    tNormal[v * 3 + 1] = e1.y;
    tNormal[v * 3 + 2] = e1.z;
    const h = hits[k] || 1;
    tSmooth[v * 3] = cAcc[k * 3] / h;
    tSmooth[v * 3 + 1] = cAcc[k * 3 + 1] / h;
    tSmooth[v * 3 + 2] = cAcc[k * 3 + 2] / h;
  }
  const terrain = new THREE.BufferGeometry();
  terrain.setAttribute("position", new THREE.Float32BufferAttribute(tPos, 3));
  terrain.setAttribute("color", new THREE.Float32BufferAttribute(tSmooth, 3));
  terrain.setAttribute("normal", new THREE.Float32BufferAttribute(tNormal, 3));
  terrain.computeBoundingSphere();

  // ---------- 길 ----------
  const pointAt = (f: number, offset: number, out: Pose, headingMode: "out" | "in" | "along" = "out") => {
    const u = (((f % 1) + 1) % 1) * N;
    const i = Math.floor(u) % N;
    const j = (i + 1) % N;
    const t = u - Math.floor(u);
    const cx = px[i] + (px[j] - px[i]) * t;
    const cz = pz[i] + (pz[j] - pz[i]) * t;
    let hx = lerp(nx[i], nx[j], t);
    let hz = lerp(nz[i], nz[j], t);
    const hl = Math.hypot(hx, hz) || 1;
    hx /= hl;
    hz /= hl;
    out.x = cx + hx * offset;
    out.z = cz + hz * offset;
    out.y = heightAt(out.x, out.z);
    if (headingMode === "out") out.heading = Math.atan2(hx, hz);
    else if (headingMode === "in") out.heading = Math.atan2(-hx, -hz);
    else out.heading = Math.atan2(lerp(tx[i], tx[j], t), lerp(tz[i], tz[j], t));
    return out;
  };
  const pose = (f: number, offset: number, mode: "out" | "in" | "along" = "out"): Pose =>
    pointAt(f, offset, { x: 0, y: 0, z: 0, heading: 0 }, mode);

  const PATH_A = new THREE.Color("#E9DBB9");
  const PATH_B = new THREE.Color("#DBCBA3");
  const rPos: number[] = [];
  const rCol: number[] = [];
  const RIBBON = 220;
  /** 흙길 리본이 지형보다 올라앉은 높이: 가장자리와 가운데(길 가운데가 살짝 솟은 모양). */
  const RIBBON_EDGE = 0.05;
  const RIBBON_MID = 0.085;
  /** 흙길의 바깥쪽(+)·안쪽(-) 반폭. 줄마다 조금씩 다르다. */
  const ribbonHalfOut = (k: number) => PATH_HALF_WIDTH + (valueNoise2(k * 0.7, 3.1, 11) - 0.5) * 0.4;
  const ribbonHalfIn = (k: number) => PATH_HALF_WIDTH + (valueNoise2(k * 0.7, 9.7, 12) - 0.5) * 0.4;
  const ribbonRow = (k: number) => {
    const f = k / RIBBON;
    const half = ribbonHalfOut(k);
    const half2 = ribbonHalfIn(k);
    const l = pose(f, half);
    const c = pose(f, 0);
    const r = pose(f, -half2);
    return [
      new THREE.Vector3(l.x, l.y + RIBBON_EDGE, l.z),
      new THREE.Vector3(c.x, c.y + RIBBON_MID, c.z),
      new THREE.Vector3(r.x, r.y + RIBBON_EDGE, r.z),
    ];
  };
  const pushUp = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    e1.subVectors(b, a);
    e2.subVectors(c, a);
    const up = e1.cross(e2).y >= 0;
    const order = up ? [a, b, c] : [a, c, b];
    color.copy(PATH_A).lerp(PATH_B, rng());
    for (const p of order) {
      rPos.push(p.x, p.y, p.z);
      rCol.push(color.r, color.g, color.b);
    }
  };
  let prevRow = ribbonRow(0);
  for (let k = 1; k <= RIBBON; k++) {
    const row = ribbonRow(k % RIBBON);
    for (let side = 0; side < 2; side++) {
      pushUp(prevRow[side], prevRow[side + 1], row[side]);
      pushUp(prevRow[side + 1], row[side + 1], row[side]);
    }
    prevRow = row;
  }
  const pathRibbon = new THREE.BufferGeometry();
  pathRibbon.setAttribute("position", new THREE.Float32BufferAttribute(rPos, 3));
  pathRibbon.setAttribute("color", new THREE.Float32BufferAttribute(rCol, 3));
  pathRibbon.computeVertexNormals();
  pathRibbon.computeBoundingSphere();

  /**
   * 18h(지시 7: 신발이 흙에 잠김): 발이 닿는 높이. 흙길 리본은 지형과 겹쳐 깜빡이지 않도록 지형보다 가장자리 5cm,
   * 가운데 8.5cm 높게 깔려 있다. 여행자·안내견·날다람쥐는 지형 높이(heightAt)에 서 있어서, 길 위에서는 운동화 밑창이
   * 흙길 속에 거의 다 잠겼다. 길 위에서는 리본의 윗면(같은 줄의 반폭과 높이로 잰다)에, 길 밖에서는 지형에 선다.
   * 시설·나무·돌의 자리와 높이는 예전처럼 heightAt 으로 정한다(바뀌지 않는다). 움직이는 것만 이 높이를 쓴다(runtime.heightAt).
   */
  const footHit: PathHit = { u: 0, s: 0, cx: 0, cz: 0, nx: 0, nz: 1 };
  function surfaceAt(x: number, z: number): number {
    const ground = heightAt(x, z);
    nearest(x, z, footHit);
    const k = (footHit.u / N) * RIBBON;
    const k0 = Math.floor(k);
    const t = k - k0;
    const out = footHit.s >= 0;
    const half = out ? lerp(ribbonHalfOut(k0 % RIBBON), ribbonHalfOut((k0 + 1) % RIBBON), t) : lerp(ribbonHalfIn(k0 % RIBBON), ribbonHalfIn((k0 + 1) % RIBBON), t);
    const a = Math.abs(footHit.s);
    if (a <= half) return ground + lerp(RIBBON_MID, RIBBON_EDGE, a / half);
    // 가장자리 바로 밖은 짧게 이어 내려 발이 툭 떨어지지 않게 한다.
    return ground + RIBBON_EDGE * (1 - smoothstep(half, half + 0.15, a));
  }

  // ---------- 시설 배치 ----------
  const benchSun = pose(F_SUN, outerWidth(F_SUN) - 1.7);
  // 17차: 실제 남산둘레길처럼 앉은 여행자의 등 뒤에 남산이 오게 한다. 다른 벤치는 이미 남산(골짜기 너머 봉우리와 타워)을
  // 등지고 바깥쪽을 보지만, 이 벤치만 북쪽의 봉우리를 마주 보고 있었다. 자리와 높이는 그대로 두고 반 바퀴 돌려,
  // 남산을 등지고 숲길 쪽을 보게 한다. 앉는 방향(seat.heading)과 카메라(앉은 사람의 뒤)는 같은 heading 을 따라 함께 돈다.
  const benchPeak = (() => {
    const p = pose(F_PEAK, outerWidth(F_PEAK) - 1.7);
    return { ...p, heading: p.heading + Math.PI };
  })();
  const benchViewA = pose(F_VIEW - 0.013, outerWidth(F_VIEW - 0.013) - 2);
  const benchViewB = pose(F_VIEW + 0.013, outerWidth(F_VIEW + 0.013) - 2);
  const benches = [benchSun, benchPeak, benchViewA, benchViewB];
  const deck = pose(F_REST, -(innerWidth(F_REST) - 4.4));
  const cairn = pose(F_CAIRN, -4.6);

  // ---------- 숲의 침대 ----------
  const bedDeck = pose(F_BED, -9.4, "in");
  deckFrame.x = bedDeck.x;
  deckFrame.z = bedDeck.z;
  deckFrame.sin = Math.sin(bedDeck.heading);
  deckFrame.cos = Math.cos(bedDeck.heading);
  deckFrame.top = terrainHeightAt(bedDeck.x, bedDeck.z) + DECK_RISE;
  deckFrame.ready = true;
  /** 데크 기준 좌표(오른쪽 x, 숲 안쪽 z)를 세계 좌표로. */
  const onDeck = (lx: number, lz: number, turn = 0): Pose => {
    const x = bedDeck.x + deckFrame.cos * lx + deckFrame.sin * lz;
    const z = bedDeck.z - deckFrame.sin * lx + deckFrame.cos * lz;
    return { x, z, y: heightAt(x, z), heading: bedDeck.heading + turn };
  };
  // 17차(지시 7): 기존 셋의 자리는 그대로 두고, 같은 모델 둘을 데크 안쪽 뒷줄에 더해 다섯으로.
  // 앞줄과 약 2.8m씩 떨어져 사이로 걸어 들어갈 수 있고, 난간과 데크의 소나무에도 닿지 않는다. 숲길(데크 밖)은 건드리지 않는다.
  const loungers = [onDeck(-3.3, 1.3, 0.5), onDeck(-0.7, 0.3, 0.5), onDeck(1.9, -0.7, 0.5), onDeck(1.0, 2.6, 0.5), onDeck(3.6, 1.6, 0.5)];
  // 누웠을 때 하늘을 가리지 않도록, 데크의 소나무는 머리맡과 입구 쪽 모서리에 둔다.
  const deckTrunks = [onDeck(5.4, -2.4), onDeck(-5.6, -2.6), onDeck(-2.6, -3.0)];
  const railPosts: Pose[] = [];
  const railLine: [number, number][] = [];
  for (let z = -DECK_DEPTH / 2; z < DECK_DEPTH / 2 - 0.01; z += 1.6) railLine.push([-DECK_WIDTH / 2, z]);
  for (let x = -DECK_WIDTH / 2; x < DECK_WIDTH / 2 - 0.01; x += 1.625) railLine.push([x, DECK_DEPTH / 2]);
  for (let z = DECK_DEPTH / 2; z > -DECK_DEPTH / 2 - 0.01; z -= 1.6) railLine.push([DECK_WIDTH / 2, z]);
  for (const [lx, lz] of railLine) railPosts.push({ ...onDeck(lx, lz), y: deckFrame.top });
  const bedRails: RailSpec[] = [];
  for (let i = 0; i < railPosts.length - 1; i++) {
    const a = railPosts[i];
    const b = railPosts[i + 1];
    for (const h of [0.5, 0.98]) {
      bedRails.push({
        x: (a.x + b.x) / 2,
        y: deckFrame.top + h,
        z: (a.z + b.z) / 2,
        yaw: Math.atan2(b.x - a.x, b.z - a.z),
        pitch: 0,
        length: Math.hypot(b.x - a.x, b.z - a.z) + 0.1,
      });
    }
  }
  const bed: ForestBed = {
    deck: bedDeck,
    top: deckFrame.top,
    width: DECK_WIDTH,
    depth: DECK_DEPTH,
    loungers,
    trunks: deckTrunks,
    railPosts,
    rails: bedRails,
  };

  // 출발 방향은 북쪽(타워가 보이는 쪽)으로 잡는다.
  const spawnPose = pose(F_SPAWN, 0, "along");
  // 18차(디자인 고도화): 숲길에 햇살이 비쳐 드는 자리. 출발점 앞뒤, 쉼터, 돌탑, 숲의 침대, 전망 쉼터 곁의 길가.
  // 길의 위치만 읽어 정하므로(난수를 쓰지 않는다) 나무·시설물·걷는 길은 그대로다.
  const wrapF = (f: number) => ((f % 1) + 1) % 1;
  const sunbeams: Pose[] = (
    [
      [F_SPAWN - 0.03, -2.4],
      [F_SPAWN - 0.013, 2.6],
      [F_SPAWN + 0.013, -2.6],
      [F_SPAWN + 0.03, 2.2],
      [F_REST + 0.009, -2.6],
      [F_CAIRN - 0.011, 2.8],
      [F_BED - 0.011, 2.4],
      [F_VIEW + 0.012, -2.4],
      [F_SUN - 0.011, 2.6],
    ] as const
  ).map(([f, side]) => pose(wrapF(f), side));
  const northward = Math.cos(spawnPose.heading) < 0;
  const spawnHeading = northward ? spawnPose.heading : spawnPose.heading + Math.PI;
  const step = (northward ? 1 : -1) * (8 / pathLength);
  const sign = pose(F_SPAWN + step, -(PATH_HALF_WIDTH + 1.9));
  {
    // 출발 지점에서 걸어오는 사람 쪽으로 판을 조금 돌려 세운다.
    const toSpawnX = spawnPose.x - sign.x;
    const toSpawnZ = spawnPose.z - sign.z;
    const l = Math.hypot(toSpawnX, toSpawnZ) || 1;
    sign.heading = Math.atan2(Math.sin(sign.heading) + (toSpawnX / l) * 0.9, Math.cos(sign.heading) + (toSpawnZ / l) * 0.9);
  }

  // 숲의 관찰소는 들머리 안내판의 맞은편에 선다(13차, 기획자 확정). 길을 사이에 두고 안내판과 같은 거리만큼 떨어져 마주 본다.
  // 안내판과 똑같이, 출발 지점에서 걸어오는 사람 쪽으로 판을 조금 돌려 세워 들머리에서 두 판이 함께 읽힌다.
  const watch = pose(F_SPAWN + step, PATH_HALF_WIDTH + 1.9, "in");
  {
    const toSpawnX = spawnPose.x - watch.x;
    const toSpawnZ = spawnPose.z - watch.z;
    const l = Math.hypot(toSpawnX, toSpawnZ) || 1;
    watch.heading = Math.atan2(Math.sin(watch.heading) + (toSpawnX / l) * 0.9, Math.cos(watch.heading) + (toSpawnZ / l) * 0.9);
  }
  const watchStand = (() => {
    const fx = Math.sin(watch.heading);
    const fz = Math.cos(watch.heading);
    const x = watch.x + fx * 2.0 + fz * 0.95;
    const z = watch.z + fz * 2.0 - fx * 0.95;
    // 게시판을 똑바로 마주 보되 한 걸음 옆에 선다. 게시판이 여행자의 머리 옆으로 온전히 보인다.
    return { x, z, heading: watch.heading + Math.PI };
  })();
  // 관찰소의 예전 자리(안내판을 지나 길 안쪽). 지금은 아무것도 없지만, 나무를 심는 난수의 순서가 달라져
  // 숲 전체가 바뀌지 않도록 "비워 둘 자리"로는 그대로 남긴다.
  const formerWatch = pose(F_SPAWN + step * 2.6, -(PATH_HALF_WIDTH + 2.2));

  const lamps: Pose[] = [];
  for (let i = 0; i < 7; i++) lamps.push(pose(F_SPAWN + 0.045 + i / 7, -(PATH_HALF_WIDTH + 0.95), "out"));

  const fencePosts: Pose[] = [];
  const POSTS = 132;
  for (let i = 0; i < POSTS; i++) {
    const f = i / POSTS;
    fencePosts.push(pose(f, outerWidth(f) + 0.55));
  }
  const fenceRails: RailSpec[] = [];
  for (let i = 0; i < POSTS; i++) {
    const a = fencePosts[i];
    const b = fencePosts[(i + 1) % POSTS];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const flat = Math.hypot(dx, dz);
    for (const h of [0.42, 0.8]) {
      fenceRails.push({
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2 + h,
        z: (a.z + b.z) / 2,
        yaw: Math.atan2(dx, dz),
        pitch: -Math.atan2(dy, flat),
        length: Math.hypot(flat, dy) + 0.12,
      });
    }
  }

  // ---------- 나무 ----------
  const keepClear: CircleCollider[] = [
    { x: spawnPose.x, z: spawnPose.z, r: 6 },
    { x: sign.x, z: sign.z, r: 3 },
    { x: formerWatch.x, z: formerWatch.z, r: 3.4 },
    { x: deck.x, z: deck.z, r: 4.2 },
    { x: cairn.x, z: cairn.z, r: 2.6 },
    { x: bedDeck.x, z: bedDeck.z, r: 11 },
    { x: bedDeck.x + deckFrame.sin * 7, z: bedDeck.z + deckFrame.cos * 7, r: 8 },
    { x: bedDeck.x - deckFrame.sin * 6, z: bedDeck.z - deckFrame.cos * 6, r: 7 },
    ...benches.map((b) => ({ x: b.x, z: b.z, r: 3.4 })),
    ...lamps.map((l) => ({ x: l.x, z: l.z, r: 1.6 })),
  ];
  const blocked = (x: number, z: number) => {
    for (const c of keepClear) {
      if (Math.hypot(x - c.x, z - c.z) < c.r) return true;
    }
    return false;
  };

  const trees: TreeSpec[] = [];
  const colliders: CircleCollider[] = [];

  // 숲의 침대를 둘러싼 나무: 데크를 뚫고 자라는 소나무와, 계절을 느끼게 하는 단풍나무·벚나무.
  deckTrunks.forEach((t, i) => {
    trees.push({ x: t.x, z: t.z, y: terrainHeightAt(t.x, t.z), type: 0, scale: 1.55, tint: 0.4, lean: 0.03, heading: i * 2.1 });
    colliders.push({ x: t.x, z: t.z, r: 0.55 });
  });
  const ring: [number, number, TreeSpec["type"], number][] = [
    [-8.6, 2.2, 0, 1.4],
    [-8.8, -2.6, 3, 1.25],
    [-6.4, 7.4, 4, 1.3],
    [-2.2, 9.4, 0, 1.4],
    [2.4, 8.2, 3, 1.3],
    [6.6, 8.6, 0, 1.4],
    [9.2, 4.2, 4, 1.25],
    [8.9, -1.4, 0, 1.4],
    [-3.4, 12.6, 0, 1.6],
    [4.6, 12.4, 4, 1.4],
    [10.4, 9.2, 3, 1.3],
    [-10.4, 8.4, 0, 1.5],
  ];
  ring.forEach(([lx, lz, type, scale], i) => {
    const t = onDeck(lx, lz);
    trees.push({ x: t.x, z: t.z, y: terrainHeightAt(t.x, t.z), type, scale, tint: (i * 0.37) % 1, lean: ((i % 3) - 1) * 0.04, heading: i * 1.7 });
    colliders.push({ x: t.x, z: t.z, r: 0.42 * scale });
  });
  for (let attempt = 0; attempt < 2900; attempt++) {
    const x = lerp(-122, 122, rng());
    const z = lerp(-110, 110, rng());
    const pick = rng();
    const kind = rng();
    const size = rng();
    const y = heightAt(x, z);
    if (y < MIST_LEVEL + 1.5) continue;
    nearest(x, z, hit);
    const f = hit.u / N;
    const a = Math.abs(hit.s);
    let chance: number;
    let gap: number;
    let zone: "corridor" | "slope" | "mound";
    if (hit.s >= 0) {
      const w = outerWidth(f);
      if (hit.s < w - 0.9) {
        if (a < PATH_HALF_WIDTH + 1.7) continue;
        zone = "corridor";
        chance = 0.16 * (1 - bump(f, F_VIEW, 0.045));
        gap = 4.2;
      } else if (hit.s < w + 2.2 || hit.s > w + 54) {
        continue;
      } else {
        // 벤치에 앉았을 때 풍경을 가리지 않도록, 전망 자리 앞 비탈은 비워 둔다.
        const open = Math.max(bump(f, F_VIEW, 0.06), bump(f, F_PEAK, 0.035), bump(f, F_SUN, 0.035));
        if (open > 0.35 && hit.s < w + 16) continue;
        zone = "slope";
        chance = 0.5 * (1 - 0.85 * open);
        gap = 3.1;
      }
    } else {
      const w = innerWidth(f);
      if (a < w - 0.6) {
        if (a < PATH_HALF_WIDTH + 1.7) continue;
        zone = "corridor";
        chance = 0.2 * (1 - bump(f, F_REST, 0.035));
        gap = 4;
      } else {
        zone = "mound";
        chance = 0.8;
        gap = 2.8;
      }
    }
    if (pick > chance || blocked(x, z)) continue;
    let crowded = false;
    for (let i = 0; i < trees.length; i++) {
      if (Math.abs(trees[i].x - x) < gap && Math.abs(trees[i].z - z) < gap && Math.hypot(trees[i].x - x, trees[i].z - z) < gap) {
        crowded = true;
        break;
      }
    }
    if (crowded) continue;
    let type: 0 | 1 | 2;
    if (zone === "mound") type = kind < 0.42 ? 1 : kind < 0.82 ? 0 : 2;
    else if (zone === "slope") type = kind < 0.55 ? 0 : kind < 0.75 ? 1 : 2;
    else type = 0; // 길가에는 키 큰 소나무만 세운다(잎이 카메라보다 높다).
    const scale = (zone === "corridor" ? 1.15 : zone === "slope" ? 0.95 : 0.85) + size * (zone === "corridor" ? 0.45 : 0.7);
    trees.push({ x, y, z, heading: rng() * Math.PI * 2, type, scale, tint: rng(), lean: (rng() - 0.5) * 0.16 });
    const reachable = zone === "corridor" || (zone === "mound" && a < innerWidth(f) + 1.4);
    if (reachable) colliders.push({ x, z, r: 0.42 * scale });
  }
  // 새 관찰소의 둘레에 선 나무만 걷어 낸다(게시판을 가리거나 다가가는 길을 막지 않게). 다른 나무는 한 그루도 건드리지 않는다.
  const WATCH_CLEAR = 3.2;
  let treesMovedForWatch = 0;
  for (let i = trees.length - 1; i >= 0; i--) {
    const t = trees[i];
    if (Math.hypot(t.x - watch.x, t.z - watch.z) >= WATCH_CLEAR) continue;
    trees.splice(i, 1);
    treesMovedForWatch++;
    const k = colliders.findIndex((c) => c.x === t.x && c.z === t.z);
    if (k >= 0) colliders.splice(k, 1);
  }

  // ---------- 덤불·바위·풀·꽃 ----------
  const bushes: ScatterSpec[] = [];
  for (let i = 0; i < 120; i++) {
    const f = rng();
    const p = pose(f, -(innerWidth(f) + 0.3 + rng() * 1.8));
    if (blocked(p.x, p.z)) continue;
    bushes.push({ ...p, heading: rng() * 6.28, scale: 0.55 + rng() * 0.7, tint: rng() });
  }
  for (let i = 0; i < 46; i++) {
    const f = rng();
    const p = pose(f, outerWidth(f) + 1.2 + rng() * 3.5);
    bushes.push({ ...p, heading: rng() * 6.28, scale: 0.5 + rng() * 0.6, tint: rng() });
  }
  const rocks: ScatterSpec[] = [];
  for (let i = 0; i < 34; i++) {
    const f = rng();
    const inner = rng() < 0.6;
    const p = inner ? pose(f, -(innerWidth(f) + rng() * 2.4)) : pose(f, outerWidth(f) + 1 + rng() * 6);
    if (blocked(p.x, p.z)) continue;
    rocks.push({ ...p, heading: rng() * 6.28, scale: 0.35 + rng() * 0.7, tint: rng() });
  }
  const grass: ScatterSpec[] = [];
  for (let i = 0; i < 520; i++) {
    const f = rng();
    const inside = rng() < 0.5;
    const w = inside ? innerWidth(f) : outerWidth(f);
    const d = PATH_HALF_WIDTH + 0.35 + rng() * (w - PATH_HALF_WIDTH + 1.5);
    const p = pose(f, inside ? -d : d);
    grass.push({ ...p, heading: rng() * 6.28, scale: 0.6 + rng() * 0.8, tint: rng() });
  }
  const flowers: ScatterSpec[] = [];
  for (let i = 0; i < 60; i++) {
    const f = rng();
    const inside = rng() < 0.5;
    const w = inside ? innerWidth(f) : outerWidth(f);
    const d = PATH_HALF_WIDTH + 0.5 + rng() * (w - PATH_HALF_WIDTH - 0.8);
    const center = pose(f, inside ? -d : d);
    const tint = rng();
    const count = 5 + Math.floor(rng() * 5);
    for (let q = 0; q < count; q++) {
      const fx = center.x + (rng() - 0.5) * 1.1;
      const fz = center.z + (rng() - 0.5) * 1.1;
      flowers.push({ x: fx, y: heightAt(fx, fz), z: fz, heading: rng() * 6.28, scale: 0.7 + rng() * 0.6, tint });
    }
  }

  // ---------- 숲길의 작은 발견(14차) ----------
  // 길에서 한두 걸음 벗어나야 눈에 들어오는 자리에 둔다. 나무를 심는 순서와 무관하게, 나무가 서지 않는 띠(길에서 3.4m 안)와 울타리 위에만 놓는다.
  const birdPost = fencePosts[Math.round(((((F_SPAWN + step * 4.4) % 1) + 1) % 1) * POSTS) % POSTS];
  const finds: FindSpec[] = [
    { id: "find-bird", kind: "bird", x: birdPost.x, y: birdPost.y, z: birdPost.z, heading: birdPost.heading + Math.PI },
    { id: "find-stump", kind: "stump", ...pose(F_SPAWN + step * 9.5, -(PATH_HALF_WIDTH + 1.1)) },
    { id: "find-flowers", kind: "flowers", ...pose(F_CAIRN - 0.035, PATH_HALF_WIDTH + 1.3) },
  ];

  /** 작은 발견을 길 쪽에서 바라보는 자리. 여행자의 머리가 가리지 않게 한 걸음 옆에 선다(점검과 캡처용). */
  const besideSpot = (x: number, z: number, back: number, side = 0.75) => {
    nearest(x, z, hit);
    const l = Math.hypot(x - hit.cx, z - hit.cz) || 1;
    const nx2 = (x - hit.cx) / l;
    const nz2 = (z - hit.cz) / l;
    return { x: x - nx2 * back + nz2 * side, z: z - nz2 * back - nx2 * side, heading: Math.atan2(nx2, nz2) };
  };
  const besideFind = (f: FindSpec, back: number) => besideSpot(f.x, f.z, back);
  // 돌탑 앞에 설 자리: 길가의 가로등이 카메라와 돌탑 사이에 오지 않는 쪽을 고른다(카메라는 여행자의 등 뒤 5~6m에 있다).
  const cairnStand = (() => {
    const clear = (s: { x: number; z: number; heading: number }) => {
      const ax = s.x - Math.sin(s.heading) * 6;
      const az = s.z - Math.cos(s.heading) * 6;
      const bx = cairn.x - ax;
      const bz = cairn.z - az;
      let closest = Infinity;
      for (const l of lamps) {
        const t = Math.max(0, Math.min(1, ((l.x - ax) * bx + (l.z - az) * bz) / (bx * bx + bz * bz)));
        closest = Math.min(closest, Math.hypot(l.x - (ax + bx * t), l.z - (az + bz * t)));
      }
      return closest;
    };
    const options = [0.75, -0.75, 1.5, -1.5, 2.2, -2.2].map((side) => besideSpot(cairn.x, cairn.z, 2.0, side));
    return options.reduce((best, s) => (clear(best) >= 1.6 ? best : clear(s) > clear(best) ? s : best));
  })();

  // ---------- 충돌·상호작용 ----------
  for (const b of benches) {
    const sideX = Math.cos(b.heading);
    const sideZ = -Math.sin(b.heading);
    colliders.push({ x: b.x + sideX * 0.5, z: b.z + sideZ * 0.5, r: 0.5 });
    colliders.push({ x: b.x - sideX * 0.5, z: b.z - sideZ * 0.5, r: 0.5 });
  }
  colliders.push({ x: deck.x, z: deck.z, r: 1.35 });
  colliders.push({ x: sign.x, z: sign.z, r: 0.55 });
  if (sharedContentOn()) colliders.push({ x: watch.x, z: watch.z, r: 0.75 });
  colliders.push({ x: cairn.x, z: cairn.z, r: 0.75 });
  for (const f of finds) if (f.kind === "stump") colliders.push({ x: f.x, z: f.z, r: 0.34 });
  // 숲의 침대: 난간은 넘어갈 수 없고, 침대의자는 돌아서 다가간다.
  for (let i = 0; i < railPosts.length - 1; i++) {
    const a = railPosts[i];
    const b = railPosts[i + 1];
    for (let k = 0; k < 4; k++) colliders.push({ x: lerp(a.x, b.x, k / 4), z: lerp(a.z, b.z, k / 4), r: 0.22 });
  }
  for (const l of loungers) {
    for (const along of [0.55, -0.2, -0.95]) {
      colliders.push({ x: l.x + Math.sin(l.heading) * along, z: l.z + Math.cos(l.heading) * along, r: 0.6 });
    }
  }
  for (const l of lamps) colliders.push({ x: l.x, z: l.z, r: 0.22 });

  const benchSeat = (b: Pose) => ({
    x: b.x + Math.sin(b.heading) * 0.08,
    y: b.y + BENCH_SEAT,
    z: b.z + Math.cos(b.heading) * 0.08,
    heading: b.heading,
  });
  // 침대의자에 눕기. 기준점은 "다리를 곧게 폈다면 발이 닿았을 자리"다(Player가 발을 축으로 몸을 뒤로 눕힌다).
  const bedActivities: ActivityInteractable[] = loungers.map((l, i) => ({
    id: "forest-bed-" + (i + 1),
    kind: "activity",
    activity: "forest-bed",
    label: T.bed.label,
    exitLabel: T.exitSeat,
    x: l.x,
    z: l.z,
    radius: 2.2,
    pose: "lie",
    recline: LOUNGER_RECLINE,
    // 엉덩이가 의자의 오목한 곳에, 머리가 등받이 위쪽에 닿는 자리(ForestBed 의 곡선과 함께 맞춘 값).
    anchor: {
      x: l.x + Math.sin(l.heading) * 0.59,
      y: deckFrame.top + 0.227,
      z: l.z + Math.cos(l.heading) * 0.59,
      heading: l.heading,
    },
    // 머리맡 옆 뒤에서, 곡선 의자에 누운 여행자와 그 너머의 숲을 함께 본다. 화면을 밀면 나무 위 하늘까지 올려다볼 수 있다.
    shot: { offset: [3.1, 1.9, -3.3], look: [-1.9, 1.3, 0.9], fov: 56, yawRange: 1.2, pitchRange: 0.75 },
  }));

  const interactables: Interactable[] = [
    ...bedActivities,
    {
      id: "sign-entrance",
      kind: "sign",
      label: T.sign.label,
      title: T.sign.title,
      body: [...T.sign.body],
      x: sign.x,
      z: sign.z,
      radius: 4.4,
    },
    {
      id: "forest-watch",
      kind: "action",
      action: "shared-forest",
      label: T.watch.label,
      x: watch.x,
      z: watch.z,
      radius: 3.2,
      enabled: sharedContentOn(),
      // 아래 메뉴의 "숲의 발견"으로 오면 게시판 앞에 선다. 머리가 게시판을 가리지 않게 한 걸음 옆으로 비켜서 게시판을 본다.
      stand: watchStand,
    },
    {
      id: "bench-sun",
      kind: "seat",
      label: T.seats.sun.label,
      exitLabel: T.exitSeat,
      restingLine: T.seats.sun.restingLine,
      x: benchSun.x,
      z: benchSun.z,
      radius: 2.2,
      seat: benchSeat(benchSun),
    },
    {
      id: "bench-peak",
      kind: "seat",
      label: T.seats.peak.label,
      exitLabel: T.exitSeat,
      restingLine: T.seats.peak.restingLine,
      x: benchPeak.x,
      z: benchPeak.z,
      radius: 2.2,
      seat: benchSeat(benchPeak),
    },
    {
      id: "bench-view-a",
      kind: "seat",
      label: T.seats.view.label,
      exitLabel: T.exitSeat,
      restingLine: T.seats.view.restingLine,
      x: benchViewA.x,
      z: benchViewA.z,
      radius: 2.2,
      seat: benchSeat(benchViewA),
    },
    {
      id: "bench-view-b",
      kind: "seat",
      label: T.seats.view.label,
      exitLabel: T.exitSeat,
      restingLine: T.seats.view.restingLine,
      x: benchViewB.x,
      z: benchViewB.z,
      radius: 2.2,
      seat: benchSeat(benchViewB),
    },
    {
      id: "deck-rest",
      kind: "seat",
      label: T.seats.rest.label,
      exitLabel: T.exitSeat,
      restingLine: T.seats.rest.restingLine,
      x: deck.x,
      z: deck.z,
      radius: 3,
      seat: {
        x: deck.x + Math.sin(deck.heading) * 1.02,
        y: deck.y + DECK_SEAT,
        z: deck.z + Math.cos(deck.heading) * 1.02,
        heading: deck.heading,
      },
    },
    // 숲길의 작은 발견: 가까이 가면 짧은 글을 읽을 수 있다(안내판과 같은 방식). 아래 메뉴에는 넣지 않는다.
    ...finds.map((f): Interactable => {
      const t = T.finds[f.kind];
      return {
        id: f.id,
        kind: "sign",
        label: t.label,
        title: t.title,
        body: sharedContentOn() ? [t.text, t.toWatch] : [t.text],
        closeLabel: "덮기",
        x: f.x,
        z: f.z,
        // 새는 걸어 들어갈 수 없는 울타리 위에 있어, 울타리 가까이에 서면 닿게 넓게 준다.
        radius: f.kind === "bird" ? 3.4 : 2.2,
      };
    }),
    {
      id: "cairn",
      kind: "cairn",
      label: T.cairn.label,
      invite: T.cairn.invite,
      doneLabel: T.cairn.label,
      x: cairn.x,
      z: cairn.z,
      radius: 3,
      // 아래 메뉴의 "나의 돌탑"으로 오면 돌탑 앞, 한 걸음 옆에 선다(머리가 돌탑을 가리지 않게).
      stand: cairnStand,
      cheers: T.cairn.cheers,
      welcome: SQUIRREL_LINES.cairn,
    },
  ];

  function constrain(x: number, z: number, out: XZ): XZ {
    nearest(x, z, hit);
    const f = hit.u / N;
    const hi = outerWidth(f);
    const lo = -innerWidth(f);
    if (hit.s > hi) {
      out.x = hit.cx + hit.nx * hi;
      out.z = hit.cz + hit.nz * hi;
    } else if (hit.s < lo) {
      out.x = hit.cx + hit.nx * lo;
      out.z = hit.cz + hit.nz * lo;
    } else {
      out.x = x;
      out.z = z;
    }
    return out;
  }

  const anchor = (f: number, offset: number, mode: "out" | "in") => {
    const p = pose(f, offset, mode);
    return { x: p.x, z: p.z, heading: p.heading };
  };
  // 17차(지시 8-3·8-6): 날다람쥐(남산골 밤주먹)의 자리는 나의 돌탑 곁이다(13차의 해맞이 벤치 옆에서 옮김).
  // 돌탑 앞에 서는 자리(cairnStand)의 반대쪽 옆, 돌탑에서 약 1.4m. 돌탑을 가리지 않고, 돌탑을 쓰는 여행자와 마주 본다.
  // 돌탑을 쓰는 동안에도 날아오지 않고 이 자리에서 돌탑을 바라보며 끄덕인다.
  const { squirrelSpot, squirrelView } = (() => {
    nearest(cairn.x, cairn.z, hit);
    const l = Math.hypot(cairn.x - hit.cx, cairn.z - hit.cz) || 1;
    // 돌탑에서 길 쪽(안쪽→길)과, 그에 수직인 옆 방향.
    const nx2 = (cairn.x - hit.cx) / l;
    const nz2 = (cairn.z - hit.cz) / l;
    const latX = nz2;
    const latZ = -nx2;
    const standSide = Math.sign((cairnStand.x - cairn.x) * latX + (cairnStand.z - cairn.z) * latZ) || 1;
    const at = (side: number, back: number) => ({ x: cairn.x - nx2 * back - latX * standSide * side, z: cairn.z - nz2 * back - latZ * standSide * side });
    const home = at(1.4, 0.35);
    // 점검과 캡처에 쓰는 자리(?spawn=squirrel): 길 쪽에서 돌탑과 날다람쥐를 함께 바라본다.
    const from = at(1.0, 2.4);
    return {
      squirrelSpot: {
        ...home,
        // 돌탑 앞에 선 여행자 쪽을 비스듬히 바라본다.
        heading: Math.atan2(cairnStand.x - home.x, cairnStand.z - home.z),
        rest: "sit" as const,
        // 곁에 떨어진 간식 부스러기. 가끔 다가가 주워 먹는다(배경 연출일 뿐, 모으거나 받는 것이 없다).
        crumbs: [at(1.85, 0.75), at(2.1, -0.1), at(1.1, 0.95)],
      },
      squirrelView: { x: from.x, z: from.z, heading: Math.atan2(cairn.x - from.x, cairn.z - from.z) },
    };
  })();

  const runtime: SpaceRuntime = {
    squirrel: squirrelSpot,
    // 18h: 움직이는 것(여행자·안내견·날다람쥐)은 흙길 위에서는 흙길의 윗면을 딛는다(surfaceAt).
    heightAt: surfaceAt,
    constrain,
    colliders,
    interactables,
    spawn: { x: spawnPose.x, z: spawnPose.z, heading: spawnHeading },
    anchors: {
      view: anchor(F_VIEW - 0.013, 1.2, "out"),
      sun: anchor(F_SUN, 1.2, "out"),
      peak: anchor(F_PEAK, 1.2, "out"),
      rest: anchor(F_REST, -1.2, "in"),
      cairn: anchor(F_CAIRN + 0.006, -2.2, "in"),
      bed: anchor(F_BED, -2.2, "in"),
      // 관찰소를 열 수 있는 거리 안(게시판에서 약 2.7m)에, 게시판을 보고 선다.
      watch: watchStand,
      squirrel: squirrelView,
      // 숲길의 작은 발견 앞(점검과 캡처용).
      bird: besideFind(finds[0], 2.3),
      stump: besideFind(finds[1], 1.7),
      flowers: besideFind(finds[2], 1.7),
    },
  };

  return {
    runtime,
    terrain,
    pathRibbon,
    trees,
    bushes,
    rocks,
    grass,
    flowers,
    fencePosts,
    fenceRails,
    lamps,
    benches,
    deck,
    sign,
    watch,
    cairn,
    bed,
    treesMovedForWatch,
    finds,
    sunbeams,
  };
}
