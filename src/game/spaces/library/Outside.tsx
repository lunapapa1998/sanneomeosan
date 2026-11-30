"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { bakeFaceColors, buildInstanced, enhanceFoliage } from "@/game/core/instancing";
import { fbm2, lerp, mulberry32, smoothstep, valueNoise2 } from "@/game/core/math";
import { ROOM, SUN_DIRECTION, WINDOW_Z } from "./world";

/**
 * 창밖 풍경. 가까운 것부터: 창 아래 덤불과 나무, 내려가는 비탈, 오후 안개에 잠긴 서울, 남산 봉우리와 먼 산.
 * 가까운 나무와 비탈은 빛과 그림자를 받고(나무 그림자가 방 안까지 들어온다),
 * 먼 풍경은 둘레길과 같은 방식으로 안개 효과를 끄고 옅은 색을 직접 칠한다.
 * 실제 지형을 옮긴 것이 아니라 분위기를 전하는 풍경이다.
 */

const HAZE = "#F1E2C4";
const HAZE_LEVEL = -22;
const SUN = new THREE.Vector3(...SUN_DIRECTION).normalize();
/** 남산 봉우리. 가운데 창가 자리에 앉으면 캐릭터의 머리 위쪽에 타워가 온다. */
const PEAK = { x: 32, z: -262, top: 46 };

const X0 = -84;
const Z0 = -116;
const CELL = 4;
const NX = 42;
const NZ = 36;

/** 건물 둘레는 평평하고, 창 너머(북쪽)로 갈수록 내려간다. 동쪽은 남산 쪽으로 이어지는 등성이. */
function groundAt(x: number, z: number): number {
  const dx = Math.max(Math.abs(x) - (ROOM.halfW + 1.5), 0);
  const dz = Math.max(Math.abs(z) - (ROOM.halfD + 1.5), 0);
  const away = smoothstep(0, 8, Math.hypot(dx, dz));
  const north = smoothstep(-10.5, -82, z);
  const east = smoothstep(15, 78, x);
  const west = smoothstep(-15, -80, x);
  const rough = fbm2(x * 0.05, z * 0.05, 11, 3);
  const h = -0.16 - 25 * north * (1 - 0.6 * east) + 9 * east - 6 * west + rough * 2.6 * away;
  // 가장자리는 안개 아래로 가라앉혀서 땅이 뚝 끊겨 보이지 않게 한다.
  const fall = Math.max(smoothstep(60, 84, Math.abs(x)), smoothstep(-94, -116, z));
  return lerp(h, HAZE_LEVEL - 3, fall);
}

function shade(normal: THREE.Vector3, min: number, max: number): number {
  return lerp(min, max, Math.max(0, normal.dot(SUN)));
}

function jitterGeometry(geometry: THREE.BufferGeometry, amount: number, seed: number): void {
  // 같은 자리에 있는 꼭짓점은 같은 만큼 움직여야 면이 벌어지지 않는다.
  const pos = geometry.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed) * 43758.5453;
    const k = 1 + ((h - Math.floor(h)) * 2 - 1) * amount;
    pos.setXYZ(i, x * k, y * k, z * k);
  }
  pos.needsUpdate = true;
}

function buildTerrain(): THREE.BufferGeometry {
  const rng = mulberry32(808);
  const GRASS_A = new THREE.Color("#A3B57C");
  const GRASS_B = new THREE.Color("#BAC486");
  const SLOPE = new THREE.Color("#7F9B68");
  const TERRACE = new THREE.Color("#D6C9AE");
  const MIST = new THREE.Color(HAZE);
  const stride = NX + 1;
  const heights = new Float32Array(stride * (NZ + 1));
  for (let iz = 0; iz <= NZ; iz++) {
    for (let ix = 0; ix <= NX; ix++) heights[ix + iz * stride] = groundAt(X0 + ix * CELL, Z0 + iz * CELL);
  }
  const pos: number[] = [];
  const col: number[] = [];
  const color = new THREE.Color();
  const pts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const pushFace = (i0: number, i1: number, i2: number) => {
    const idx = [i0, i1, i2];
    for (let q = 0; q < 3; q++) {
      const k = idx[q];
      const ix = k % stride;
      pts[q].set(X0 + ix * CELL, heights[k], Z0 + ((k - ix) / stride) * CELL);
    }
    if (pts[0].y < HAZE_LEVEL - 1.5 && pts[1].y < HAZE_LEVEL - 1.5 && pts[2].y < HAZE_LEVEL - 1.5) return;
    e1.subVectors(pts[1], pts[0]);
    e2.subVectors(pts[2], pts[0]);
    e1.cross(e2).normalize();
    const slope = 1 - Math.abs(e1.y);
    const cx = (pts[0].x + pts[1].x + pts[2].x) / 3;
    const cy = (pts[0].y + pts[1].y + pts[2].y) / 3;
    const cz = (pts[0].z + pts[1].z + pts[2].z) / 3;
    color.copy(GRASS_A).lerp(GRASS_B, valueNoise2(cx * 0.09, cz * 0.09, 5));
    color.lerp(SLOPE, smoothstep(0.08, 0.4, slope) * 0.7);
    // 건물 바로 둘레는 풀밭 대신 돌을 깐 테라스로 둔다. 벽 밖으로 나간 카메라에 풀색 띠가 크게 잡히지 않는다.
    const tx = Math.max(Math.abs(cx) - (ROOM.halfW + 1.5), 0);
    const tz = Math.max(Math.abs(cz) - (ROOM.halfD + 1.5), 0);
    color.lerp(TERRACE, 1 - smoothstep(0.5, 3.5, Math.hypot(tx, tz)));
    color.lerp(MIST, smoothstep(-5, HAZE_LEVEL + 1, cy) * 0.86);
    color.multiplyScalar(0.96 + rng() * 0.08);
    for (let q = 0; q < 3; q++) {
      pos.push(pts[q].x, pts[q].y, pts[q].z);
      col.push(color.r, color.g, color.b);
    }
  };
  for (let iz = 0; iz < NZ; iz++) {
    for (let ix = 0; ix < NX; ix++) {
      const k = ix + iz * stride;
      pushFace(k, k + stride, k + 1);
      pushFace(k + 1, k + stride, k + stride + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

interface Tree {
  x: number;
  y: number;
  z: number;
  heading: number;
  /** 0 소나무, 1 활엽수, 2 침엽수 */
  type: 0 | 1 | 2;
  scale: number;
  tint: number;
  lean: number;
}

interface Part {
  tree: Tree;
  local: [number, number, number];
  scale: [number, number, number];
  color: THREE.Color;
  spin: number;
}

/** 창 가까이에 손으로 세운 나무. 가운데 창가 자리의 정면은 비우고 양옆에서 풍경을 감싼다. */
const NEAR_TREES: [number, number, 0 | 1 | 2, number][] = [
  [-6.4, -13.4, 0, 1.25],
  [-11.6, -12.6, 1, 1.15],
  [-3.2, -17.5, 1, 0.95],
  [7.8, -13.2, 0, 1.2],
  [12.4, -15, 1, 1.2],
  [-17.5, -13.5, 0, 1.3],
  [17.8, -12.2, 2, 1.25],
];

function placeTrees(): Tree[] {
  const rng = mulberry32(3127);
  const trees: Tree[] = NEAR_TREES.map(([x, z, type, scale]) => ({
    x,
    y: groundAt(x, z),
    z,
    heading: rng() * Math.PI * 2,
    type,
    scale,
    tint: rng(),
    lean: (rng() - 0.5) * 0.12,
  }));
  // 가운데 창가 자리의 눈 위치.
  const eyeX = 1.1;
  const eyeZ = WINDOW_Z + 1.3;
  for (let attempt = 0; attempt < 620; attempt++) {
    const x = lerp(-74, 74, rng());
    const z = lerp(-102, 24, rng());
    const pick = rng();
    const kind = rng();
    const size = rng();
    const tint = rng();
    const heading = rng() * Math.PI * 2;
    const lean = (rng() - 0.5) * 0.14;
    if (Math.abs(x) < ROOM.halfW + 2.8 && Math.abs(z) < ROOM.halfD + 2.4) continue;
    // 입구 쪽 벽 밖은 카메라가 자주 나가 있는 자리라 나무를 세우지 않는다.
    if (z > 0 && Math.abs(x) < 30) continue;
    const y = groundAt(x, z);
    if (y < HAZE_LEVEL + 2.5) continue;
    const north = z < WINDOW_Z;
    if (north) {
      // 자리에서 내다보는 방향(도시와 남산 봉우리 쪽)은 가까운 나무로 가리지 않는다.
      const angle = Math.atan2(x - eyeX, eyeZ - z);
      const dist = Math.hypot(x - eyeX, z - eyeZ);
      if (dist < 36 && angle > -0.32 && angle < 0.58) continue;
      if (dist < 13) continue;
    }
    if (pick > (north ? 0.5 : 0.3)) continue;
    let crowded = false;
    for (const t of trees) {
      if (Math.hypot(t.x - x, t.z - z) < 3.6) {
        crowded = true;
        break;
      }
    }
    if (crowded) continue;
    const type: 0 | 1 | 2 = kind < 0.45 ? 0 : kind < 0.8 ? 1 : 2;
    trees.push({ x, y, z, heading, type, scale: 0.9 + size * 0.6, tint, lean });
  }
  return trees;
}

const PINE_DARK = new THREE.Color("#3F6B4F");
const PINE_LIGHT = new THREE.Color("#5E8C5E");
// 오후 햇살을 받아 조금 누런 잎.
const LEAF = ["#7E9F5E", "#93AE66", "#6C9258", "#A9B86C"].map((c) => new THREE.Color(c));
const CONIFER_DARK = new THREE.Color("#3C6349");
const CONIFER_LIGHT = new THREE.Color("#527C56");
const TRUNK_PINE = new THREE.Color("#96624B");
const TRUNK_LEAF = new THREE.Color("#7A6450");

function buildScenery(): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  const rng = mulberry32(4611);

  // ---------- 가까운 땅 ----------
  const terrain = new THREE.Mesh(buildTerrain(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  terrain.receiveShadow = true;
  out.push(terrain);

  // ---------- 나무 (둘레길과 같은 세 가지 모양) ----------
  const trunks: Part[] = [];
  const blobs: Part[] = [];
  const cones: Part[] = [];
  const tmp = new THREE.Color();
  for (const tree of placeTrees()) {
    const spin = tree.heading * 3.1;
    if (tree.type === 0) {
      trunks.push({ tree, local: [0, 0, 0], scale: [0.2, 4.7, 0.2], color: TRUNK_PINE, spin: 0 });
      const c = tmp.copy(PINE_DARK).lerp(PINE_LIGHT, tree.tint).clone();
      const c2 = tmp.copy(PINE_DARK).lerp(PINE_LIGHT, Math.min(1, tree.tint + 0.3)).clone();
      blobs.push({ tree, local: [0, 4.5, 0], scale: [2.05, 0.62, 2.05], color: c, spin });
      blobs.push({ tree, local: [0.55, 5.3, 0.2], scale: [1.5, 0.56, 1.5], color: c2, spin: spin + 1 });
      blobs.push({ tree, local: [-0.25, 6.0, -0.1], scale: [1.02, 0.5, 1.02], color: c, spin: spin + 2 });
    } else if (tree.type === 1) {
      trunks.push({ tree, local: [0, 0, 0], scale: [0.23, 2.5, 0.23], color: TRUNK_LEAF, spin: 0 });
      const c = LEAF[Math.floor(tree.tint * LEAF.length) % LEAF.length];
      const c2 = LEAF[(Math.floor(tree.tint * LEAF.length) + 1) % LEAF.length];
      blobs.push({ tree, local: [0, 3.45, 0], scale: [1.8, 1.55, 1.8], color: c, spin });
      blobs.push({ tree, local: [0.75, 2.9, 0.3], scale: [1.12, 1.0, 1.12], color: c2, spin: spin + 1 });
      if (tree.scale > 1.2) blobs.push({ tree, local: [-0.7, 3.0, -0.45], scale: [1.0, 0.92, 1.0], color: c, spin: spin + 2 });
    } else {
      trunks.push({ tree, local: [0, 0, 0], scale: [0.17, 1.4, 0.17], color: TRUNK_LEAF, spin: 0 });
      const c = tmp.copy(CONIFER_DARK).lerp(CONIFER_LIGHT, tree.tint).clone();
      cones.push({ tree, local: [0, 1.05, 0], scale: [1.55, 2.0, 1.55], color: c, spin });
      cones.push({ tree, local: [0, 2.25, 0], scale: [1.2, 1.8, 1.2], color: c, spin: spin + 0.5 });
      cones.push({ tree, local: [0, 3.35, 0], scale: [0.86, 1.6, 0.86], color: c, spin: spin + 1 });
    }
  }
  const treeMatrix = new THREE.Matrix4();
  const partMatrix = new THREE.Matrix4();
  const place = (part: Part, _i: number, dummy: THREE.Object3D, color: THREE.Color) => {
    const t = part.tree;
    dummy.position.set(t.x, t.y - 0.15, t.z);
    dummy.rotation.set(0, t.heading, t.lean);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    treeMatrix.copy(dummy.matrix);
    dummy.position.set(part.local[0] * t.scale, part.local[1] * t.scale, part.local[2] * t.scale);
    dummy.rotation.set(0, part.spin, 0);
    dummy.scale.set(part.scale[0] * t.scale, part.scale[1] * t.scale, part.scale[2] * t.scale);
    dummy.updateMatrix();
    partMatrix.multiplyMatrices(treeMatrix, dummy.matrix);
    partMatrix.decompose(dummy.position, dummy.quaternion, dummy.scale);
    color.copy(part.color);
  };
  const trunkGeo = new THREE.CylinderGeometry(0.62, 1, 1, 6, 1);
  trunkGeo.translate(0, 0.5, 0);
  const blobGeo = new THREE.IcosahedronGeometry(1, 0);
  const coneGeo = new THREE.ConeGeometry(1, 1, 6, 1);
  coneGeo.translate(0, 0.5, 0);
  // 카메라가 창밖으로 나갔을 때 나무가 화면을 막지 않도록, 가까우면 비쳐 보이게 한다.
  const trunkMat = new THREE.MeshLambertMaterial({ flatShading: true });
  const blobMat = new THREE.MeshLambertMaterial({ flatShading: true });
  const coneMat = new THREE.MeshLambertMaterial({ flatShading: true });
  enhanceFoliage(trunkMat, { fadeNear: 5, fadeFar: 7 });
  enhanceFoliage(blobMat, { sway: 0.025, fadeNear: 5, fadeFar: 7, shade: { bottom: 0.74, top: 1.1, from: -0.85, to: 0.9 } });
  enhanceFoliage(coneMat, { sway: 0.015, fadeNear: 5, fadeFar: 7, shade: { bottom: 0.8, top: 1.08, from: 0.05, to: 1 } });
  out.push(
    buildInstanced(trunkGeo, trunkMat, trunks, place, { castShadow: true }),
    buildInstanced(blobGeo, blobMat, blobs, place, { castShadow: true }),
    buildInstanced(coneGeo, coneMat, cones, place, { castShadow: true }),
  );

  // ---------- 창 아래 덤불 ----------
  const bushes: { x: number; y: number; z: number; scale: number; tint: number; spin: number }[] = [];
  for (let i = 0; i < 20; i++) {
    const x = lerp(-ROOM.halfW - 1, ROOM.halfW + 1, (i + rng() * 0.8) / 20);
    const z = WINDOW_Z - 1.3 - rng() * 1.6;
    bushes.push({ x, y: groundAt(x, z), z, scale: 0.6 + rng() * 0.45, tint: rng(), spin: rng() * 6.28 });
  }
  const bushMat = new THREE.MeshLambertMaterial({ flatShading: true });
  enhanceFoliage(bushMat, { sway: 0.012, fadeNear: 2, fadeFar: 4, shade: { bottom: 0.8, top: 1.08, from: -0.8, to: 0.8 } });
  const BUSH_A = new THREE.Color("#5F9159");
  const BUSH_B = new THREE.Color("#8CAE66");
  out.push(
    buildInstanced(
      new THREE.IcosahedronGeometry(1, 0),
      bushMat,
      bushes,
      (b, _i, d, c) => {
        d.position.set(b.x, b.y + 0.26 * b.scale, b.z);
        d.rotation.set(0, b.spin, 0);
        d.scale.set(b.scale, b.scale * 0.72, b.scale);
        c.copy(BUSH_A).lerp(BUSH_B, b.tint);
      },
      { castShadow: true },
    ),
  );

  // ---------- 여기부터는 걸어서 닿지 않는 먼 풍경 ----------
  const basic = (opts: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, ...opts });
  const LOW = new THREE.Color("#E7DDC0");

  // 남산 봉우리
  const hump = (sx: number, sy: number, sz: number, top: string, seed: number) => {
    const g = new THREE.IcosahedronGeometry(1, 2);
    jitterGeometry(g, 0.06, seed);
    g.scale(sx, sy, sz);
    const TOP = new THREE.Color(top);
    return bakeFaceColors(g, (c, n, o) => {
      o.copy(LOW).lerp(TOP, smoothstep(-0.05, 0.75, c.y / sy));
      o.multiplyScalar(shade(n, 0.94, 1.08) * (0.985 + rng() * 0.03));
    });
  };
  // 봉우리는 안개 바닥에 반쯤 잠긴 둥근 덩어리다. 도시는 그 왼쪽 앞, 능선은 오른쪽으로 이어진다.
  const peak = new THREE.Mesh(hump(110, 70, 100, "#86A47F", 1.3), basic());
  peak.position.set(PEAK.x, PEAK.top - 70, PEAK.z);
  const shoulder = new THREE.Mesh(hump(105, 46, 90, "#A3B895", 5.1), basic());
  shoulder.position.set(PEAK.x + 122, 27 - 46, PEAK.z - 30);
  const shoulderFar = new THREE.Mesh(hump(120, 40, 90, "#B4C3A4", 9.4), basic());
  shoulderFar.position.set(PEAK.x + 285, 22 - 40, PEAK.z - 10);
  out.push(peak, shoulder, shoulderFar);

  // 타워
  const tower = new THREE.Group();
  tower.position.set(PEAK.x, PEAK.top - 1.5, PEAK.z);
  tower.scale.setScalar(0.88);
  const piece = (g: THREE.BufferGeometry, hex: string, y: number) => {
    const base = new THREE.Color(hex);
    const baked = bakeFaceColors(g, (_c, n, o) => {
      o.copy(base).multiplyScalar(shade(n, 0.9, 1.07));
    });
    const m = new THREE.Mesh(baked, basic());
    m.position.y = y;
    tower.add(m);
  };
  piece(new THREE.CylinderGeometry(4.6, 5.4, 3, 8), "#DDD6C2", 1.5);
  piece(new THREE.CylinderGeometry(1.25, 1.75, 15, 8), "#EEE7D6", 10.5);
  piece(new THREE.CylinderGeometry(3.5, 1.5, 2.2, 10), "#DFD8C6", 19.1);
  piece(new THREE.CylinderGeometry(3.5, 3.5, 1.5, 10), "#AFBDBF", 20.95);
  piece(new THREE.CylinderGeometry(3.1, 3.5, 1.1, 10), "#EEE7D6", 22.25);
  piece(new THREE.CylinderGeometry(0.55, 0.9, 6.5, 6), "#EEE7D6", 26.05);
  piece(new THREE.CylinderGeometry(0.28, 0.4, 3.2, 5), "#D9917F", 30.9);
  piece(new THREE.CylinderGeometry(0.2, 0.28, 3.2, 5), "#F4EEDF", 34.1);
  piece(new THREE.CylinderGeometry(0.1, 0.2, 2.6, 5), "#D9917F", 37);
  out.push(tower);

  // 먼 산
  const farGeo = new THREE.ConeGeometry(1, 1, 7, 2);
  jitterGeometry(farGeo, 0.09, 3.3);
  farGeo.translate(0, 0.5, 0);
  for (let i = 0; i < 13; i++) {
    const angle = lerp(-2.0, 2.0, (i + rng() * 0.6) / 13);
    const dist = lerp(470, 640, rng());
    const TOP = new THREE.Color(rng() > 0.5 ? "#B7C3BD" : "#C3CBC0");
    const g = bakeFaceColors(farGeo.clone(), (c, n, o) => {
      o.set(HAZE).lerp(TOP, smoothstep(0.02, 0.7, c.y));
      o.multiplyScalar(shade(n, 0.97, 1.04));
    });
    const m = new THREE.Mesh(g, basic());
    m.position.set(Math.sin(angle) * dist, HAZE_LEVEL - 6, -Math.cos(angle) * dist);
    m.scale.set(lerp(150, 260, rng()), lerp(55, 110, rng()), lerp(120, 200, rng()));
    m.rotation.y = rng() * Math.PI;
    out.push(m);
  }

  // 서울의 원경: 안개에 잠긴 건물들. 왼쪽과 가운데에 모여 있고, 오른쪽은 남산이 차지한다.
  const boxGeo = bakeFaceColors(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), (_c, n, o) => {
    o.setScalar((n.y > 0.5 ? 1.05 : 1) * shade(n, 0.9, 1.06));
  });
  const buildings: { x: number; z: number; w: number; d: number; h: number; tone: number; spin: number }[] = [];
  const building = (angle: number, dist: number, h: number) => {
    buildings.push({
      x: Math.sin(angle) * dist,
      z: -Math.cos(angle) * dist,
      w: lerp(5, 13, rng()),
      d: lerp(5, 12, rng()),
      h,
      tone: rng(),
      spin: rng() * 0.6,
    });
  };
  // 봉우리 왼쪽의 넓은 도시.
  for (let i = 0; i < 130; i++) {
    const tall = rng() < 0.12;
    building(lerp(-1.5, -0.3, rng()), lerp(190, 470, Math.pow(rng(), 0.8)), tall ? lerp(38, 60, rng()) : lerp(12, 32, rng()));
  }
  // 높은 건물이 모인 도심 한 무리.
  for (let i = 0; i < 12; i++) building(lerp(-0.92, -0.6, rng()), lerp(300, 400, rng()), lerp(48, 80, rng()));
  // 능선 오른쪽 너머로도 조금 이어진다.
  for (let i = 0; i < 26; i++) building(lerp(0.95, 1.5, rng()), lerp(200, 440, rng()), lerp(12, 36, rng()));
  // 따뜻한 안개 속에서 건물은 조금 차갑고 짙게 칠해야 윤곽이 읽힌다. 멀수록 안개색에 가까워진다.
  const CITY = ["#B4BCBC", "#C6C3B6", "#A9B4BA", "#CDC2AC", "#BDBFB8"].map((c) => new THREE.Color(c));
  const CITY_HAZE = new THREE.Color(HAZE);
  out.push(
    buildInstanced(boxGeo, basic(), buildings, (b, _i, d, c) => {
      d.position.set(b.x, HAZE_LEVEL - 2.5, b.z);
      d.rotation.set(0, b.spin, 0);
      d.scale.set(b.w, b.h, b.d);
      c.copy(CITY[Math.floor(b.tone * CITY.length) % CITY.length]).lerp(CITY_HAZE, smoothstep(180, 470, Math.hypot(b.x, b.z)) * 0.5);
    }),
  );

  // 오후의 옅은 안개
  const hazeGeo = new THREE.CircleGeometry(900, 40);
  hazeGeo.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(hazeGeo, new THREE.MeshBasicMaterial({ color: HAZE, fog: false }));
  floor.position.y = HAZE_LEVEL - 0.8;
  out.push(floor);
  [
    [HAZE_LEVEL + 1.6, 0.5],
    [HAZE_LEVEL + 3.8, 0.32],
    [HAZE_LEVEL + 6.4, 0.18],
  ].forEach(([y, opacity], i) => {
    const layer = new THREE.Mesh(
      hazeGeo,
      new THREE.MeshBasicMaterial({ color: HAZE, fog: false, transparent: true, opacity, depthWrite: false }),
    );
    layer.position.y = y;
    layer.renderOrder = 2 + i;
    out.push(layer);
  });

  // 구름
  const cloudGeo = bakeFaceColors(new THREE.IcosahedronGeometry(1, 0), (_c, n, o) => {
    o.set("#FFF8E8").lerp(new THREE.Color("#E9DCC8"), smoothstep(0.1, -0.9, n.y));
  });
  const puffs: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = lerp(-1.5, 1.3, (i + rng() * 0.7) / 6);
    const dist = lerp(300, 470, rng());
    const cx = Math.sin(angle) * dist;
    const cz = -Math.cos(angle) * dist;
    const cy = lerp(105, 160, rng());
    const size = lerp(16, 28, rng());
    const count = 3 + Math.floor(rng() * 3);
    for (let q = 0; q < count; q++) {
      puffs.push({
        x: cx + (q - count / 2) * size * 0.85 + (rng() - 0.5) * 6,
        y: cy + (rng() - 0.5) * size * 0.25,
        z: cz + (rng() - 0.5) * size * 0.6,
        sx: size * lerp(0.75, 1.25, rng()),
        sy: size * lerp(0.3, 0.45, rng()),
        sz: size * lerp(0.6, 0.9, rng()),
      });
    }
  }
  out.push(
    buildInstanced(cloudGeo, basic(), puffs, (p, _i, d) => {
      d.position.set(p.x, p.y, p.z);
      d.scale.set(p.sx, p.sy, p.sz);
    }),
  );

  return out;
}

export function Outside() {
  const scenery = useMemo(() => buildScenery(), []);

  useEffect(() => {
    return () => {
      for (const obj of scenery) {
        obj.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (mesh.geometry) mesh.geometry.dispose();
          const material = mesh.material as THREE.Material | undefined;
          if (material && typeof material.dispose === "function") material.dispose();
        });
      }
    };
  }, [scenery]);

  return (
    <group>
      {scenery.map((obj, i) => (
        <primitive key={i} object={obj} />
      ))}
    </group>
  );
}
