"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildInstanced, enhanceFoliage, swayClock } from "@/game/core/instancing";
import { mulberry32, smoothstep, valueNoise2 } from "@/game/core/math";
import { live } from "@/game/core/store";
import { buildLightPoints, disposeObject, type LightPoint } from "./glow";
import {
  BENCH_SEAT,
  BINOCULARS,
  CITY_Y,
  FLOOR,
  FLOOR_CENTER,
  PAVILION,
  RAIL_TOP,
  RAIL_Z,
  floorRadius,
  groundAt,
  type Pose,
  type SummitWorld,
  type TreeSpec,
} from "./world";

/**
 * 걸어 다니는 광장과 그 둘레: 바닥, 화단, 난간, 가로등, 벤치, 망원경, 팔각정, 비탈의 숲.
 * 밤이라 색은 낮의 색으로 정해 두고, 달빛과 가로등이 어둡게 물들이도록 둔다.
 */

const METAL = "#8E97AC";
const STONE = "#858CA0";
const WOOD = "#B08A66";
const WOOD_DARK = "#7A5E48";
const LAMP_WARM = "#FFCF94";

// ---------- 땅 ----------

function buildTerrain(): THREE.BufferGeometry {
  // 광장을 둥글게 두르는 고리 모양 격자. 가까운 곳은 촘촘하고 먼 곳은 성기다.
  const SEG = 60;
  const RINGS = [0, 1.5, 4, 8, 13, 20, 29, 40, 54, 72, 95, 125, 165];
  const rng = mulberry32(606);
  const grid: THREE.Vector3[][] = [];
  for (let k = 0; k < RINGS.length; k++) {
    const row: THREE.Vector3[] = [];
    for (let i = 0; i < SEG; i++) {
      const a = (i / SEG) * Math.PI * 2;
      const dx = Math.sin(a);
      const dz = Math.cos(a);
      const r = floorRadius(dx, dz) - 0.5 + RINGS[k];
      const x = FLOOR_CENTER.x + dx * r;
      const z = FLOOR_CENTER.z + dz * r;
      // 첫 고리는 바닥 판 아래로 숨긴다.
      row.push(new THREE.Vector3(x, k === 0 ? -0.4 : groundAt(x, z), z));
    }
    grid.push(row);
  }

  const GRASS = new THREE.Color("#5F7F6A");
  const FOREST = new THREE.Color("#4A6A5C");
  const ROCK = new THREE.Color("#7C8496");
  const LOW = new THREE.Color("#3C4F5E");
  const pos: number[] = [];
  const col: number[] = [];
  const color = new THREE.Color();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const face = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    e1.subVectors(b, a);
    e2.subVectors(c, a);
    e1.cross(e2);
    const up = e1.y >= 0;
    e1.normalize();
    const slope = 1 - Math.abs(e1.y);
    const cx = (a.x + b.x + c.x) / 3;
    const cy = (a.y + b.y + c.y) / 3;
    const cz = (a.z + b.z + c.z) / 3;
    color.copy(GRASS).lerp(FOREST, valueNoise2(cx * 0.08, cz * 0.08, 5));
    color.lerp(ROCK, smoothstep(0.35, 0.7, slope) * 0.6);
    color.lerp(LOW, smoothstep(-8, CITY_Y + 6, cy) * 0.8);
    color.multiplyScalar(0.94 + rng() * 0.12);
    for (const p of up ? [a, b, c] : [a, c, b]) {
      pos.push(p.x, p.y, p.z);
      col.push(color.r, color.g, color.b);
    }
  };
  for (let k = 0; k + 1 < RINGS.length; k++) {
    for (let i = 0; i < SEG; i++) {
      const j = (i + 1) % SEG;
      face(grid[k][i], grid[k + 1][i], grid[k][j]);
      face(grid[k][j], grid[k + 1][i], grid[k + 1][j]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function buildPavers(): THREE.BufferGeometry {
  // 바닥 돌: 난간 기둥 간격과 맞춘 격자. 가운데에는 옅은 고리 무늬를 둔다.
  const NX = 20;
  const NZ = 15;
  const w = (FLOOR.maxX - FLOOR.minX) / NX;
  const d = (FLOOR.maxZ - FLOOR.minZ) / NZ;
  const rng = mulberry32(17);
  const A = new THREE.Color("#8B93A8");
  const B = new THREE.Color("#7A8399");
  const RING = new THREE.Color("#A4A9B8");
  const pos: number[] = [];
  const col: number[] = [];
  const color = new THREE.Color();
  for (let iz = 0; iz < NZ; iz++) {
    for (let ix = 0; ix < NX; ix++) {
      const x0 = FLOOR.minX + ix * w;
      const z0 = FLOOR.minZ + iz * d;
      const cx = x0 + w / 2;
      const cz = z0 + d / 2;
      color.copy((ix + iz) % 2 ? A : B);
      const ring = Math.hypot(cx, cz - 0.4);
      if (ring > 5.2 && ring < 7) color.lerp(RING, 0.7);
      color.multiplyScalar(0.95 + rng() * 0.1);
      // 돌 사이의 줄눈이 보이도록 살짝 작게 깐다.
      const g = 0.03;
      const quad = [
        [x0 + g, z0 + g],
        [x0 + g, z0 + d - g],
        [x0 + w - g, z0 + g],
        [x0 + w - g, z0 + g],
        [x0 + g, z0 + d - g],
        [x0 + w - g, z0 + d - g],
      ];
      for (const [x, z] of quad) {
        pos.push(x, 0, z);
        col.push(color.r, color.g, color.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function Ground({ world }: { world: SummitWorld }) {
  const terrain = useMemo(() => buildTerrain(), []);
  const pavers = useMemo(() => buildPavers(), []);
  useEffect(
    () => () => {
      terrain.dispose();
      pavers.dispose();
    },
    [terrain, pavers],
  );
  const w = FLOOR.maxX - FLOOR.minX;
  const d = FLOOR.maxZ - FLOOR.minZ;
  return (
    <group>
      <mesh geometry={terrain}>
        <meshLambertMaterial vertexColors flatShading />
      </mesh>
      {/* 광장을 받치는 돌 기단. 옆면이 난간 아래 축대로 보인다. */}
      <mesh position={[FLOOR_CENTER.x, -1.53, FLOOR_CENTER.z]}>
        <boxGeometry args={[w + 0.5, 3, d + 0.5]} />
        <meshLambertMaterial color="#6A7288" flatShading />
      </mesh>
      <mesh geometry={pavers} receiveShadow>
        <meshLambertMaterial vertexColors flatShading />
      </mesh>
      {world.planters.map((p) => (
        <mesh key={`${p.x}:${p.z}`} position={[p.x, 0.25, p.z]} castShadow receiveShadow>
          <boxGeometry args={[p.w, 0.5, p.d]} />
          <meshLambertMaterial color={STONE} flatShading />
        </mesh>
      ))}
    </group>
  );
}

// ---------- 난간, 가로등, 화단의 덤불 ----------

function buildFixtures(world: SummitWorld): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  const metal = new THREE.MeshLambertMaterial({ color: METAL, flatShading: true });

  const post = new THREE.BoxGeometry(0.1, RAIL_TOP + 0.05, 0.1);
  post.translate(0, (RAIL_TOP + 0.05) / 2, 0);
  out.push(buildInstanced(post, metal, world.railPosts, (x, _i, d) => d.position.set(x, 0, RAIL_Z), { castShadow: true }));

  const bar = new THREE.BoxGeometry(0.022, RAIL_TOP - 0.16, 0.022);
  bar.translate(0, 0.12 + (RAIL_TOP - 0.16) / 2, 0);
  out.push(buildInstanced(bar, metal, world.railBars, (x, _i, d) => d.position.set(x, 0, RAIL_Z)));

  // 손잡이와 아래 가로대. 하트 틀 자리는 손잡이를 끊는다.
  const rails: { x: number; y: number; length: number; h: number; d: number }[] = [
    { x: 0, y: 0.12, length: FLOOR.maxX - FLOOR.minX, h: 0.05, d: 0.05 },
  ];
  for (const [a, b] of world.railSpans) rails.push({ x: (a + b) / 2, y: RAIL_TOP, length: b - a + 0.1, h: 0.06, d: 0.13 });
  out.push(
    buildInstanced(
      new THREE.BoxGeometry(1, 1, 1),
      metal,
      rails,
      (r, _i, d) => {
        d.position.set(r.x, r.y, RAIL_Z);
        d.scale.set(r.length, r.h, r.d);
      },
      { castShadow: true },
    ),
  );
  // 손잡이 아래의 간접등. 난간의 윤곽을 밤에도 읽히게 하고, 걸린 자물쇠를 은은하게 드러낸다.
  out.push(
    buildInstanced(new THREE.BoxGeometry(1, 0.022, 0.03), new THREE.MeshBasicMaterial({ color: "#F2C98E" }), world.railSpans, ([a, b], _i, d) => {
      d.position.set((a + b) / 2, RAIL_TOP - 0.06, RAIL_Z - 0.06);
      d.scale.set(b - a - 0.1, 1, 1);
    }),
  );

  // --- 가로등: 화단에 서 있어 걸음을 막지 않는다. 카메라 앞을 가릴 때는 비쳐 보이게 한다 ---
  const pole = new THREE.CylinderGeometry(0.05, 0.078, 3.75, 6, 1);
  pole.translate(0, 1.875, 0);
  const arm = new THREE.BoxGeometry(0.06, 0.06, 0.78);
  arm.translate(0, 3.72, 0.33);
  const cap = new THREE.BoxGeometry(0.46, 0.07, 0.46);
  cap.translate(0, 3.66, 0.62);
  const poleGeo = mergeGeometries([pole, arm, cap]);
  const headGeo = new THREE.BoxGeometry(0.34, 0.2, 0.34);
  headGeo.translate(0, 3.53, 0.62);
  const poleMat = new THREE.MeshLambertMaterial({ color: "#59627A", flatShading: true });
  const headMat = new THREE.MeshLambertMaterial({ color: "#FFF0CC", emissive: "#FFDFA6", emissiveIntensity: 0.95, flatShading: true });
  enhanceFoliage(poleMat, { fadeNear: 2.5, fadeFar: 4.5 });
  enhanceFoliage(headMat, { fadeNear: 2.5, fadeFar: 4.5 });
  const lampPlace = (l: SummitWorld["lamps"][number], _i: number, d: THREE.Object3D) => {
    d.position.set(l.x, 0.45, l.z);
    d.rotation.set(0, l.heading, 0);
  };
  out.push(buildInstanced(poleGeo, poleMat, world.lamps, lampPlace, { castShadow: true }));
  out.push(buildInstanced(headGeo, headMat, world.lamps, lampPlace));
  pole.dispose();
  arm.dispose();
  cap.dispose();

  // 등 둘레에 번지는 빛무리.
  const HALO = new THREE.Color("#FFD9A0");
  const halos: LightPoint[] = world.lamps.map((l) => ({
    x: l.x + Math.sin(l.heading) * 0.62,
    y: 0.45 + 3.5,
    z: l.z + Math.cos(l.heading) * 0.62,
    size: 0.95,
    color: HALO,
    power: 0.4,
  }));
  out.push(buildLightPoints(halos, { soft: 0, seed: 2 }));

  // 실제 조명을 켜지 않는 가로등 아래에는 바닥에 빛 웅덩이만 그려 둔다.
  const pool = new THREE.CircleGeometry(3.3, 18);
  pool.rotateX(-Math.PI / 2);
  {
    const p = pool.getAttribute("position");
    const colors = new Float32Array(p.count * 3);
    const warm = new THREE.Color(LAMP_WARM);
    for (let i = 0; i < p.count; i++) {
      // 18차: 빛 웅덩이의 가운데를 조금 더 따뜻하고 밝게.
      const k = i === 0 ? 0.27 : 0;
      colors[i * 3] = warm.r * k;
      colors[i * 3 + 1] = warm.g * k;
      colors[i * 3 + 2] = warm.b * k;
    }
    pool.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }
  const poolMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const pools = buildInstanced(
    pool,
    poolMat,
    world.lamps.filter((l) => !l.lit),
    (l, _i, d) => d.position.set(l.x + Math.sin(l.heading) * 2.2, 0.02, l.z + Math.cos(l.heading) * 2.2),
  );
  pools.renderOrder = 2;
  out.push(pools);

  // --- 화단의 덤불 ---
  const shrubMat = new THREE.MeshLambertMaterial({ flatShading: true });
  enhanceFoliage(shrubMat, { sway: 0.01, fadeNear: 1.6, fadeFar: 3.4, shade: { bottom: 0.8, top: 1.08, from: -0.8, to: 0.8 } });
  const SHRUB_A = new THREE.Color("#4F7F62");
  const SHRUB_B = new THREE.Color("#6C9A72");
  out.push(
    buildInstanced(
      new THREE.IcosahedronGeometry(1, 0),
      shrubMat,
      world.shrubs,
      (s, _i, d, c) => {
        d.position.set(s.x, s.y + s.scale * 0.45, s.z);
        d.rotation.set(0, s.spin, 0);
        d.scale.set(s.scale, s.scale * 0.8, s.scale);
        c.copy(SHRUB_A).lerp(SHRUB_B, s.tint);
      },
      { castShadow: true },
    ),
  );
  return out;
}

// ---------- 비탈의 숲 ----------

interface TreePart {
  tree: TreeSpec;
  local: [number, number, number];
  scale: [number, number, number];
  color: THREE.Color;
  spin: number;
}

function buildTrees(world: SummitWorld): THREE.Object3D[] {
  const PINE_DARK = new THREE.Color("#3F6C55");
  const PINE_LIGHT = new THREE.Color("#5A8D6A");
  const CONIFER_DARK = new THREE.Color("#365E4E");
  const CONIFER_LIGHT = new THREE.Color("#4F7C62");
  const LEAF = ["#5E8F67", "#6FA074", "#55866A"].map((c) => new THREE.Color(c));
  const TRUNK = new THREE.Color("#7A6450");
  const TRUNK_PINE = new THREE.Color("#8E6450");

  const trunks: TreePart[] = [];
  const blobs: TreePart[] = [];
  const cones: TreePart[] = [];
  for (const tree of world.trees) {
    const spin = tree.heading * 3.1;
    // 먼 비탈의 큰 나무는 윤곽만 보이므로 줄기를 그리지 않는다.
    const far = tree.type !== 0 && tree.scale > 1.5;
    if (tree.type === 0) {
      trunks.push({ tree, local: [0, 0, 0], scale: [0.2, 4.8, 0.2], color: TRUNK_PINE, spin: 0 });
      const c = PINE_DARK.clone().lerp(PINE_LIGHT, tree.tint);
      const c2 = PINE_DARK.clone().lerp(PINE_LIGHT, Math.min(1, tree.tint + 0.3));
      blobs.push({ tree, local: [0, 4.6, 0], scale: [2.0, 0.62, 2.0], color: c, spin });
      blobs.push({ tree, local: [0.5, 5.4, 0.2], scale: [1.45, 0.56, 1.45], color: c2, spin: spin + 1 });
      blobs.push({ tree, local: [-0.25, 6.1, -0.1], scale: [1.0, 0.5, 1.0], color: c, spin: spin + 2 });
    } else if (tree.type === 1) {
      if (!far) trunks.push({ tree, local: [0, 0, 0], scale: [0.16, 1.2, 0.16], color: TRUNK, spin: 0 });
      const c = CONIFER_DARK.clone().lerp(CONIFER_LIGHT, tree.tint);
      cones.push({ tree, local: [0, 0.85, 0], scale: [1.5, 2.5, 1.5], color: c, spin });
      cones.push({ tree, local: [0, 2.35, 0], scale: [1.05, 2.1, 1.05], color: c, spin: spin + 0.5 });
    } else {
      if (!far) trunks.push({ tree, local: [0, 0, 0], scale: [0.2, 2.0, 0.2], color: TRUNK, spin: 0 });
      const c = LEAF[Math.floor(tree.tint * LEAF.length) % LEAF.length];
      blobs.push({ tree, local: [0, 2.75, 0], scale: [1.65, 1.45, 1.65], color: c, spin });
      if (!far) blobs.push({ tree, local: [0.7, 2.2, 0.3], scale: [1.05, 0.95, 1.05], color: LEAF[(Math.floor(tree.tint * LEAF.length) + 1) % LEAF.length], spin: spin + 1 });
    }
  }

  const place = (part: TreePart, _i: number, d: THREE.Object3D, color: THREE.Color) => {
    const t = part.tree;
    const sin = Math.sin(t.heading);
    const cos = Math.cos(t.heading);
    const lx = part.local[0] * t.scale;
    const lz = part.local[2] * t.scale;
    // 격자와 실제 비탈의 높이 차이로 뿌리가 뜨지 않게 조금 묻는다.
    d.position.set(t.x + lx * cos + lz * sin, t.y - 0.5 + part.local[1] * t.scale, t.z - lx * sin + lz * cos);
    d.rotation.set(0, t.heading + part.spin, 0);
    d.scale.set(part.scale[0] * t.scale, part.scale[1] * t.scale, part.scale[2] * t.scale);
    color.copy(part.color);
  };

  const trunkGeo = new THREE.CylinderGeometry(0.62, 1, 1, 6, 1, true);
  trunkGeo.translate(0, 0.5, 0);
  const blobGeo = new THREE.IcosahedronGeometry(1, 0);
  const coneGeo = new THREE.ConeGeometry(1, 1, 6, 1, true);
  coneGeo.translate(0, 0.5, 0);
  const trunkMat = new THREE.MeshLambertMaterial({ flatShading: true });
  const blobMat = new THREE.MeshLambertMaterial({ flatShading: true });
  const coneMat = new THREE.MeshLambertMaterial({ flatShading: true, side: THREE.DoubleSide });
  // 카메라는 벽을 피하지 못하므로, 가까이 온 나무는 점점이 비쳐 보이게 한다.
  enhanceFoliage(trunkMat, { fadeNear: 4.5, fadeFar: 7 });
  enhanceFoliage(blobMat, { sway: 0.025, fadeNear: 4.5, fadeFar: 7, shade: { bottom: 0.74, top: 1.1, from: -0.85, to: 0.9 } });
  enhanceFoliage(coneMat, { sway: 0.015, fadeNear: 4.5, fadeFar: 7, shade: { bottom: 0.8, top: 1.08, from: 0.05, to: 1 } });
  return [
    buildInstanced(trunkGeo, trunkMat, trunks, place),
    buildInstanced(blobGeo, blobMat, blobs, place),
    buildInstanced(coneGeo, coneMat, cones, place),
  ];
}

// ---------- 팔각정 ----------

function tinted(geometry: THREE.BufferGeometry, hex: string, y: number, turn = 0): THREE.BufferGeometry {
  const c = new THREE.Color(hex);
  const n = geometry.getAttribute("position").count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  if (turn) geometry.rotateY(turn);
  geometry.translate(0, y, 0);
  return geometry;
}

function buildPavilion(): THREE.Object3D[] {
  // 광장 북서쪽의 여덟 모 정자. 붉은 기둥, 푸른 단청 띠, 두 겹의 기와지붕.
  const T8 = Math.PI / 8;
  const RED = "#A8483F";
  const GREEN = "#3F7F72";
  const TILE = "#4A546A";
  const parts: THREE.BufferGeometry[] = [
    tinted(new THREE.CylinderGeometry(4.0, 4.2, 0.5, 8), "#8E94A4", 0.25, T8),
    tinted(new THREE.CylinderGeometry(3.7, 3.7, 0.12, 8), "#9A8F84", 0.56, T8),
    tinted(new THREE.CylinderGeometry(3.45, 3.45, 0.34, 8), GREEN, 3.29, T8),
    tinted(new THREE.CylinderGeometry(2.3, 4.9, 1.05, 8), TILE, 3.98, T8),
    tinted(new THREE.CylinderGeometry(2.1, 2.1, 0.75, 8), RED, 4.88, T8),
    tinted(new THREE.CylinderGeometry(2.25, 2.25, 0.2, 8), GREEN, 5.35, T8),
    tinted(new THREE.CylinderGeometry(0.2, 3.4, 1.5, 8), TILE, 6.2, T8),
    tinted(new THREE.CylinderGeometry(0.1, 0.2, 0.55, 6), "#C9B37A", 7.2),
  ];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const column = tinted(new THREE.CylinderGeometry(0.15, 0.15, 2.52, 6), RED, 1.86);
    column.translate(Math.sin(a) * 3.2, 0, Math.cos(a) * 3.2);
    parts.push(column);
  }
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  enhanceFoliage(material, { fadeNear: 4, fadeFar: 7 });
  const mesh = new THREE.Mesh(mergeGeometries(parts), material);
  for (const p of parts) p.dispose();
  mesh.position.set(PAVILION.x, PAVILION.y - 0.1, PAVILION.z);

  // 처마 밑에 켜 둔 등.
  const WARM = new THREE.Color("#FFD9A0");
  const lanterns: LightPoint[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    lanterns.push({ x: PAVILION.x + Math.sin(a) * 2.2, y: PAVILION.y + 2.9, z: PAVILION.z + Math.cos(a) * 2.2, size: 1.1, color: WARM, power: 0.6 });
  }
  return [mesh, buildLightPoints(lanterns, { soft: 0, seed: 9 })];
}

// ---------- 벤치와 망원경 ----------

function Bench({ pose }: { pose: Pose }) {
  return (
    <group position={[pose.x, pose.y, pose.z]} rotation={[0, pose.heading, 0]}>
      <mesh position={[0, BENCH_SEAT - 0.035, 0.02]} castShadow receiveShadow>
        <boxGeometry args={[1.8, 0.07, 0.5]} />
        <meshLambertMaterial color={WOOD} flatShading />
      </mesh>
      <mesh position={[0, 0.84, -0.25]} rotation={[-0.14, 0, 0]} castShadow>
        <boxGeometry args={[1.8, 0.4, 0.06]} />
        <meshLambertMaterial color={WOOD} flatShading />
      </mesh>
      {[-0.78, 0.78].map((x) => (
        <group key={x}>
          <mesh position={[x, 0.21, 0.02]} castShadow>
            <boxGeometry args={[0.07, 0.42, 0.44]} />
            <meshLambertMaterial color={WOOD_DARK} flatShading />
          </mesh>
          <mesh position={[x, 0.52, -0.25]} rotation={[-0.14, 0, 0]} castShadow>
            <boxGeometry args={[0.06, 1.04, 0.06]} />
            <meshLambertMaterial color={WOOD_DARK} flatShading />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** 난간에 놓인 망원경. 남산 너머의 서울을 바라보는 자리다. */
function Binoculars() {
  return (
    <group position={[BINOCULARS.x, 0, BINOCULARS.z]}>
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.2, 0.24, 0.06, 8]} />
        <meshLambertMaterial color="#59627A" flatShading />
      </mesh>
      <mesh position={[0, 0.58, 0]} castShadow>
        <cylinderGeometry args={[0.055, 0.075, 1.1, 6]} />
        <meshLambertMaterial color="#59627A" flatShading />
      </mesh>
      {/* 머리는 도시 쪽(남쪽)을 향해 살짝 내려다본다. */}
      <group position={[0, 1.28, 0]} rotation={[0.2, 0, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.34, 0.3, 0.46]} />
          <meshLambertMaterial color="#B4BED2" flatShading />
        </mesh>
        {[-0.09, 0.09].map((x) => (
          <group key={x}>
            <mesh position={[x, 0.02, 0.27]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.075, 0.075, 0.1, 8]} />
              <meshLambertMaterial color="#39425A" flatShading />
            </mesh>
            <mesh position={[x, 0.02, -0.26]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.05, 0.05, 0.08, 8]} />
              <meshLambertMaterial color="#39425A" flatShading />
            </mesh>
          </group>
        ))}
        <mesh position={[0, -0.2, 0]}>
          <boxGeometry args={[0.1, 0.12, 0.1]} />
          <meshLambertMaterial color="#59627A" flatShading />
        </mesh>
      </group>
    </group>
  );
}

// ---------- 빛 ----------

/**
 * 캐릭터 곁을 따라다니는 은은한 빛.
 * 밤에도 캐릭터와 옷 색이 또렷하게 보이도록, 카메라 쪽에서 살짝 비춘다.
 */
function PlayerFill() {
  const ref = useRef<THREE.PointLight>(null);
  useFrame(() => {
    const l = ref.current;
    if (!l) return;
    l.position.set(live.playerX + Math.sin(live.cameraYaw) * 1.7, live.playerY + 2.5, live.playerZ + Math.cos(live.cameraYaw) * 1.7);
  });
  return <pointLight ref={ref} color="#D5DEFF" intensity={7} distance={9} decay={2} />;
}

export function Plaza({ world }: { world: SummitWorld }) {
  const parts = useMemo(() => [...buildFixtures(world), ...buildTrees(world), ...buildPavilion()], [world]);

  useEffect(() => () => parts.forEach(disposeObject), [parts]);

  useFrame((_, dt) => {
    swayClock.value += dt;
  });

  return (
    <group>
      <Ground world={world} />
      {parts.map((p, i) => (
        <primitive key={i} object={p} />
      ))}
      {world.benches.map((b, i) => (
        <Bench key={i} pose={b} />
      ))}
      <Binoculars />
      {world.lamps
        .filter((l) => l.lit)
        .map((l) => (
          <pointLight
            key={`${l.x}:${l.z}`}
            position={[l.x + Math.sin(l.heading) * 1.1, 3.75, l.z + Math.cos(l.heading) * 1.1]}
            color={LAMP_WARM}
            intensity={30}
            distance={18}
            decay={2}
          />
        ))}
      {/* 야경을 보는 난간 앞을 밝히는 낮은 조명. */}
      <pointLight position={[-7.5, 1.9, RAIL_Z - 2.2]} color="#FFD9B0" intensity={9} distance={11} decay={2} />
      <PlayerFill />
    </group>
  );
}
