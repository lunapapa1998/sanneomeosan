"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { buildInstanced, enhanceFoliage, swayClock } from "@/game/core/instancing";
import { mulberry32, smoothstep, valueNoise2 } from "@/game/core/math";
import { faceted, paint } from "@/game/core/shapes";
import { live } from "@/game/core/store";
import {
  benchGeometry,
  binocularsGeometry,
  footRailGeometry,
  handrailGeometry,
  LAMP_HEAD,
  lampGeometry,
  planterGeometry,
  railPostGeometry,
} from "./furniture";
import { buildLightPoints, disposeObject, type LightPoint } from "./glow";
import { buildPavilion } from "./pavilion";
import { pavingGeometry } from "./paving";
import {
  BINOCULARS,
  CITY_Y,
  FLOOR,
  FLOOR_CENTER,
  HEART,
  POST_GAP,
  RAIL_TOP,
  RAIL_Z,
  floorRadius,
  groundAt,
  type SummitWorld,
  type TreeSpec,
} from "./world";

/**
 * 걸어 다니는 광장과 그 둘레: 바닥, 화단, 난간, 가로등, 벤치, 망원경, 팔각정, 비탈의 숲.
 * 밤이라 색은 낮의 색으로 정해 두고, 달빛과 가로등이 어둡게 물들이도록 둔다.
 * 18차 보완(실제 조형 개선): 시설물의 모양은 furniture.ts(가로등·난간·벤치·망원경·화단), paving.ts(바닥 돌), pavilion.ts(팔각정)에서 빚는다.
 * 나무와 덤불은 이 파일의 예전 코드 그대로다(숲은 공통 도구로 따로 바꾼다).
 */

const STEEL = "#8E97AC";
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

function Ground({ world }: { world: SummitWorld }) {
  const terrain = useMemo(() => buildTerrain(), []);
  // 18차 보완: 1.7m 네모 판 대신, 모서리를 깎은 사고석을 어긋나게 깔고 밝은 테두리 돌을 둘렀다(paving.ts).
  const pavers = useMemo(() => pavingGeometry(world.planters), [world]);
  // 화단: 통짜 상자 대신 돌을 이어 쌓은 몸통과 갓돌, 흙(furniture.ts). 윗면 높이는 그대로 0.5다.
  const planters = useMemo(() => planterGeometry(world.planters), [world]);
  useEffect(
    () => () => {
      terrain.dispose();
      pavers.dispose();
      planters.dispose();
    },
    [terrain, pavers, planters],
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
      <mesh geometry={planters} castShadow receiveShadow>
        <meshLambertMaterial vertexColors flatShading />
      </mesh>
    </group>
  );
}

// ---------- 난간, 가로등, 화단의 덤불 ----------

function buildFixtures(world: SummitWorld): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  // 시설물의 색은 도형의 꼭짓점에 칠해 두었다(furniture.ts). 재질은 흰 바탕에 그 색을 곱한다.
  const metal = faceted();

  // --- 난간: 바닥 판·목 띠·갓이 있는 기둥, 둥근 살, 두 겹의 손잡이, 아래 가로대 ---
  // 하트 틀 양옆의 기둥은 하트 틀이 더 키 큰 기둥으로 그린다(Locks.tsx). 같은 자리에 둘을 겹쳐 그리지 않는다.
  const posts = world.railPosts.filter((x) => Math.abs(Math.abs(x - HEART.x) - POST_GAP) > 0.05);
  out.push(buildInstanced(railPostGeometry(RAIL_TOP + 0.03, 0.11), metal, posts, (x, _i, d) => d.position.set(x, 0, RAIL_Z), { castShadow: true }));

  // 살: 예전과 같은 자리와 높이(아래 가로대에서 손잡이 밑까지). 네모 각재 대신 둥근 쇠막대라 자물쇠가 걸린 모습이 자연스럽다.
  const barLength = RAIL_TOP - 0.16;
  const bar = new THREE.CylinderGeometry(0.0115, 0.0115, barLength, 6, 1, true);
  bar.translate(0, 0.12 + barLength / 2, 0);
  out.push(buildInstanced(paint(bar, (_p, n) => 0.9 + 0.08 * Math.max(0, -n.z), STEEL), metal, world.railBars, (x, _i, d) => d.position.set(x, 0, RAIL_Z)));

  // 손잡이(하트 틀 자리에서 끊긴다)와 아래 가로대.
  const handrails = world.railSpans.map(([a, b]) => ({ x: (a + b) / 2, length: b - a + 0.1 }));
  out.push(
    buildInstanced(
      handrailGeometry(),
      metal,
      handrails,
      (r, _i, d) => {
        d.position.set(r.x, RAIL_TOP, RAIL_Z);
        d.scale.set(r.length, 1, 1);
      },
      { castShadow: true },
    ),
  );
  out.push(
    buildInstanced(footRailGeometry(), metal, [FLOOR.maxX - FLOOR.minX], (length, _i, d) => {
      d.position.set((FLOOR.minX + FLOOR.maxX) / 2, 0.12, RAIL_Z);
      d.scale.set(length, 1, 1);
    }),
  );
  // 손잡이 아래의 간접등. 난간의 윤곽을 밤에도 읽히게 하고, 걸린 자물쇠를 은은하게 드러낸다.
  out.push(
    buildInstanced(new THREE.BoxGeometry(1, 0.022, 0.03), new THREE.MeshBasicMaterial({ color: "#F2C98E" }), world.railSpans, ([a, b], _i, d) => {
      d.position.set((a + b) / 2, RAIL_TOP - 0.06, RAIL_Z - 0.06);
      d.scale.set(b - a - 0.1, 1, 1);
    }),
  );

  // --- 가로등: 화단에 서 있어 걸음을 막지 않는다. 카메라 앞을 가릴 때는 비쳐 보이게 한다 ---
  // 18차 보완: 기둥 하나와 상자 등에서, 팔각 받침과 놋쇠 띠·가늘어지는 기둥·굽은 팔·매달린 등롱(지붕, 살, 유리)으로 바꿨다.
  // 등이 달린 자리와 높이(LAMP_HEAD)는 예전 등의 가운데와 같아 빛무리·조명의 자리가 그대로다.
  const lamp = lampGeometry();
  const poleMat = faceted();
  // 유리는 스스로 빛난다. 아래쪽 유리가 조금 더 밝다(불빛이 아래로 떨어진다).
  const headMat = new THREE.MeshLambertMaterial({ color: "#FFF0CC", emissive: "#FFD9A0", emissiveIntensity: 1.0, vertexColors: true, flatShading: true });
  enhanceFoliage(poleMat, { fadeNear: 2.5, fadeFar: 4.5 });
  enhanceFoliage(headMat, { fadeNear: 2.5, fadeFar: 4.5 });
  const lampPlace = (l: SummitWorld["lamps"][number], _i: number, d: THREE.Object3D) => {
    d.position.set(l.x, 0.45, l.z);
    d.rotation.set(0, l.heading, 0);
  };
  out.push(buildInstanced(lamp.frame, poleMat, world.lamps, lampPlace, { castShadow: true }));
  out.push(buildInstanced(lamp.glass, headMat, world.lamps, lampPlace));

  // 등 둘레에 번지는 빛무리.
  const HALO = new THREE.Color("#FFD9A0");
  const halos: LightPoint[] = world.lamps.map((l) => ({
    x: l.x + Math.sin(l.heading) * LAMP_HEAD.z,
    y: 0.45 + LAMP_HEAD.y,
    z: l.z + Math.cos(l.heading) * LAMP_HEAD.z,
    size: 1.05,
    color: HALO,
    power: 0.42,
  }));
  out.push(buildLightPoints(halos, { soft: 0, seed: 2 }));

  // 실제 조명을 켜지 않는 가로등 아래에는 바닥에 빛 웅덩이만 그려 둔다.
  // 18차 보완: 가운데 한 점에서 가장자리까지 곧게 줄던 빛을, 동심원 네 겹으로 나눠 가운데가 넓게 밝고 가장자리로 부드럽게 스러지게 했다.
  const pool = new THREE.RingGeometry(0, 3.3, 24, 5);
  pool.rotateX(-Math.PI / 2);
  {
    const p = pool.getAttribute("position");
    const colors = new Float32Array(p.count * 3);
    const warm = new THREE.Color(LAMP_WARM);
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getX(i), p.getZ(i)) / 3.3;
      const k = 0.27 * Math.pow(1 - smoothstep(0, 1, r), 1.6);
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

// ---------- 벤치와 망원경 ----------

/**
 * 18차 보완: 벤치는 살을 나눈 좌판·등받이와 무쇠 옆틀·팔걸이로, 망원경은 볼트로 고정한 받침·기둥·두 갈래 받침대·쌍안 경통으로 바꿨다(furniture.ts).
 * 좌판의 높이와 자리, 충돌·앉는 자리는 그대로다. 두 벤치는 한 번에 그린다.
 */
function buildSeating(world: SummitWorld): THREE.Object3D[] {
  const material = faceted();
  const benches = buildInstanced(
    benchGeometry(),
    material,
    world.benches,
    (b, _i, d) => {
      d.position.set(b.x, b.y, b.z);
      d.rotation.set(0, b.heading, 0);
    },
    { castShadow: true, receiveShadow: true },
  );
  const binoculars = new THREE.Mesh(binocularsGeometry(), faceted());
  binoculars.position.set(BINOCULARS.x, 0, BINOCULARS.z);
  binoculars.castShadow = true;
  return [benches, binoculars];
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
  const parts = useMemo(() => [...buildFixtures(world), ...buildTrees(world), ...buildPavilion(), ...buildSeating(world)], [world]);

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
