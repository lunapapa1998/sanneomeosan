import * as THREE from "three";
import { beam, loft, octSlab, strut, type Kit, type XZ } from "../kit";
import type { Batch } from "../build";
import { groundAt, LOWER_Y, UPPER_Y } from "../world";
import {
  BRAND_GREEN,
  CONCRETE,
  CONCRETE_DARK,
  DOOR,
  FLOWERS,
  GLASS_DARK,
  LEAF,
  STEEL_DARK,
  STEEL_LIGHT,
  STONE,
  WALL,
  WALL_TRIM,
  WINDOW_FRAME,
  WOOD,
} from "./palette";

/**
 * 18차 디자인 보완(승강장): 승강장의 건물들.
 * - 아래 승강장 건물(데크를 이고 선 콘크리트 건물): 윗단 처마돌림, 층을 가르는 띠, 앞면의 붙임기둥, 창틀과 창턱, 2층의 가로 창, 1층 출입문과 차양
 * - 대합실(매표소처럼 생긴 작은 집): 돌 밑단, 모서리 기둥, 처마돌림, 두 짝 유리문과 문틀, 창틀·창살·창턱과 꽃상자,
 *   "남산케이블카" 간판을 두른 나무 테, 처마가 나온 모임지붕(기와 줄, 용마루와 추녀마루, 처마 밑, 물받이와 선홈통, 굴뚝)
 * - 위 승강장의 데크 밑: 모를 깎은 팔각 기둥과 기둥머리, 땅 위의 기초, 가로·세로 보, 앞쪽 두 줄의 연결보와 쇠 가새
 * - 위 승강장 옆의 작은 집: 대합실과 같은 말투(돌 밑단, 처마, 창틀과 꽃상자, 모임지붕, 물받이)
 * 크기와 자리는 예전과 같고, 간판의 글씨판(BoardFace)은 그대로 둔다.
 */

const rect = (hx: number, hz: number): XZ[] => [
  [hx, hz],
  [hx, -hz],
  [-hx, -hz],
  [-hx, hz],
];

/**
 * 모임지붕. 처마(y0, 반폭 hx·hz)에서 용마루(y1)로 줄어든다. 지붕 면은 roof(계절마다 색이 바뀌는 재질),
 * 처마 밑·처마 띠·물받이는 trim 에 넣는다. 기와 줄은 지붕 면을 따라 한 바퀴 두르는 얇은 턱이다.
 */
function hipRoof(roof: Kit, trim: Kit, cx: number, cz: number, y0: number, y1: number, hx: number, hz: number, gutters: "x" | "z"): void {
  const ridgeX = Math.max(0.04, hx - hz);
  const ridgeZ = Math.max(0.04, hz - hx);
  const at = (f: number) => ({ y: y0 + (y1 - y0) * f, hx: hx + (ridgeX - hx) * f, hz: hz + (ridgeZ - hz) * f });
  roof.add(loft([{ y: y0, pts: rect(hx, hz) }, { y: y1, pts: rect(ridgeX, ridgeZ) }], { top: true }), "#ffffff", cx, 0, cz);
  // 기와 줄: 아래에서 위로 갈수록 촘촘하게
  for (const f of [0.1, 0.22, 0.34, 0.46, 0.58, 0.7, 0.82]) {
    const lo = at(f);
    const hi = at(f + 0.035);
    roof.add(loft([{ y: lo.y, pts: rect(lo.hx + 0.04, lo.hz + 0.04) }, { y: hi.y, pts: rect(hi.hx, hi.hz) }]), "#ffffff", cx, 0, cz, 0, 0, 0, { tone: 0.86 });
  }
  // 용마루와 추녀마루(조금 어둡게)
  const ridgeLen = Math.max(ridgeX, ridgeZ) * 2 + 0.2;
  if (hx >= hz) roof.box(ridgeLen, 0.08, 0.16, "#ffffff", cx, y1 + 0.03, cz, 0, 0, 0, { tone: 0.78 });
  else roof.box(0.16, 0.08, ridgeLen, "#ffffff", cx, y1 + 0.03, cz, 0, 0, 0, { tone: 0.78 });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      beam(roof, [cx + sx * hx, y0 + 0.03, cz + sz * hz], [cx + sx * ridgeX, y1 + 0.03, cz + sz * ridgeZ], 0.1, 0.06, "#ffffff", { tone: 0.78 });
    }
  }
  // 처마 띠와 처마 밑(아래에서 올려다볼 때 지붕 속이 비어 보이지 않게)
  trim.add(loft([{ y: y0 - 0.14, pts: rect(hx, hz) }, { y: y0, pts: rect(hx, hz) }]), WOOD, cx, 0, cz, 0, 0, 0, { tone: 0.9 });
  trim.plane(hx * 2, hz * 2, WALL_TRIM, cx, y0 - 0.14, cz, 0, Math.PI / 2, 0, { tone: 0.8 });
  // 물받이: 긴 처마 두 곳
  if (gutters === "x") {
    for (const sz of [-1, 1]) trim.box(hx * 2 + 0.1, 0.1, 0.12, STEEL_LIGHT, cx, y0 - 0.1, cz + sz * (hz + 0.06));
  } else {
    for (const sx of [-1, 1]) trim.box(0.12, 0.1, hz * 2 + 0.1, STEEL_LIGHT, cx + sx * (hx + 0.06), y0 - 0.1, cz);
  }
}

interface WindowOptions {
  frame?: THREE.ColorRepresentation;
  flowers?: boolean;
  /** 가로 창살의 높이(창 높이의 비율, 가운데 기준). null 이면 없다. */
  transom?: number | null;
  seed?: number;
}

/**
 * 창 하나. (x, z)는 벽의 바깥 면 위의 점, heading 은 벽이 바깥으로 보는 방향. 빛나는 유리는 glow 에,
 * 창틀·창살·창턱·꽃상자는 kit 에 넣는다.
 */
function windowAt(kit: Kit, glow: Batch, x: number, y: number, z: number, heading: number, w: number, h: number, options: WindowOptions = {}): void {
  const frame = options.frame ?? WINDOW_FRAME;
  glow.at(x, 0, z, heading).box(w, h, 0.06, 0, y, 0);
  glow.at();
  kit.at(x, 0, z, heading);
  kit.box(w + 0.2, 0.1, 0.1, frame, 0, y + h / 2 + 0.05, 0.03);
  kit.box(w + 0.2, 0.1, 0.1, frame, 0, y - h / 2 - 0.05, 0.03);
  for (const sx of [-1, 1]) kit.box(0.1, h, 0.1, frame, sx * (w / 2 + 0.05), y, 0.03);
  kit.box(0.05, h, 0.05, frame, 0, y, 0.045, 0, 0, 0, { tone: 1.08 });
  if (options.transom !== null) kit.box(w, 0.05, 0.05, frame, 0, y + h * (options.transom ?? 0.18), 0.045, 0, 0, 0, { tone: 1.08 });
  kit.box(w + 0.32, 0.07, 0.2, WALL_TRIM, 0, y - h / 2 - 0.135, 0.09);
  if (options.flowers) {
    // 꽃상자: 나무 상자 위에 잎과 꽃 몇 송이(색과 크기를 조금씩 다르게)
    const by = y - h / 2 - 0.33;
    kit.box(w + 0.1, 0.2, 0.2, WOOD, 0, by, 0.13);
    const n = Math.max(3, Math.round(w / 0.2));
    let s = options.seed ?? 1;
    const rnd = () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
    for (let i = 0; i < n; i++) {
      const lx = -w / 2 + 0.05 + ((i + 0.5) / n) * w;
      kit.add(new THREE.IcosahedronGeometry(0.085 + rnd() * 0.02, 0), LEAF, lx + 0.04, by + 0.13, 0.09, rnd() * 3);
      kit.add(new THREE.IcosahedronGeometry(0.058 + rnd() * 0.02, 0), FLOWERS[i % FLOWERS.length], lx, by + 0.19 + rnd() * 0.04, 0.15, rnd() * 3);
    }
  }
  kit.at();
}

/** 아래 승강장: 데크를 이고 선 콘크리트 건물과 그 뒤의 대합실. */
export function buildLowerBuildings(solid: Kit, house: Kit, roof: Kit, glow: Batch): void {
  const y = LOWER_Y;
  // ---------- 데크 밑의 건물 ----------
  const front = 113.76;
  const cz = 128.76;
  solid.box(18, 13.7, 30, CONCRETE, 0, y - 0.3 - 6.85, cz);
  // 윗단 처마돌림과 층을 가르는 띠. 처마돌림은 앞면(객차가 서는 쪽)으로는 내밀지 않는다(서 있는 객차의 아랫배와 겹치지 않게).
  solid.box(18.3, 0.42, 143.91 - (front + 0.01), CONCRETE_DARK, 0, y - 0.52, (143.91 + front + 0.01) / 2);
  solid.box(18.16, 0.22, 30.16, CONCRETE_DARK, 0, y - 3.4, cz, 0, 0, 0, { tone: 1.04 });
  // 앞면의 붙임기둥(창 사이)
  for (const x of [-8.75, -4, 0, 4, 8.75]) solid.box(0.5, 13.2, 0.14, CONCRETE, x, y - 0.73 - 6.6, front - 0.07, 0, 0, 0, { tone: 1.05 });
  // 옆면의 붙임기둥
  for (const sx of [-1, 1]) {
    for (const z of [115.5, 120.5, 125.5, 130.5, 135.5, 140.5]) solid.box(0.14, 13.2, 0.45, CONCRETE, sx * 9.07, y - 0.73 - 6.6, z, 0, 0, 0, { tone: 1.05 });
  }
  const dark = "#6B675F";
  // 1층(예전 창 자리)과 2층의 가로 창
  for (const x of [-6, -2, 2, 6]) {
    windowAt(solid, glow, x, y - 5.2, front, Math.PI, 1.5, 1.7, { frame: dark, transom: 0.2 });
    windowAt(solid, glow, x, y - 2.05, front, Math.PI, 1.5, 0.66, { frame: dark, transom: null });
  }
  for (const sx of [-1, 1]) {
    for (const z of [118, 123, 128, 133, 138]) {
      windowAt(solid, glow, sx * 9, y - 5.2, z, (sx * Math.PI) / 2, 1.5, 1.7, { frame: dark, transom: 0.2 });
    }
  }
  // 1층 출입문(빛나는 유리문)과 차양
  const ground = groundAt(0, front - 1);
  glow.box(1.5, 2.2, 0.06, 0, ground + 1.1, front - 0.01);
  solid.box(1.7, 0.12, 0.12, dark, 0, ground + 2.26, front - 0.05);
  for (const sx of [-1, 1]) solid.box(0.12, 2.3, 0.12, dark, sx * 0.81, ground + 1.15, front - 0.05);
  solid.box(0.05, 2.2, 0.05, dark, 0, ground + 1.1, front - 0.05);
  solid.box(2.6, 0.1, 1.0, BRAND_GREEN, 0, ground + 2.62, front - 0.5);
  solid.box(2.6, 0.18, 0.05, BRAND_GREEN, 0, ground + 2.53, front - 1.0, 0, 0, 0, { tone: 0.9 });
  solid.box(2.2, 0.1, 1.2, CONCRETE_DARK, 0, ground - 0.02, front - 0.6);

  // ---------- 대합실 ----------
  const hz = 137.6;
  const face = 134.3;
  solid.box(11.12, 0.45, 6.72, STONE, 0, y + 0.225, hz);
  house.box(11, 2.95, 6.6, WALL, 0, y + 0.45 + 1.475, hz);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) house.box(0.32, 3.4, 0.32, WALL_TRIM, sx * 5.5, y + 1.7, hz + sz * 3.3);
  }
  // 처마돌림은 간판(위 끝 3.36m)보다 위에 둔다.
  house.box(11.3, 0.1, 6.9, WALL_TRIM, 0, y + 3.45, hz);
  // 간판 테: 글씨판(가로 ±2.6, 세로 2.34~3.36)의 바깥만 두른다.
  house.box(5.36, 0.07, 0.08, WOOD, 0, y + 3.41, face - 0.05);
  house.box(5.36, 0.07, 0.08, WOOD, 0, y + 2.29, face - 0.05);
  for (const sx of [-1, 1]) house.box(0.07, 1.19, 0.08, WOOD, sx * 2.645, y + 2.85, face - 0.05);
  // 두 짝 유리문
  house.at(0, y, face, Math.PI);
  for (const sx of [-1, 1]) {
    house.box(0.1, 2.25, 0.12, WINDOW_FRAME, sx * 0.72, 1.125, 0.03);
    house.box(0.66, 2.1, 0.05, DOOR, sx * 0.34, 1.07, 0);
    house.box(0.44, 0.95, 0.02, GLASS_DARK, sx * 0.34, 1.5, 0.03, 0, 0, 0, { even: true });
    house.box(0.6, 0.16, 0.02, STEEL_LIGHT, sx * 0.34, 0.12, 0.03);
    house.box(0.03, 0.32, 0.04, STEEL_LIGHT, sx * 0.08, 1.05, 0.05);
  }
  house.box(1.54, 0.1, 0.12, WINDOW_FRAME, 0, 2.2, 0.03);
  house.at();
  solid.box(1.7, 0.05, 0.36, STONE, 0, y, face - 0.18);
  // 창: 앞면 둘(꽃상자), 옆면 하나씩
  windowAt(house, glow, -3.55, y + 1.7, face, Math.PI, 1.5, 1.05, { flowers: true, seed: 3 });
  windowAt(house, glow, 3.55, y + 1.7, face, Math.PI, 1.5, 1.05, { flowers: true, seed: 7 });
  windowAt(house, glow, -5.5, y + 1.75, hz, -Math.PI / 2, 1.4, 1.0);
  windowAt(house, glow, 5.5, y + 1.75, hz, Math.PI / 2, 1.4, 1.0);
  // 모임지붕(처마가 0.6m 나온다)과 뒤쪽 모서리의 선홈통, 굴뚝
  hipRoof(roof, house, 0, hz, y + 3.5, y + 5.3, 6.1, 3.85, "x");
  // 선홈통: 물받이에서 벽 모서리로 꺾여 내려온다.
  for (const sx of [-1, 1]) {
    strut(house, [sx * 5.85, y + 3.42, hz + 3.91], [sx * 5.85, y + 3.15, hz + 3.45], 0.045, 6, STEEL_LIGHT);
    strut(house, [sx * 5.85, y + 3.18, hz + 3.45], [sx * 5.85, y + 0.05, hz + 3.45], 0.045, 6, STEEL_LIGHT);
  }
  house.box(0.5, 1.0, 0.5, STONE, 2.8, y + 4.95, 139.1);
  house.box(0.62, 0.08, 0.62, STEEL_DARK, 2.8, y + 5.49, 139.1);
}

/** 위 승강장: 비탈 위로 내민 데크를 받치는 기둥과 보, 옆의 작은 집. */
export function buildUpperBuildings(solid: Kit, house: Kit, roof: Kit, glow: Batch): void {
  const y = UPPER_Y;
  const xs = [-6.8, 0, 6.8];
  const zs = [-115.2, -121.6, -128];
  const column = octSlab(0.33, 0.33, 0.1, y - 14.3, y - 1.0);
  for (const z of zs) {
    for (const x of xs) {
      solid.add(column.clone(), CONCRETE, x, 0, z);
      solid.add(octSlab(0.46, 0.46, 0.14, y - 1.0, y - 0.8), CONCRETE_DARK, x, 0, z);
      // 땅 위의 기초(땅에 묻힌 아래 단과 모를 깎은 윗단)
      const g = groundAt(x, z);
      solid.add(octSlab(0.66, 0.66, 0.2, g - 0.45, g + 0.22), CONCRETE_DARK, x, 0, z);
      solid.add(octSlab(0.5, 0.5, 0.16, g + 0.22, g + 0.38), CONCRETE_DARK, x, 0, z, 0, 0, 0, { tone: 1.05 });
    }
    // 가로 보(아래 모서리를 조금 어둡게)
    solid.box(14.6, 0.5, 0.48, CONCRETE, 0, y - 0.55, z);
    solid.box(14.6, 0.06, 0.4, CONCRETE_DARK, 0, y - 0.82, z);
  }
  column.dispose();
  // 세로 보
  for (const x of xs) solid.box(0.42, 0.42, 14.2, CONCRETE, x, y - 0.6, -121.6, 0, 0, 0, { tone: 0.96 });
  // 앞쪽 두 줄의 연결보와 쇠 가새(땅이 낮은 앞쪽만)
  for (const x of xs) solid.box(0.32, 0.36, 5.74, CONCRETE_DARK, x, y - 3.2, -118.4);
  solid.box(13.6, 0.36, 0.32, CONCRETE_DARK, 0, y - 3.2, -115.2);
  for (let i = 0; i < 2; i++) {
    const xa = xs[i] + 0.34;
    const xb = xs[i + 1] - 0.34;
    strut(solid, [xa, y - 3.45, -115.2], [xb, y - 5.4, -115.2], 0.055, 6, STEEL_DARK);
    strut(solid, [xb, y - 3.45, -115.2], [xa, y - 5.4, -115.2], 0.055, 6, STEEL_DARK);
  }

  // ---------- 옆의 작은 집 ----------
  const hx = 11.5;
  const hz = -131.3;
  solid.box(4.32, 1.9, 3.72, STONE, hx, y - 0.55, hz);
  house.box(4.2, 2.55, 3.6, WALL, hx, y + 0.4 + 1.275, hz);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) house.box(0.26, 2.55, 0.26, WALL_TRIM, hx + sx * 2.1, y + 1.675, hz + sz * 1.8);
  }
  house.box(4.44, 0.15, 3.84, WALL_TRIM, hx, y + 3.025, hz);
  windowAt(house, glow, hx - 2.1, y + 1.75, hz, -Math.PI / 2, 1.4, 1.0, { flowers: true, seed: 11 });
  windowAt(house, glow, hx, y + 1.8, hz + 1.8, 0, 1.0, 0.9);
  hipRoof(roof, house, hx, hz, y + 3.1, y + 4.45, 2.5, 2.2, "x");
  strut(house, [hx + 2.4, y + 3.02, hz + 2.26], [hx + 2.4, y + 2.78, hz + 1.96], 0.04, 6, STEEL_LIGHT);
  strut(house, [hx + 2.4, y + 2.8, hz + 1.96], [hx + 2.4, y - 1.4, hz + 1.96], 0.04, 6, STEEL_LIGHT);
}
