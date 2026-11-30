"use client";

import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { bakeFaceColors, buildInstanced } from "@/game/core/instancing";
import { fbm2, lerp, mulberry32, smoothstep, valueNoise2 } from "@/game/core/math";
import { buildLightPoints, disposeObject, nightClock, pointFloor, pointScale, type LightPoint } from "./glow";
import { CITY_Y, FLOOR_CENTER, floorRadius, groundAt, inPhoto, MOON_DIR, PAVILION, PHOTO, TOWER } from "./world";

/**
 * 걸어서 닿지 않는 밤 풍경: 발아래의 도시와 강, 먼 산, 달과 별.
 * 안개 효과를 끄고 색을 직접 칠해서, 어두워도 윤곽이 읽히게 한다.
 * 불빛은 모두 3D 위치를 가진 빛점이며, 실제 서울의 지도를 옮긴 것이 아니라 분위기를 그린 것이다.
 *
 * 난간 너머 정면은 실제 서울 야경 사진(Backdrop)이 차지한다. 그 범위(inPhoto) 안에는 그린 풍경을 놓지 않고,
 * 사진에 담기지 않은 옆과 뒤쪽에만 남긴다. 색은 사진의 밤하늘에 맞춰 낮췄다.
 */

const HORIZON = "#31343D";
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

// 18차 보완: 불빛의 색을 기획자의 야경 사진에 맞췄다. 사진의 도시는 주황빛 나트륨등과 하얀 LED 등이 섞여 있고,
// 차가운 푸른빛과 원색 간판은 드물다. 그래서 따뜻한 색과 하얀색의 비중을 늘리고 원색은 줄였다.
const WARM = ["#FFA94D", "#FFBC66", "#FFCE8A", "#FF9A3D", "#FFB45A", "#FFC478"].map((c) => new THREE.Color(c));
const WHITE = ["#FFF1DA", "#F6F0E4", "#FFE6C4"].map((c) => new THREE.Color(c));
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
    const EDGE = new THREE.Color("#161A26");
    const MID = new THREE.Color("#202634");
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
      if (inPhoto(river[i].x, river[i].z, 0.1) || inPhoto(river[i + 1].x, river[i + 1].z, 0.1)) continue;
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
    const TONES = ["#08090E", "#0B0C12", "#16181F", HORIZON].map((c) => new THREE.Color(c));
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
        // 사진이 차지하는 방향은 비워 둔다(사진 앞을 땅이 가리지 않게).
        if (inPhoto(Math.sin((a0 + a1) / 2) * 400, Math.cos((a0 + a1) / 2) * 400, -0.06)) continue;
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

  // ---------- 먼 산줄기 ----------
  // 18차 보완: 예전에는 원뿔 열여섯 개였고, 사진 옆에서 각진 피라미드처럼 보였다. 이제 굽이치는 능선 두 겹이 도시를 두른다.
  // 먼 능선은 도시의 빛에 물들어 옅고 높으며, 앞의 능선은 낮고 짙다. 겹겹이 멀어지는 깊이가 생긴다.
  // 둘레를 따라 잡음을 원으로 훑어 이음매 없이 한 바퀴를 잇는다. 사진이 차지하는 방향에는 놓지 않는다.
  {
    const SEG = 132;
    const ridges = [
      // 발치의 색은 그 거리의 땅 색(지평선으로 갈수록 옅어진다)과 같게 해서 땅과 산 사이에 금이 생기지 않게 한다.
      { r: 960, lo: 34, hi: 96, seed: 57, foot: "#31343D", top: "#1C1F28" },
      { r: 840, lo: 12, hi: 52, seed: 31, foot: "#2A2D36", top: "#13151C" },
    ];
    const pos: number[] = [];
    const col: number[] = [];
    const put = (x: number, y: number, z: number, c: THREE.Color) => {
      pos.push(x, y, z);
      col.push(c.r, c.g, c.b);
    };
    for (const ridge of ridges) {
      const foot = new THREE.Color(ridge.foot);
      const top = new THREE.Color(ridge.top);
      const shoulder = foot.clone().lerp(top, 0.55);
      const height = (a: number) => {
        const n = fbm2(Math.sin(a) * 3.1 + ridge.seed, Math.cos(a) * 3.1, ridge.seed, 4);
        // 사진의 가장자리(하늘로 스며드는 띠)에 다가가면 능선이 지평선으로 낮아진다.
        // 능선이 사진 뒤에서 뚝 끊기면, 반쯤 비치는 사진 너머로 세로로 잘린 산이 보였다.
        const x = Math.sin(a) * ridge.r;
        const z = Math.cos(a) * ridge.r;
        const gap = z > 0 ? Math.abs(Math.atan2(x - PHOTO.x, z)) - PHOTO.span / 2 : Math.PI;
        return lerp(ridge.lo, ridge.hi, smoothstep(-0.45, 0.5, n)) * smoothstep(-0.06, 0.3, gap);
      };
      for (let i = 0; i < SEG; i++) {
        const a0 = (i / SEG) * Math.PI * 2;
        const a1 = ((i + 1) / SEG) * Math.PI * 2;
        if (inPhoto(Math.sin((a0 + a1) / 2) * 400, Math.cos((a0 + a1) / 2) * 400, -0.08)) continue;
        const h0 = height(a0);
        const h1 = height(a1);
        // 발치 → 어깨 → 능선의 두 단. 어깨를 조금 앞으로 내밀어 산이 둥글게 솟는다.
        // k 는 반지름의 배율, lift 는 그 자리의 능선 높이에 대한 비율.
        const ring = [
          { k: 1.0, lift: 0, c: foot },
          { k: 0.985, lift: 0.55, c: shoulder },
          { k: 1.0, lift: 1, c: top },
        ];
        for (let s = 0; s + 1 < ring.length; s++) {
          const lo = ring[s];
          const hi = ring[s + 1];
          const y = (q: { lift: number }, h: number) => CITY_Y - 2 + h * q.lift;
          const p = (q: { k: number }, a: number) => [Math.sin(a) * ridge.r * q.k, Math.cos(a) * ridge.r * q.k];
          const [ax, az] = p(lo, a0);
          const [bx, bz] = p(lo, a1);
          const [cx, cz] = p(hi, a0);
          const [dx, dz] = p(hi, a1);
          put(ax, y(lo, h0), az, lo.c);
          put(cx, y(hi, h0), cz, hi.c);
          put(bx, y(lo, h1), bz, lo.c);
          put(bx, y(lo, h1), bz, lo.c);
          put(cx, y(hi, h0), cz, hi.c);
          put(dx, y(hi, h1), dz, hi.c);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    out.push(new THREE.Mesh(g, basic({ side: THREE.DoubleSide })));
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
    // 18차 보완: 사진의 좌우 끝이 하늘로 스며드는 띠(약 9도)에도 건물을 세우지 않는다. 예전에는 흐려지는 사진 앞에
    // 까만 상자가 서서 사진과 그린 풍경의 경계가 도드라졌다. 그 띠에는 불빛(가산 혼합)만 두어 사진과 섞이게 한다.
    if (r < 108 || riverDistance(x, z) < RIVER_HALF + 12 || inPhoto(x, z, 0.16)) continue;
    buildings.push({ x, z, w, d, h, r, spin: Math.atan2(x, z) + (rng() - 0.5) * 0.5 });
  }
  {
    const box = bakeFaceColors(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), (_c, n, o) => {
      o.setScalar(n.y > 0.5 ? 1.25 : 1 + Math.max(0, n.x * MOON_DIR[0] + n.z * MOON_DIR[2]) * 0.2);
    });
    const NEAR = new THREE.Color("#10121A");
    const HAZE = new THREE.Color("#23262F");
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
    const pick = rng();
    const tone = pick < 0.55 ? WARM : pick < 0.85 ? WHITE : COOL;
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
    // 높은 건물의 옥상 테두리 조명. 서울의 밤에서 고층 건물은 꼭대기 윤곽이 빛으로 그려진다.
    if (b.h > 30) {
      const crown = rng() < 0.6 ? pickFrom(WHITE) : pickFrom(ACCENT);
      for (const [cu, cv] of [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0, -0.5],
        [-0.5, 0.5],
        [0.5, 0.5],
      ]) {
        const u = cu * b.w;
        const v = cv * b.d;
        lights.push({ x: b.x + u * cos + v * sin, y: CITY_Y + b.h - 0.3, z: b.z - u * sin + v * cos, size: sizeAt(b.r) * 0.8, color: crown, power: 0.7 });
      }
    }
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
      color: kind < 0.6 ? pickFrom(WARM) : kind < 0.84 ? pickFrom(WHITE) : kind < 0.96 ? pickFrom(COOL) : pickFrom(ACCENT),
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
    for (let r = 114, step = 0; r < 660; r += 6.5, step++) {
      const a = a0 + Math.sin(r * 0.006 + k * 1.7) * 0.06;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      // 18차 보완: 산 위에서 내려다보면 먼 곳의 불빛이 한 줄로 겹쳐, 다리 쪽이 하얗게 빛나는 꼬리별처럼 보였다.
      // 먼 곳은 하나 걸러 켜고, 다리의 불빛과 물에 비친 빛을 조금 낮췄다.
      if (r > 300 && step % 2) continue;
      if (riverDistance(x, z) < RIVER_HALF + 3) {
        if (!first) first = [x, z];
        last = [x, z];
        // 다리 위에는 양쪽 난간을 따라 불이 켜지고, 그 빛이 물에 비친다.
        const px = Math.cos(a) * 2.4;
        const pz = -Math.sin(a) * 2.4;
        for (const side of [-1, 1]) {
          lights.push({ x: x + px * side, y: CITY_Y + 3.6, z: z + pz * side, size: sizeAt(r) * 0.95, color: BRIDGE, power: 0.75 });
          lights.push({ x: x + px * side, y: CITY_Y + 0.4, z: z + pz * side, size: sizeAt(r) * 1.1, color: BRIDGE, power: 0.16 });
        }
      } else {
        lights.push({ x, y: CITY_Y + 1.4, z, size: sizeAt(r) * 0.8, color: ROAD, power: 0.8 });
      }
    }
    if (first && last) {
      const dx = last[0] - first[0];
      const dz = last[1] - first[1];
      decks.push({ x: (first[0] + last[0]) / 2, z: (first[1] + last[1]) / 2, yaw: Math.atan2(dx, dz), length: Math.hypot(dx, dz) + 16 });
    }
  });
  out.push(
    buildInstanced(new THREE.BoxGeometry(5.6, 1, 1), new THREE.MeshBasicMaterial({ color: "#10131B", fog: false }), decks.filter((d) => !inPhoto(d.x, d.z, 0.05)), (b, _i, d) => {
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
      // 18차 보완: 예전에는 빈틈없이 이어져 가까이서 꼬리 달린 빛줄기처럼 보였다. 가로등처럼 띄엄띄엄 켠다.
      if (rng() < 0.3) continue;
      const x = banks[i].x + nx * (RIVER_HALF + 6 + (rng() - 0.5) * 3) * side;
      const z = banks[i].z + nz * (RIVER_HALF + 6 + (rng() - 0.5) * 3) * side;
      lights.push({ x, y: CITY_Y + 1.2, z, size: sizeAt(Math.hypot(x, z)) * 0.8, color: rng() < 0.7 ? ROAD : pickFrom(WHITE), power: lerp(0.5, 0.8, rng()) });
    }
  }

  // ---------- 산자락의 순환로: 광장과 먼 도시 사이의 가까운 불빛 ----------
  // 남산을 감아 내려가는 길의 가로등. 광장에서 몇십 미터 아래 비탈에 있어, 걸으면 먼 도시와 다르게 움직여 깊이가 생긴다.
  // 나무 사이로 보이다 가려지는 것도 그대로 둔다(비탈의 나무가 앞에 선다).
  const slope: LightPoint[] = [];
  const SLOPE_LAMP = new THREE.Color("#FFB868");
  const roads = [
    { from: 2.3, to: -2.5, near: 24, far: 56, wave: 7, seed: 1 },
    { from: -2.0, to: 2.6, near: 46, far: 96, wave: 10, seed: 2 },
  ];
  for (const road of roads) {
    let last: [number, number] | null = null;
    for (let t = 0; t <= 1; t += 0.0015) {
      const a = lerp(road.from, road.to, t);
      const dx = Math.sin(a);
      const dz = Math.cos(a);
      const d = lerp(road.near, road.far, t) + Math.sin(t * Math.PI * 2 * 3 + road.seed) * road.wave;
      const r = floorRadius(dx, dz) + d;
      const x = FLOOR_CENTER.x + dx * r;
      const z = FLOOR_CENTER.z + dz * r;
      // 가로등 사이는 9m 남짓.
      if (last && Math.hypot(x - last[0], z - last[1]) < 9) continue;
      last = [x, z];
      // 타워와 팔각정의 터에는 켜지 않는다(건물 벽에 빛점이 박혀 보인다).
      if (Math.hypot(x - TOWER.x, z - TOWER.z) < 13 || Math.hypot(x - PAVILION.x, z - PAVILION.z) < 8) continue;
      const y = groundAt(x, z);
      if (y < CITY_Y + 4) continue;
      slope.push({ x, y: y + 3.2, z, size: 0.85, color: SLOPE_LAMP, power: lerp(0.7, 0.95, rng()) });
    }
  }

  // ---------- 도시 위에 번지는 빛 ----------
  // 사진 속 서울의 하늘은 도시의 빛에 물들어 지평선 근처가 주황빛으로 밝다. 그린 도시 위에도 같은 빛무리를 크게, 옅게 얹어
  // 사진의 하늘과 이어지게 한다(그려 둔 빛이지 조명이 아니다). 사진이 차지하는 방향에는 두지 않는다.
  const haze: LightPoint[] = [];
  // 사진의 하늘빛은 붉은 노을이 아니라 잿빛이 섞인 옅은 호박색이다. 채도를 낮췄다.
  const HAZE_WARM = new THREE.Color("#B48A69");
  const HAZE_DIM = new THREE.Color("#7E7570");
  for (let i = 0; i < 160; i++) {
    const a = rng() * Math.PI * 2;
    const r = lerp(260, 820, Math.pow(rng(), 0.8));
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    // 빛무리는 가장자리까지 번지므로, 사진의 흐려지는 띠보다 더 바깥에만 둔다(사진에 겹치지 않게).
    if (inPhoto(x, z, 0.2)) continue;
    const dense = smoothstep(0.34, 0.66, valueNoise2(x * 0.008 + 5, z * 0.008 + 9, 77));
    const size = lerp(90, 170, rng()) * (r / 500);
    haze.push({
      x,
      // 빛점은 한 점의 깊이로 그려져, 크기의 절반보다 낮게 두면 그 앞의 땅에 아랫부분이 가로로 잘린다. 그만큼 띄운다.
      y: CITY_Y + size * 0.52,
      z,
      size,
      color: rng() < 0.6 ? HAZE_WARM : HAZE_DIM,
      power: lerp(0.012, 0.028, rng()) * (0.4 + dense),
    });
  }
  for (const c of CLUSTERS) {
    if (inPhoto(c.x, c.z, 0.2)) continue;
    haze.push({ x: c.x, y: CITY_Y + c.r * 0.85, z: c.z, size: c.r * 1.6, color: HAZE_WARM, power: 0.035 });
  }

  // 사진의 가장자리(흐려지는 곳)까지만 그린 불빛을 둔다.
  // 18차 보완: 사진은 멈춰 있는 한 장이라 그 옆의 불빛이 크게 깜빡이면 어긋나 보인다. 반짝임을 줄였다.
  out.push(buildLightPoints(lights.filter((l) => !inPhoto(l.x, l.z, -0.07)), { twinkle: 0.13, soft: 0.3, seed: 11 }));
  out.push(buildLightPoints(slope, { twinkle: 0.05, soft: 0.2, seed: 13 }));
  out.push(buildLightPoints(haze, { soft: 0, seed: 17 }));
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
