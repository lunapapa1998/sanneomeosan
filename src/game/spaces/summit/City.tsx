"use client";

import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { bakeFaceColors, buildInstanced } from "@/game/core/instancing";
import { lerp, mulberry32, smoothstep, valueNoise2 } from "@/game/core/math";
import { buildLightPoints, disposeObject, nightClock, pointFloor, pointScale, type LightPoint } from "./glow";
import { CITY_Y, MOON_DIR } from "./world";

/**
 * 걸어서 닿지 않는 밤 풍경: 발아래의 도시와 강, 먼 산, 달과 별.
 * 안개 효과를 끄고 색을 직접 칠해서, 어두워도 윤곽이 읽히게 한다.
 * 불빛은 모두 3D 위치를 가진 빛점이며, 실제 서울의 지도를 옮긴 것이 아니라 분위기를 그린 것이다.
 */

const HORIZON = "#3A4A78";
const RIVER_HALF = 40;
// 산 남쪽을 감싸며 흐르는 강의 중심선 (x, z).
const RIVER: [number, number][] = [
  [-780, 105],
  [-470, 150],
  [-260, 190],
  [-90, 212],
  [70, 218],
  [230, 196],
  [420, 160],
  [780, 110],
];

const WARM = ["#FFA94D", "#FFBC66", "#FFCE8A", "#FF9A3D"].map((c) => new THREE.Color(c));
const COOL = ["#CFE0FF", "#E8F0FF", "#BCD3FF"].map((c) => new THREE.Color(c));
const ACCENT = ["#FF6F61", "#7BE0B0", "#6FA8FF", "#F58BD0", "#FFE066"].map((c) => new THREE.Color(c));
const RED = new THREE.Color("#FF5A4A");

function buildCity(): THREE.Object3D[] {
  const rng = mulberry32(88);
  const out: THREE.Object3D[] = [];
  const pickFrom = (list: THREE.Color[]) => list[Math.floor(rng() * list.length) % list.length];
  const basic = (opts: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, ...opts });

  // ---------- 강 ----------
  const curve = new THREE.CatmullRomCurve3(
    RIVER.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    "centripetal",
  );
  const river = curve.getSpacedPoints(64);
  const riverDistance = (x: number, z: number): number => {
    let best = Infinity;
    for (let i = 0; i + 1 < river.length; i++) {
      const a = river[i];
      const b = river[i + 1];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      let t = ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t));
      if (d < best) best = d;
    }
    return best;
  };
  {
    const EDGE = new THREE.Color("#25345A");
    const MID = new THREE.Color("#33466F");
    const pos: number[] = [];
    const col: number[] = [];
    const row = (i: number) => {
      const p = river[i];
      const a = river[Math.max(0, i - 1)];
      const b = river[Math.min(river.length - 1, i + 1)];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = -(b.z - a.z) / len;
      const nz = (b.x - a.x) / len;
      return [
        [p.x + nx * RIVER_HALF, p.z + nz * RIVER_HALF],
        [p.x, p.z],
        [p.x - nx * RIVER_HALF, p.z - nz * RIVER_HALF],
      ];
    };
    const push = (p: number[], c: THREE.Color) => {
      pos.push(p[0], CITY_Y + 0.25, p[1]);
      col.push(c.r, c.g, c.b);
    };
    for (let i = 0; i + 1 < river.length; i++) {
      const r0 = row(i);
      const r1 = row(i + 1);
      for (let side = 0; side < 2; side++) {
        const c0 = side === 0 ? EDGE : MID;
        const c1 = side === 0 ? MID : EDGE;
        push(r0[side], c0);
        push(r1[side], c0);
        push(r0[side + 1], c1);
        push(r0[side + 1], c1);
        push(r1[side], c0);
        push(r1[side + 1], c1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    out.push(new THREE.Mesh(g, basic({ side: THREE.DoubleSide })));
  }

  // ---------- 땅: 가까운 곳은 어둡고, 지평선으로 갈수록 도시의 빛에 물든 하늘색으로 옅어진다 ----------
  {
    const RADII = [0, 240, 520, 950];
    const TONES = ["#121A30", "#161F38", "#243154", HORIZON].map((c) => new THREE.Color(c));
    const SEG = 40;
    const pos: number[] = [];
    const col: number[] = [];
    const put = (r: number, a: number, c: THREE.Color) => {
      pos.push(Math.sin(a) * r, CITY_Y, Math.cos(a) * r);
      col.push(c.r, c.g, c.b);
    };
    for (let k = 0; k + 1 < RADII.length; k++) {
      for (let i = 0; i < SEG; i++) {
        const a0 = (i / SEG) * Math.PI * 2;
        const a1 = ((i + 1) / SEG) * Math.PI * 2;
        put(RADII[k], a0, TONES[k]);
        put(RADII[k + 1], a0, TONES[k + 1]);
        put(RADII[k + 1], a1, TONES[k + 1]);
        if (k > 0) {
          put(RADII[k], a0, TONES[k]);
          put(RADII[k + 1], a1, TONES[k + 1]);
          put(RADII[k], a1, TONES[k]);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    out.push(new THREE.Mesh(g, basic({ side: THREE.DoubleSide })));
  }

  // ---------- 먼 산 ----------
  {
    const cone = new THREE.ConeGeometry(1, 1, 7, 2);
    cone.translate(0, 0.5, 0);
    const LOW = new THREE.Color("#34446F");
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2 + rng() * 0.25;
      const dist = lerp(640, 800, rng());
      const TOP = new THREE.Color(rng() > 0.5 ? "#222E52" : "#283560");
      const g = bakeFaceColors(cone.clone(), (c, n, o) => {
        o.copy(LOW).lerp(TOP, smoothstep(0.02, 0.6, c.y));
        o.multiplyScalar(0.96 + Math.max(0, n.x * MOON_DIR[0] + n.z * MOON_DIR[2]) * 0.1);
      });
      const m = new THREE.Mesh(g, basic());
      m.position.set(Math.sin(angle) * dist, CITY_Y - 2, Math.cos(angle) * dist);
      m.scale.set(lerp(150, 260, rng()), lerp(38, 78, rng()), lerp(120, 200, rng()));
      m.rotation.y = rng() * Math.PI;
      out.push(m);
    }
    cone.dispose();
  }

  const lights: LightPoint[] = [];
  const sizeAt = (r: number) => (0.6 + r * 0.0021) * lerp(0.75, 1.35, rng());

  // ---------- 건물: 어두운 윤곽과 불 켜진 창 ----------
  interface Building {
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
    spin: number;
    r: number;
  }
  const buildings: Building[] = [];
  // 높은 건물이 모인 곳들. 강 건너, 강 서쪽 아래, 동쪽, 산 북쪽의 도심.
  const CLUSTERS = [
    { x: 60, z: 345, r: 85 },
    { x: -255, z: 300, r: 70 },
    { x: 300, z: 310, r: 60 },
    { x: -40, z: -240, r: 90 },
    { x: 240, z: -110, r: 70 },
  ];
  for (let i = 0; i < 520 && buildings.length < 240; i++) {
    let x: number;
    let z: number;
    let tall = false;
    if (rng() < 0.36) {
      const c = CLUSTERS[Math.floor(rng() * CLUSTERS.length) % CLUSTERS.length];
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * c.r;
      x = c.x + Math.sin(a) * d;
      z = c.z + Math.cos(a) * d;
      tall = rng() < 0.8;
    } else {
      // 난간에서 보이는 남쪽에 더 많이 세운다.
      const a = (rng() - 0.5) * Math.PI * 2 * (rng() < 0.65 ? 0.5 : 1);
      const d = lerp(110, 640, Math.pow(rng(), 0.75));
      x = Math.sin(a) * d;
      z = Math.cos(a) * d;
      tall = rng() < 0.08;
    }
    const w = lerp(8, 18, rng());
    const d = lerp(8, 16, rng());
    const h = tall ? lerp(28, 64, rng()) : lerp(6, 24, rng());
    const r = Math.hypot(x, z);
    if (r < 108 || riverDistance(x, z) < RIVER_HALF + 12) continue;
    buildings.push({ x, z, w, d, h, r, spin: Math.atan2(x, z) + (rng() - 0.5) * 0.5 });
  }
  {
    const box = bakeFaceColors(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), (_c, n, o) => {
      o.setScalar(n.y > 0.5 ? 1.25 : 1 + Math.max(0, n.x * MOON_DIR[0] + n.z * MOON_DIR[2]) * 0.2);
    });
    const NEAR = new THREE.Color("#1B2542");
    const HAZE = new THREE.Color("#2F3F69");
    out.push(
      buildInstanced(box, basic(), buildings, (b, _i, d, c) => {
        d.position.set(b.x, CITY_Y, b.z);
        d.rotation.set(0, b.spin, 0);
        d.scale.set(b.w, b.h, b.d);
        c.copy(NEAR).lerp(HAZE, smoothstep(140, 700, b.r));
      }),
    );
  }
  for (const b of buildings) {
    if (b.r > 560) continue;
    // 산을 바라보는 면에 창을 줄 맞춰 켠다.
    const sin = Math.sin(b.spin);
    const cos = Math.cos(b.spin);
    const count = Math.min(26, Math.max(2, Math.round((b.w * b.h) / 46)));
    const tone = rng() < 0.7 ? WARM : COOL;
    for (let k = 0; k < count; k++) {
      const u = (Math.round((rng() - 0.5) * (b.w - 2.2) / 2.2) * 2.2);
      const v = 1.6 + Math.floor(rng() * Math.max(1, (b.h - 2.4) / 2.6)) * 2.6;
      const lz = -b.d / 2 - 0.4;
      lights.push({
        x: b.x + u * cos + lz * sin,
        y: CITY_Y + v,
        z: b.z - u * sin + lz * cos,
        size: sizeAt(b.r) * 0.95,
        color: pickFrom(tone),
        power: lerp(0.55, 0.95, rng()),
      });
    }
    if (b.h > 40) lights.push({ x: b.x, y: CITY_Y + b.h + 1, z: b.z, size: sizeAt(b.r) * 1.5, color: RED, power: 0.9 });
  }

  // 지평선 위로 솟은 아주 높은 탑 하나. 야경의 왼쪽(남동쪽)에 선다.
  {
    const SPIRE = { x: 262, z: 318, h: 64 };
    const g = new THREE.CylinderGeometry(1.5, 6.5, SPIRE.h, 4, 1);
    g.translate(0, SPIRE.h / 2, 0);
    const base = new THREE.Color("#2A3862");
    const m = new THREE.Mesh(
      bakeFaceColors(g, (_c, n, o) => {
        o.copy(base).multiplyScalar(1 + Math.max(0, n.x * MOON_DIR[0] + n.z * MOON_DIR[2]) * 0.35);
      }),
      basic(),
    );
    m.position.set(SPIRE.x, CITY_Y, SPIRE.z);
    m.rotation.y = Math.atan2(SPIRE.x, SPIRE.z);
    out.push(m);
    const r = Math.hypot(SPIRE.x, SPIRE.z);
    const toward = { x: -SPIRE.x / r, z: -SPIRE.z / r };
    for (let y = 5; y < SPIRE.h - 3; y += 3.4) {
      const half = lerp(6.5, 1.5, y / SPIRE.h) * 0.72;
      for (const side of [-1, 1]) {
        lights.push({
          x: SPIRE.x + toward.x * half + -toward.z * half * side * 0.55,
          y: CITY_Y + y,
          z: SPIRE.z + toward.z * half + toward.x * half * side * 0.55,
          size: 1.05,
          color: COOL[0],
          power: 0.8,
        });
      }
    }
    lights.push({ x: SPIRE.x, y: CITY_Y + SPIRE.h + 1.5, z: SPIRE.z, size: 2.2, color: COOL[1] });
  }

  // ---------- 집과 거리의 불빛: 동네마다 밝기가 달라 덩어리져 보인다 ----------
  for (let i = 0; i < 9000; i++) {
    const a = (rng() - 0.5) * Math.PI * 2 * (rng() < 0.6 ? 0.55 : 1);
    const r = lerp(100, 800, Math.pow(rng(), 1.1));
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    const keep = rng();
    const kind = rng();
    const power = lerp(0.45, 1, rng());
    const lift = rng();
    const density = 0.2 + 0.8 * smoothstep(0.34, 0.66, valueNoise2(x * 0.008 + 5, z * 0.008 + 9, 77));
    if (keep > density) continue;
    if (riverDistance(x, z) < RIVER_HALF + 4) continue;
    lights.push({
      x,
      y: CITY_Y + 0.6 + lift * 2.6,
      z,
      size: sizeAt(r),
      color: kind < 0.68 ? pickFrom(WARM) : kind < 0.93 ? pickFrom(COOL) : pickFrom(ACCENT),
      power,
    });
  }

  // ---------- 큰길과 다리: 산자락에서 뻗어 나가는 불빛의 줄 ----------
  interface Deck {
    x: number;
    z: number;
    yaw: number;
    length: number;
  }
  const decks: Deck[] = [];
  const ROAD = new THREE.Color("#FFB25A");
  const BRIDGE = new THREE.Color("#FFE2B4");
  const AVENUES = [-64, -40, -15, 9, 33, 57, 105, 150, -160, -112];
  AVENUES.forEach((degrees, k) => {
    const a0 = (degrees * Math.PI) / 180;
    let first: [number, number] | null = null;
    let last: [number, number] | null = null;
    for (let r = 114; r < 660; r += 6.5) {
      const a = a0 + Math.sin(r * 0.006 + k * 1.7) * 0.06;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      if (riverDistance(x, z) < RIVER_HALF + 3) {
        if (!first) first = [x, z];
        last = [x, z];
        // 다리 위에는 양쪽 난간을 따라 불이 켜지고, 그 빛이 물에 비친다.
        const px = Math.cos(a) * 2.4;
        const pz = -Math.sin(a) * 2.4;
        for (const side of [-1, 1]) {
          lights.push({ x: x + px * side, y: CITY_Y + 3.6, z: z + pz * side, size: sizeAt(r) * 1.15, color: BRIDGE });
          lights.push({ x: x + px * side, y: CITY_Y + 0.4, z: z + pz * side, size: sizeAt(r) * 1.3, color: BRIDGE, power: 0.28 });
        }
      } else {
        lights.push({ x, y: CITY_Y + 1.4, z, size: sizeAt(r) * 0.9, color: ROAD, power: 0.85 });
      }
    }
    if (first && last) {
      const dx = last[0] - first[0];
      const dz = last[1] - first[1];
      decks.push({ x: (first[0] + last[0]) / 2, z: (first[1] + last[1]) / 2, yaw: Math.atan2(dx, dz), length: Math.hypot(dx, dz) + 16 });
    }
  });
  out.push(
    buildInstanced(new THREE.BoxGeometry(5.6, 1, 1), new THREE.MeshBasicMaterial({ color: "#1A2440", fog: false }), decks, (b, _i, d) => {
      d.position.set(b.x, CITY_Y + 2.6, b.z);
      d.rotation.set(0, b.yaw, 0);
      d.scale.set(1, 1, b.length);
    }),
  );
  // 강을 따라 달리는 강변길.
  const banks = curve.getSpacedPoints(210);
  for (let i = 1; i + 1 < banks.length; i++) {
    const a = banks[i - 1];
    const b = banks[i + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = -(b.z - a.z) / len;
    const nz = (b.x - a.x) / len;
    for (const side of [-1, 1]) {
      const x = banks[i].x + nx * (RIVER_HALF + 6) * side;
      const z = banks[i].z + nz * (RIVER_HALF + 6) * side;
      lights.push({ x, y: CITY_Y + 1.2, z, size: sizeAt(Math.hypot(x, z)) * 0.9, color: ROAD, power: 0.8 });
    }
  }

  out.push(buildLightPoints(lights, { twinkle: 0.22, soft: 0.3, seed: 11 }));
  return out;
}

function buildSky(): THREE.Object3D[] {
  const rng = mulberry32(512);
  const out: THREE.Object3D[] = [];

  // 별: 도시의 빛 때문에 지평선 가까이는 흐리고, 높이 올라갈수록 또렷하다.
  const stars: LightPoint[] = [];
  const STAR_WHITE = new THREE.Color("#DCE6FF");
  const STAR_WARM = new THREE.Color("#FFE9C9");
  const R = 1150;
  for (let i = 0; i < 640; i++) {
    const y = lerp(0.07, 1, rng());
    const a = rng() * Math.PI * 2;
    const flat = Math.sqrt(1 - y * y);
    const bright = rng() < 0.06;
    stars.push({
      x: Math.sin(a) * flat * R,
      y: y * R,
      z: Math.cos(a) * flat * R,
      size: bright ? lerp(5.5, 7.5, rng()) : lerp(2.2, 4.4, rng()),
      color: rng() < 0.8 ? STAR_WHITE : STAR_WARM,
      power: lerp(0.4, 1, rng()) * smoothstep(0.05, 0.36, y),
    });
  }
  out.push(buildLightPoints(stars, { twinkle: 0.4, soft: 0.2, seed: 7 }));

  // 달: 면이 보이는 로우폴리 공. 하늘의 달무리(공통 하늘 셰이더) 한가운데에 놓인다.
  const dir = new THREE.Vector3(...MOON_DIR).normalize();
  const PALE = new THREE.Color("#F6F1DC");
  const SEA = new THREE.Color("#D5D3C8");
  const g = bakeFaceColors(new THREE.IcosahedronGeometry(1, 1), (c, _n, o) => {
    const sea = valueNoise2(c.x * 2.1 + 3, c.y * 2.1 + c.z, 41);
    o.copy(PALE).lerp(SEA, smoothstep(0.52, 0.7, sea));
  });
  const moon = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  moon.position.copy(dir).multiplyScalar(1050);
  moon.scale.setScalar(27);
  out.push(moon);
  return out;
}

export function City({ reducedMotion }: { reducedMotion: boolean }) {
  const parts = useMemo(() => [...buildCity(), ...buildSky()], []);

  useEffect(() => () => parts.forEach(disposeObject), [parts]);

  useFrame(({ clock, size, viewport }) => {
    // 움직임 줄이기 설정이면 불빛이 깜빡이지 않게 시계를 멈춰 둔다.
    if (!reducedMotion) nightClock.value = clock.elapsedTime;
    pointScale.value = size.height * viewport.dpr * 0.5;
    pointFloor.value = 1.6 * viewport.dpr;
  });

  return (
    <group>
      {parts.map((p, i) => (
        <primitive key={i} object={p} />
      ))}
    </group>
  );
}
