"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clamp, lerp, mulberry32 } from "@/game/core/math";
import { bakedPiece, buildLightPoints, disposeObject, type LightPoint } from "./glow";
import { MOON_DIR, TOWER } from "./world";

/**
 * 광장 서쪽 언덕의 타워. 남산의 타워를 떠올리게 하는 로우폴리 탑이다(직접 빚은 모양이고, 어떤 자산도 베끼지 않았다).
 * 18차 보완(실제 조형 개선): 원기둥 몇 개를 쌓은 모양에서 벗어나 부분마다 형태를 다시 빚었다.
 *   아래층 건물(두 단, 창 하나하나) → 세로 홈이 파인 콘크리트 기둥(이음 띠) → 겹겹이 쌓인 전망 데크(창살 사이의 창, 빛의 띠)
 *   → 홈이 파인 목 → 장비 데크와 접시 안테나 → 붉은색·흰색 격자 철탑(구간마다 작은 발판) → 첨탑과 꼭대기의 등.
 * 밤에는 장면의 빛이 약하므로, 아래에서 올려 비춘 조명과 달빛을 면마다 미리 칠해 둔다.
 * (조명 계산이 없어 가볍고, 어느 기기에서나 같은 밝기로 보인다. 광장의 가로등은 여기까지 닿지 않는다.)
 */

const TAU = Math.PI * 2;
const MOON = new THREE.Vector3(...MOON_DIR).normalize();
// 선형 색 공간에서 더하는 빛. 순서대로 밤하늘의 은은한 빛, 달빛, 아래에서 올려 비추는 따뜻한 조명.
const AMBIENT = new THREE.Color(0.1, 0.13, 0.22);
const MOONLIGHT = new THREE.Color(0.16, 0.19, 0.27);
const UPLIGHT = new THREE.Color(1.0, 0.82, 0.55);
const WHITE_WASH = new THREE.Color(0.5, 0.52, 0.58);
/** 광장이 있는 쪽(동남쪽). 이쪽을 본 면이 조금 더 밝아야 기둥이 둥근 덩어리로 읽힌다. */
const KEY = new THREE.Vector2(0.78, 0.62).normalize();
/** 아래 건물 지붕의 투광등 다섯 개가 놓인 방향. 빛점(floods)과 기둥에 칠한 부채꼴 빛이 같은 값을 쓴다. */
const FLOOD_ANGLES = Array.from({ length: 5 }, (_, i) => (i / 5) * Math.PI * 2 + 0.4);

/**
 * 투광등이 기둥을 올려 비추는 부채꼴 빛. 면이 투광등 쪽을 볼수록 1에 가깝다.
 * 기둥 전체를 고르게 밝히면 밤에 납작한 원기둥으로 보인다. 빛줄기 사이가 어두워야 "불을 밝힌 탑"으로 읽힌다.
 */
function fanAt(x: number, z: number): number {
  const a = Math.atan2(x, z);
  let sum = 0;
  for (const f of FLOOD_ANGLES) {
    const d = Math.atan2(Math.sin(a - f), Math.cos(a - f));
    sum += Math.exp(-(d * d) / 0.1);
  }
  return Math.min(1, sum);
}

const light = new THREE.Color();

type Pick = (center: THREE.Vector3, normal: THREE.Vector3, out: THREE.Color) => void;

/** 면의 바탕색에 밤의 빛을 입힌다. up은 올려 비춘 조명이 닿는 정도, wash는 안테나를 비추는 흰 조명. */
function lit(out: THREE.Color, base: THREE.Color, normal: THREE.Vector3, up: number, wash = 0): void {
  const moon = Math.max(0, normal.dot(MOON));
  // 올려 비춘 조명은 아래에서 온다: 아랫면이 더 받고 윗면은 덜 받는다. 그래야 겹겹의 원반이 층층이 읽힌다.
  const facing = 0.72 + 0.28 * Math.max(0, normal.x * KEY.x + normal.z * KEY.y);
  const tilt = normal.y < 0 ? 1 - normal.y * 0.45 : 1 - normal.y * 0.7;
  const u = up * facing * tilt;
  light.setRGB(
    AMBIENT.r + MOONLIGHT.r * moon + UPLIGHT.r * u + WHITE_WASH.r * wash,
    AMBIENT.g + MOONLIGHT.g * moon + UPLIGHT.g * u + WHITE_WASH.g * wash,
    AMBIENT.b + MOONLIGHT.b * moon + UPLIGHT.b * u + WHITE_WASH.b * wash,
  );
  out.copy(base).multiply(light);
}

// ---------- 모양을 빚는 도구 ----------

type P2 = readonly [number, number];
/** 각도 a(남쪽 +z 가 0, 동쪽 +x 로 돌아간다)와 반지름 r 의 점. */
const polar = (r: number, a: number): P2 => [Math.sin(a) * r, Math.cos(a) * r];

function ring(r: number, sides: number, turn = 0): P2[] {
  return Array.from({ length: sides }, (_, i) => polar(r, (i / sides) * TAU + turn));
}

/** 톱니 단면: 세로 홈이 파인 기둥을 위에서 본 모양. 홈의 깊이는 반지름의 depth 배, 살의 너비는 fill 배. */
function fluted(r: number, ribs: number, depth: number, fill = 0.6): P2[] {
  const seg = TAU / ribs;
  const half = (seg * fill) / 2;
  const lip = seg * 0.05;
  const out: P2[] = [];
  for (let i = 0; i < ribs; i++) {
    const a = i * seg;
    out.push(polar(r, a - half), polar(r, a + half), polar(r * (1 - depth), a + half + lip), polar(r * (1 - depth), a + seg - half - lip));
  }
  return out;
}

function triangles(list: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(list, 3));
  return g;
}

/** 점의 수가 같은 두 단면(아래, 위)을 잇는 벽. 바깥을 향한다. */
function wall(bottom: readonly P2[], y0: number, top: readonly P2[], y1: number, list: number[] = []): number[] {
  const n = bottom.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ax, az] = bottom[i];
    const [bx, bz] = bottom[j];
    const [cx, cz] = top[i];
    const [dx, dz] = top[j];
    list.push(ax, y0, az, bx, y0, bz, cx, y1, cz, bx, y0, bz, dx, y1, dz, cx, y1, cz);
  }
  return list;
}

/**
 * 옆모습(반지름, 높이)을 돌려 만든 덩어리. 옆모습을 아래에서 위로, 바깥으로 돌아 올라가게 적으면 면이 바깥을 향한다.
 * 같은 높이에서 반지름만 바뀌는 구간은 원반의 아랫면·윗면이 된다.
 */
function lathe(profile: readonly (readonly [radius: number, y: number])[], sides: number, turn = 0): THREE.BufferGeometry {
  const list: number[] = [];
  for (let k = 0; k + 1 < profile.length; k++) {
    wall(ring(profile[k][0], sides, turn), profile[k][1], ring(profile[k + 1][0], sides, turn), profile[k + 1][1], list);
  }
  return triangles(list);
}

/** 창 한 칸씩의 유리판. 각진 띠의 면 하나에 한 장씩, 띠보다 조금 앞으로 나와 있어 창살(띠)이 사이로 보인다. */
function panes(count: number, d0: number, y0: number, d1: number, y1: number, fill: number, turn = 0): THREE.BufferGeometry {
  const seg = TAU / count;
  const half = (seg * fill) / 2;
  const k = 1 / Math.cos(half);
  const list: number[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i + 0.5) * seg + turn;
    const [ax, az] = polar(d0 * k, a - half);
    const [bx, bz] = polar(d0 * k, a + half);
    const [cx, cz] = polar(d1 * k, a - half);
    const [dx, dz] = polar(d1 * k, a + half);
    list.push(ax, y0, az, bx, y0, bz, cx, y1, cz, bx, y0, bz, dx, y1, dz, cx, y1, cz);
  }
  return triangles(list);
}

const UP = new THREE.Vector3(0, 1, 0);

/** 두 점을 잇는 각재(철탑의 살). */
function strut(a: THREE.Vector3, b: THREE.Vector3, thickness: number): THREE.BufferGeometry {
  const length = a.distanceTo(b);
  const g = new THREE.BoxGeometry(thickness, length, thickness);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

/** 고른 흩뿌림(0..1). 창마다 켜짐·꺼짐과 밝기를 정한다. */
function hash(i: number, seed: number): number {
  const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function buildTower(): THREE.Object3D[] {
  const rng = mulberry32(1969);
  const parts: THREE.BufferGeometry[] = [];
  const add = (geometry: THREE.BufferGeometry, pick: Pick) => parts.push(bakedPiece(geometry, pick));

  /** 빛을 받는 면. 면마다 밝기를 아주 조금씩 달리해 로우폴리의 결을 살린다. */
  const tone = (hex: string, up: number, wash = 0): Pick => {
    const base = new THREE.Color(hex);
    return (_c, n, o) => {
      lit(o, base, n, up, wash);
      o.multiplyScalar(0.97 + rng() * 0.06);
    };
  };
  /** 스스로 빛나는 창. 창마다 켜짐·꺼짐과 밝기가 다르다(dark 는 꺼진 창의 비율). */
  const glass = (count: number, onHex: string, offHex: string, dark: number, power: number, seed: number, turn = 0): Pick => {
    const on = new THREE.Color(onHex);
    const off = new THREE.Color(offHex);
    return (c, _n, o) => {
      const index = Math.floor(((((Math.atan2(c.x, c.z) - turn) % TAU) + TAU) % TAU) / (TAU / count));
      if (hash(index, seed) < dark) o.copy(off);
      else o.copy(on).multiplyScalar(power * (0.8 + 0.2 * hash(index, seed + 7)));
    };
  };
  /** 각진 띠(창살)와 그 면마다의 유리판. */
  const windowBand = (r0: number, y0: number, r1: number, y1: number, count: number, frame: Pick, pane: Pick, fill = 0.8, margin = 0.12) => {
    add(lathe([[r0, y0], [r1, y1]], count), frame);
    const apothem = Math.cos(Math.PI / count);
    const h = y1 - y0;
    const planeAt = (t: number) => lerp(r0, r1, t) * apothem + 0.05;
    add(panes(count, planeAt(margin), y0 + h * margin, planeAt(1 - margin), y1 - h * margin, fill), pane);
  };

  // --- 아래층 건물: 넓은 아래 단과 좁은 위 단. 단마다 차양(지붕 판)이 조금 나와 있다 ---
  const WARM_ON = "#FFD592";
  const WARM_OFF = "#39425A";
  windowBand(6.7, 0, 6.6, 2.3, 16, tone("#8C93A6", 0.1), glass(16, WARM_ON, WARM_OFF, 0.3, 0.82, 1), 0.7, 0.3);
  add(lathe([[6.6, 2.3], [7.05, 2.3], [7.15, 2.4], [7.15, 2.58], [4.5, 2.62]], 16), tone("#B9BDC9", 0.3));
  windowBand(4.5, 2.62, 4.45, 3.8, 12, tone("#7F879B", 0.16), glass(12, WARM_ON, WARM_OFF, 0.42, 0.74, 2), 0.74, 0.22);
  add(lathe([[4.45, 3.8], [4.8, 3.8], [4.9, 3.9], [4.9, 4.05], [3.3, 4.1]], 12), tone("#C4C7D2", 0.42));

  // --- 콘크리트 기둥: 세로 홈이 파여 있다. 발치가 가장 밝고 위로 갈수록 달빛만 남는다 ---
  const SHAFT_Y0 = 5.1;
  const SHAFT_H = 11.2;
  const DECK_Y = SHAFT_Y0 + SHAFT_H;
  const RIBS = 14;
  const GROOVE = 0.075;
  const concrete = new THREE.Color("#DAD6CA");
  const shaftRadius = (y: number) => lerp(2.72, 1.98, clamp((y - SHAFT_Y0) / SHAFT_H, 0, 1));
  // 발치가 가장 밝고 위로 갈수록 달빛만 남는다. 투광등이 닿는 방향은 부채꼴로 더 밝다.
  const shaftGlow = (c: THREE.Vector3) => {
    const fade = Math.pow(1 - clamp((c.y - 4.1) / (DECK_Y - 4.1), 0, 1), 1.4);
    return 0.08 + (0.4 + 0.85 * fanAt(c.x, c.z)) * fade;
  };
  /** 홈이 파인 면: 홈의 바닥과 옆벽은 그늘진다. radiusAt 은 그 높이의 바깥 반지름, depth 는 홈의 깊이. */
  const ribbed = (base: THREE.Color, radiusAt: (y: number) => number, depth: number, up: (c: THREE.Vector3) => number, wash = 0): Pick => {
    return (c, n, o) => {
      const outer = radiusAt(c.y);
      const sunk = clamp((outer * Math.cos(Math.PI / 80) - Math.hypot(c.x, c.z)) / (outer * depth), 0, 1);
      lit(o, base, n, up(c), wash);
      o.multiplyScalar((1 - 0.36 * sunk) * (0.97 + rng() * 0.06));
    };
  };
  /** 스스로 빛나는 가는 띠(처마 끝의 조명 줄). 몸체가 조명 계산 없는 재질이라 색이 곧 밝기다. */
  const glowLine = (r: number, y: number, h: number, sides: number, hex: string, power: number) => {
    const c = new THREE.Color(hex).multiplyScalar(power);
    add(lathe([[r, y], [r, y + h]], sides), (_c, _n, o) => o.copy(c));
  };
  // 발치의 치마: 기둥이 건물 지붕에서 넓게 퍼지며 솟는다.
  add(lathe([[3.3, 4.1], [2.86, 4.95], [2.86, SHAFT_Y0]], 14), (c, n, o) => {
    lit(o, concrete, n, shaftGlow(c));
    o.multiplyScalar(0.97 + rng() * 0.06);
  });
  add(
    triangles(wall(fluted(shaftRadius(SHAFT_Y0), RIBS, GROOVE), SHAFT_Y0, fluted(shaftRadius(DECK_Y), RIBS, GROOVE), DECK_Y)),
    ribbed(concrete, shaftRadius, GROOVE, shaftGlow),
  );
  // 기둥을 나눠 부은 자리의 이음 띠 두 줄.
  for (const y of [SHAFT_Y0 + 3.7, SHAFT_Y0 + 7.5]) {
    const r = shaftRadius(y) + 0.07;
    add(lathe([[r - 0.1, y - 0.14], [r, y - 0.09], [r, y + 0.09], [r - 0.1, y + 0.14]], 14), (c, n, o) => {
      lit(o, concrete, n, shaftGlow(c) * 1.08);
    });
  }

  // --- 전망 데크: 겹겹의 원반. 아랫면은 기둥을 타고 올라온 빛을 받는다 ---
  const D = DECK_Y;
  const SIDES = 24;
  const CYAN = "#8FE6F5";
  // 받침: 기둥에서 바깥으로 벌어지는 깔때기. 살이 방사형으로 뻗어 있다.
  const soffit = (y: number) => lerp(2.02, 4.4, clamp((y - D) / 1.7, 0, 1));
  // 받침의 아랫면은 기둥을 타고 올라온 투광등 빛을 받는다(부채꼴이 이어진다).
  add(
    triangles(wall(fluted(2.02, 16, 0.09, 0.5), D, fluted(4.4, 16, 0.09, 0.5), D + 1.7)),
    ribbed(new THREE.Color("#D2D0C6"), soffit, 0.09, (c) => 0.26 + 0.24 * fanAt(c.x, c.z)),
  );
  add(lathe([[4.4, D + 1.7], [4.66, D + 1.7], [4.76, D + 1.8], [4.76, D + 2.0], [4.5, D + 2.06]], SIDES), tone("#E4E1D6", 0.34));
  // 색이 있는 빛의 띠. 타워의 얼굴이다. 유리가 바깥으로 살짝 기울어 있다.
  const cyanFrame = new THREE.Color("#2E6E86");
  windowBand(4.46, D + 2.06, 4.68, D + 3.14, SIDES, (_c, _n, o) => o.copy(cyanFrame), glass(SIDES, CYAN, CYAN, 0, 0.98, 3), 0.84, 0.08);
  // 가장 넓은 테두리. 모서리를 깎아 두툼한 원반으로 읽힌다.
  add(lathe([[4.68, D + 3.14], [5.02, D + 3.14], [5.14, D + 3.26], [5.14, D + 3.46], [4.98, D + 3.58], [4.56, D + 3.6]], SIDES), tone("#EDEBE2", 0.27));
  // 따뜻한 불이 켜진 전망층. 유리는 안으로 기울어 있다.
  windowBand(4.56, D + 3.6, 4.36, D + 4.62, SIDES, tone("#59627A", 0.08), glass(SIDES, "#FFDFA6", "#3B4560", 0.2, 0.78, 4), 0.8, 0.1);
  add(lathe([[4.36, D + 4.62], [4.64, D + 4.62], [4.72, D + 4.7], [4.72, D + 4.84], [4.54, D + 4.92], [3.72, D + 4.94]], SIDES), tone("#DCDAD0", 0.16));
  // 맨 위의 작은 층.
  windowBand(3.72, D + 4.94, 3.56, D + 5.62, 20, tone("#4A546A", 0.05), glass(20, "#FFE3B4", "#343D55", 0.45, 0.62, 5), 0.78, 0.14);
  add(lathe([[3.56, D + 5.62], [3.86, D + 5.62], [3.92, D + 5.7], [3.92, D + 5.78], [2.5, D + 6.35], [2.12, D + 6.38]], 20), tone("#C9CCD4", 0.05, 0.08));

  // --- 목: 데크 위로 솟은 가는 콘크리트 기둥과 장비 데크 ---
  const N = D + 6.38;
  const neck = (y: number) => lerp(2.12, 1.92, clamp((y - N) / 2.7, 0, 1));
  add(triangles(wall(fluted(2.12, 10, 0.08), N, fluted(1.92, 10, 0.08), N + 2.7)), ribbed(new THREE.Color("#D6D4CB"), neck, 0.08, () => 0.06, 0.25));
  // 데크의 처마 끝마다 두른 조명 줄. 멀리서도 층층이 겹친 원반의 윤곽이 밤하늘에 그려진다.
  glowLine(7.2, 2.44, 0.09, 16, "#FFE2B0", 0.85);
  glowLine(4.94, 3.92, 0.08, 12, "#FFE2B0", 0.8);
  glowLine(5.19, D + 3.3, 0.11, SIDES, "#FFF3DA", 1);
  glowLine(4.76, D + 4.72, 0.08, SIDES, "#FFE6BC", 0.9);
  glowLine(3.96, D + 5.66, 0.06, 20, "#DDF6FF", 0.75);
  glowLine(3.06, N + 3.44, 0.07, 12, "#DDF6FF", 0.8);
  add(lathe([[1.92, N + 2.7], [2.3, N + 2.7], [2.42, N + 2.8], [2.42, N + 2.96], [2.2, N + 3.06]], 12), tone("#E8E6DC", 0.04, 0.3));
  // 장비 데크: 얇은 바닥과 낮은 난간 벽.
  add(lathe([[2.2, N + 3.06], [2.98, N + 3.06], [3.02, N + 3.2], [3.02, N + 3.56], [2.9, N + 3.56], [2.9, N + 3.24], [1.62, N + 3.24]], 12), tone("#C9CCD4", 0.03, 0.3));
  // 목에 붙은 접시 안테나(흰 북 모양).
  const dish = new THREE.Color("#EFEDE4");
  for (const [angle, y, size] of [[1.15, N + 1.15, 0.56], [2.3, N + 1.75, 0.46], [-0.35, N + 0.95, 0.5], [3.7, N + 1.35, 0.5], [5.1, N + 1.85, 0.42]] as const) {
    const g = new THREE.CylinderGeometry(size, size * 0.86, 0.3, 8);
    g.rotateX(Math.PI / 2);
    g.translate(0, 0, neck(y) + 0.12);
    g.rotateY(angle);
    g.translate(0, y, 0);
    add(g, (_c, n, o) => lit(o, dish, n, 0.04, 0.42));
  }

  // --- 철탑: 붉은색과 흰색을 번갈아 칠한 격자. 위로 갈수록 가늘어지고 구간마다 작은 발판이 있다 ---
  const MAST_BASE = N + 3.24;
  add(lathe([[1.62, MAST_BASE], [1.02, MAST_BASE + 1.7], [0.6, MAST_BASE + 1.72]], 8, Math.PI / 8), tone("#D0D0CC", 0.02, 0.4));
  const M = MAST_BASE + 1.7;
  const RED = "#DB5A4B";
  const WHITE = "#EFEDE4";
  const HEIGHTS = [2.6, 2.4, 2.2, 2.0, 1.8];
  const HALF = [0.86, 0.72, 0.6, 0.49, 0.38, 0.28];
  const corners: (readonly [number, number])[] = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  const at = (corner: readonly [number, number], half: number, y: number) => new THREE.Vector3(corner[0] * half, y, corner[1] * half);
  const steel = tone("#C6C8CE", 0.02, 0.36);
  let y0 = M;
  for (let k = 0; k < HEIGHTS.length; k++) {
    const y1 = y0 + HEIGHTS[k];
    const w0 = HALF[k];
    const w1 = HALF[k + 1];
    const hex = k % 2 === 0 ? RED : WHITE;
    const paint = tone(hex, 0, k % 2 === 0 ? 0.75 : 0.6);
    // 속이 비쳐 보이는 격자 안쪽의 심. 멀리서도 구간의 색이 한 덩어리로 읽히게 하되, 살보다 어둡게 둔다.
    const core = new THREE.Color(hex);
    add(lathe([[w0 * 0.82, y0], [w1 * 0.82, y1]], 4, Math.PI / 4), (_c, n, o) => {
      lit(o, core, n, 0, k % 2 === 0 ? 0.36 : 0.26);
    });
    const leg = lerp(0.15, 0.1, k / 4);
    for (let c = 0; c < 4; c++) {
      const here = corners[c];
      const next = corners[(c + 1) % 4];
      add(strut(at(here, w0, y0), at(here, w1, y1), leg), paint);
      add(strut(at(here, w1, y1), at(next, w1, y1), leg * 0.8), paint);
      // 아래 세 구간은 X자, 가는 위쪽은 한 줄 가새.
      add(strut(at(here, w0, y0), at(next, w1, y1), leg * 0.62), paint);
      if (k < 3) add(strut(at(next, w0, y0), at(here, w1, y1), leg * 0.62), paint);
    }
    // 구간 아래의 발판.
    const deck = new THREE.BoxGeometry((w0 + 0.3) * 2, 0.1, (w0 + 0.3) * 2);
    deck.translate(0, y0, 0);
    add(deck, steel);
    y0 = y1;
  }
  const cap = new THREE.BoxGeometry((HALF[5] + 0.22) * 2, 0.1, (HALF[5] + 0.22) * 2);
  cap.translate(0, y0, 0);
  add(cap, steel);
  // 첨탑: 가는 막대 두 토막과 꼭대기의 등.
  add(lathe([[0.2, y0], [0.12, y0 + 1.4]], 5), tone(WHITE, 0, 0.6));
  add(lathe([[0.12, y0 + 1.4], [0.05, y0 + 2.8]], 5), tone(RED, 0, 0.72));
  const TIP_Y = y0 + 2.8;
  const lampGlow = new THREE.Color("#FF6A55");
  const lamp = new THREE.OctahedronGeometry(0.26, 0);
  lamp.translate(0, TIP_Y + 0.16, 0);
  add(lamp, (_c, n, o) => o.copy(lampGlow).multiplyScalar(0.92 + 0.2 * Math.max(0, n.y)));

  const body = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  for (const p of parts) p.dispose();

  // 빛의 띠 둘레로 번지는 빛. 겹쳐 그려서 은은하게 퍼지는 느낌을 낸다.
  const halo = (radius: number, height: number, opacity: number) => {
    const g = new THREE.CylinderGeometry(radius, radius, height, SIDES, 1, true);
    g.translate(0, D + 2.6, 0);
    const m = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({
        color: "#7FDDF0",
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      }),
    );
    m.renderOrder = 3;
    return m;
  };

  // 항공 장애등(붉은 점)과 기둥 발치의 투광등.
  const RED_LIGHT = new THREE.Color("#FF5A4A");
  const FLOOD = new THREE.Color("#FFE3B0");
  const beacons: LightPoint[] = [
    { x: 0, y: TIP_Y + 0.16, z: 0, size: 2.6, color: RED_LIGHT },
    { x: 0, y: M + 7.25, z: HALF[3] + 0.3, size: 1.7, color: RED_LIGHT, power: 0.8 },
    { x: HALF[1] + 0.3, y: M + 2.65, z: -HALF[1] - 0.3, size: 1.7, color: RED_LIGHT, power: 0.8 },
  ];
  const floods: LightPoint[] = FLOOD_ANGLES.map((a) => ({ x: Math.sin(a) * 4.2, y: 4.35, z: Math.cos(a) * 4.2, size: 1.5, color: FLOOD, power: 0.85 }));

  // 전망대 난간과 장비 데크를 따라 켜 둔 작은 등. 원반의 둘레가 점선처럼 빛나 탑의 크기가 읽힌다.
  const WARM_DOT = new THREE.Color("#FFD9A0");
  const COOL_DOT = new THREE.Color("#E4F6FF");
  const dots: LightPoint[] = [];
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * TAU;
    dots.push({ x: Math.sin(a) * 5.05, y: D + 3.62, z: Math.cos(a) * 5.05, size: 0.42, color: WARM_DOT, power: 0.75 });
  }
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * TAU;
    dots.push({ x: Math.sin(a) * 2.98, y: N + 3.6, z: Math.cos(a) * 2.98, size: 0.34, color: COOL_DOT, power: 0.7 });
  }

  // 불 켜진 탑 둘레에 번지는 은은한 빛(조명이 아니라 그려 둔 빛무리). 가운데는 탑 몸체에 가려지고 윤곽 바깥만 번진다.
  const auras: LightPoint[] = [
    { x: 0, y: D + 2.7, z: 0, size: 17, color: new THREE.Color("#7FD8EE"), power: 0.17 },
    { x: 0, y: D + 4.3, z: 0, size: 12, color: new THREE.Color("#FFD9A0"), power: 0.11 },
    { x: 0, y: 3.2, z: 0, size: 15, color: new THREE.Color("#FFCF94"), power: 0.12 },
    // 꼭대기 등의 붉은 빛무리.
    { x: 0, y: TIP_Y + 0.16, z: 0, size: 6.5, color: RED_LIGHT, power: 0.22 },
  ];

  return [
    body,
    halo(5.2, 1.6, 0.2),
    halo(5.95, 2.6, 0.08),
    buildLightPoints(auras, { soft: 0, seed: 4 }),
    buildLightPoints(beacons, { twinkle: 0.55, soft: 0.05, seed: 3 }),
    buildLightPoints(floods, { soft: 0.05, seed: 5 }),
    buildLightPoints(dots, { twinkle: 0.12, soft: 0.1, seed: 6 }),
  ];
}

export function Tower() {
  const parts = useMemo(() => buildTower(), []);

  useEffect(() => () => parts.forEach(disposeObject), [parts]);

  return (
    <group position={[TOWER.x, TOWER.y, TOWER.z]} scale={TOWER.scale}>
      {parts.map((p, i) => (
        <primitive key={i} object={p} />
      ))}
    </group>
  );
}
