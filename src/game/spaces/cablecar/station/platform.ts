import * as THREE from "three";
import { mulberry32 } from "@/game/core/math";
import { strut, type Kit } from "../kit";
import { DECK, RIDE_X } from "../world";
import {
  BRAND_GREEN,
  DECK_GAP,
  FASCIA,
  FASCIA_CAP,
  HAZARD,
  PAVER,
  PLANKS,
  RAIL_BASE,
  RAIL_POST,
  RAIL_WOOD,
  SAFETY_LINE,
  STEEL_DARK,
  TACTILE,
} from "./palette";

/**
 * 18차 디자인 보완(승강장): 승강장 바닥과 난간.
 * 예전 바닥은 색이 번갈아 칠해진 긴 판 열 장, 난간은 기둥과 가로대 두 줄이었다. 이번에는
 * - 바닥: 객차 쪽으로 뻗은 나무 널. 널마다 색이 조금씩 다르고 이음매가 엇갈리며, 널 사이 틈으로 어두운 바닥판이 보인다.
 * - 타는 곳 끝: 회색 보도블록, 노란 점자블록 두 줄(문 앞에는 오돌토돌한 점), 아이보리 안전선, 쇠로 덮은 모서리
 * - 테두리: 나무 띠와 그 위의 쇠 모서리
 * - 난간: 바닥판을 문 기둥, 나무 손잡이, 가로대 두 줄과 가는 살. 모서리와 끝에는 초록 모자를 쓴 굵은 기둥,
 *   타는 문 양옆에는 노란 띠를 두른 문기둥
 * 바닥의 높이(난간 안쪽은 승강장 높이 그대로)와 걷는 범위, 난간의 자리(위 가로대 1.05m)는 그대로다.
 */

/** 바닥 위에 눕힌 판(윗면만). 널·블록처럼 위에서만 보이는 것은 삼각형 두 개로 충분하다. */
function tile(kit: Kit, w: number, d: number, color: THREE.ColorRepresentation, x: number, y: number, z: number, tone = 1): void {
  kit.plane(w, d, color, x, y, z, 0, -Math.PI / 2, 0, { tone });
}

/** 승강장 바닥. dir = 1 아래, -1 위. 바닥 높이 y. */
export function buildDeck(solid: Kit, dir: 1 | -1, y: number, seed: number): void {
  const rng = mulberry32(seed);
  const length = DECK.back - DECK.edge;
  const hw = DECK.halfWidth;
  /** u: 타는 곳 끝에서 안쪽으로 잰 거리 → z */
  const zOf = (u: number) => dir * (DECK.edge + u);
  const FRONT = 1.04;

  // 바닥판: 앞쪽(블록 아래)은 회색, 널 아래는 짙은 갈색. 윗면이 바닥보다 2cm 낮아 틈이 그늘진 줄눈이 된다.
  solid.box(hw * 2, 0.28, FRONT, "#77736C", 0, y - 0.162, zOf(FRONT / 2));
  solid.box(hw * 2, 0.28, length - FRONT, DECK_GAP, 0, y - 0.162, zOf((FRONT + length) / 2));

  // 맨 앞 줄의 회색 보도블록
  const pavers = 27;
  const pitch = (hw * 2) / pavers;
  for (let i = 0; i < pavers; i++) {
    tile(solid, pitch - 0.022, 0.26, PAVER, -hw + pitch * (i + 0.5), y, zOf(0.155), 0.95 + rng() * 0.08);
  }
  // 노란 점자블록 두 줄. 타는 문 앞(객차의 문 자리)에는 점을 올린다.
  const tiles = 54;
  const tp = (hw * 2) / tiles;
  for (const u of [0.455, 0.765]) {
    for (let i = 0; i < tiles; i++) {
      const x = -hw + tp * (i + 0.5);
      tile(solid, tp - 0.018, 0.29, TACTILE, x, y, zOf(u), 0.96 + rng() * 0.06);
      if (Math.abs(x - RIDE_X) < 1.25) {
        for (const ox of [-0.09, 0, 0.09]) {
          for (const oz of [-0.09, 0, 0.09]) {
            solid.add(new THREE.ConeGeometry(0.028, 0.014, 4, 1, true), TACTILE, x + ox, y + 0.007, zOf(u + oz), Math.PI / 4, 0, 0, { tone: 1.06 });
          }
        }
      }
    }
  }
  // 안전선: 점자블록 바로 안쪽의 아이보리 줄
  tile(solid, hw * 2, 0.08, SAFETY_LINE, 0, y, zOf(0.98));

  // 나무 널: 객차 쪽으로 뻗고, 이음매가 줄마다 엇갈린다.
  const lanes = 51;
  const lp = (hw * 2) / lanes;
  for (let i = 0; i < lanes; i++) {
    const x = -hw + lp * (i + 0.5);
    let u = FRONT;
    // 첫 널의 길이를 줄마다 다르게 해서 이음매가 한 줄로 서지 않게 한다.
    let next = FRONT + 0.6 + rng() * 2.6;
    while (u < length - 0.01) {
      const end = Math.min(next, length);
      const color = PLANKS[Math.floor(rng() * PLANKS.length)];
      tile(solid, lp - 0.022, end - u - 0.02, color, x, y, zOf((u + end) / 2), 0.95 + rng() * 0.09);
      u = end;
      next = u + 2.2 + rng() * 2.4;
    }
  }

  // 테두리: 나무 띠와 그 위를 덮은 쇠 모서리(타는 곳 끝은 발이 걸리지 않게 1cm 남짓만 솟는다).
  const W = hw + 0.11;
  solid.box(W * 2, 0.42, 0.11, FASCIA, 0, y - 0.24, zOf(-0.055));
  solid.box(W * 2 + 0.02, 0.042, 0.15, FASCIA_CAP, 0, y - 0.009, zOf(-0.035));
  solid.box(W * 2, 0.42, 0.11, FASCIA, 0, y - 0.24, zOf(length + 0.055));
  solid.box(W * 2 + 0.02, 0.042, 0.15, FASCIA_CAP, 0, y - 0.009, zOf(length + 0.035));
  for (const s of [-1, 1]) {
    solid.box(0.11, 0.42, length + 0.22, FASCIA, s * (hw + 0.055), y - 0.24, zOf(length / 2));
    solid.box(0.15, 0.042, length + 0.24, FASCIA_CAP, s * (hw + 0.035), y - 0.009, zOf(length / 2));
    // 테두리 띠를 붙잡는 볼트 머리(멀리서는 점선처럼 보인다)
    for (let u = 0.6; u < length; u += 3.2) solid.box(0.02, 0.05, 0.05, STEEL_DARK, s * (hw + 0.115), y - 0.2, zOf(u));
  }
}

interface RunOptions {
  /** 처음·끝 자리에 굵은 기둥(모서리)을 세운다. false 면 기둥을 세우지 않는다(옆 난간의 모서리 기둥과 겹치지 않게). */
  start: "newel" | "gate" | "none";
  end: "newel" | "gate" | "none";
}

/** 굵은 기둥: 모서리와 끝. 손잡이보다 조금 높고 초록 모자를 쓴다. */
function newel(kit: Kit, x: number, y: number, z: number): void {
  kit.box(0.16, 0.03, 0.16, RAIL_BASE, x, y + 0.015, z);
  kit.box(0.11, 1.12, 0.11, RAIL_POST, x, y + 0.59, z);
  kit.box(0.135, 0.03, 0.135, RAIL_POST, x, y + 1.155, z, 0, 0, 0, { tone: 0.92 });
  kit.add(new THREE.ConeGeometry(0.1, 0.09, 4, 1), BRAND_GREEN, x, y + 1.215, z, Math.PI / 4);
}

/** 타는 문 양옆의 문기둥: 노란 띠를 둘러 멀리서도 문 자리가 보이게 한다. */
function gatePost(kit: Kit, x: number, y: number, z: number): void {
  kit.box(0.2, 0.03, 0.2, RAIL_BASE, x, y + 0.015, z);
  kit.box(0.13, 1.2, 0.13, RAIL_POST, x, y + 0.63, z);
  for (const h of [0.86, 1.02]) kit.box(0.136, 0.07, 0.136, HAZARD, x, y + h, z);
  kit.add(new THREE.ConeGeometry(0.115, 0.1, 4, 1), BRAND_GREEN, x, y + 1.28, z, Math.PI / 4);
}

/** 축과 나란한 난간 한 줄. */
export function railRun(kit: Kit, x0: number, z0: number, x1: number, z1: number, y: number, options: RunOptions): void {
  const length = Math.hypot(x1 - x0, z1 - z0);
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  const ux = (x1 - x0) / length;
  const uz = (z1 - z0) / length;
  const posts = Math.max(1, Math.round(length / 2.0));
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    const x = x0 + (x1 - x0) * t;
    const z = z0 + (z1 - z0) * t;
    const kind = i === 0 ? options.start : i === posts ? options.end : "post";
    if (kind === "newel") newel(kit, x, y, z);
    else if (kind === "gate") gatePost(kit, x, y, z);
    else if (kind === "post") {
      kit.box(0.13, 0.025, 0.13, RAIL_BASE, x, y + 0.0125, z);
      kit.box(0.08, 1.02, 0.08, RAIL_POST, x, y + 0.51, z);
    }
  }
  // 손잡이(나무)는 모서리에서 옆 난간의 손잡이 안쪽 면까지만 뻗어, 윗면이 겹쳐 깜빡이지 않게 한다.
  const trimStart = options.start === "none" ? 0.06 : -0.05;
  const trimEnd = options.end === "none" ? 0.06 : -0.05;
  const a = trimStart;
  const b = length - trimEnd;
  const span = b - a;
  const cx = x0 + ux * (a + span / 2);
  const cz = z0 + uz * (a + span / 2);
  const bar = (h: number, thick: number, width: number, color: THREE.ColorRepresentation, inset = 0) => {
    const l = span - inset * 2;
    if (alongX) kit.box(l, thick, width, color, cx, y + h, cz);
    else kit.box(width, thick, l, color, cx, y + h, cz);
  };
  bar(1.05, 0.06, 0.1, RAIL_WOOD);
  bar(0.56, 0.045, 0.04, RAIL_POST, 0.06);
  bar(0.12, 0.04, 0.045, RAIL_POST, 0.06);
  // 가는 살: 기둥 사이를 고르게 채운다(기둥 자리는 비운다).
  const segment = length / posts;
  const per = Math.max(2, Math.round(segment / 0.34));
  for (let i = 0; i < posts; i++) {
    for (let k = 1; k < per; k++) {
      const d = segment * (i + k / per);
      const x = x0 + ux * d;
      const z = z0 + uz * d;
      strut(kit, [x, y + 0.14, z], [x, y + 1.02, z], 0.013, 4, RAIL_POST, { tone: 0.97 });
    }
  }
}

/** 승강장 하나의 난간 네 변. backGap > 0 이면 뒤쪽 가운데를 그 반폭만큼 비운다(아래 승강장의 대합실 문). */
export function buildRailings(kit: Kit, dir: 1 | -1, y: number, backGap: number): void {
  const edge = dir * DECK.edge;
  const back = dir * DECK.back;
  const rx = DECK.halfWidth - 0.2;
  const fz = edge + dir * 0.15;
  const bz = back - dir * 0.15;
  // 옆 두 줄: 모서리 기둥을 세운다.
  railRun(kit, -rx, fz, -rx, bz, y, { start: "newel", end: "newel" });
  railRun(kit, rx, fz, rx, bz, y, { start: "newel", end: "newel" });
  // 앞쪽: 타는 객차의 문 자리만 열어 두고, 양옆에 문기둥을 세운다.
  railRun(kit, -rx, fz, RIDE_X - 1.3, fz, y, { start: "none", end: "gate" });
  railRun(kit, RIDE_X + 1.3, fz, rx, fz, y, { start: "gate", end: "none" });
  // 뒤쪽
  if (backGap > 0) {
    railRun(kit, -rx, bz, -backGap, bz, y, { start: "none", end: "newel" });
    railRun(kit, backGap, bz, rx, bz, y, { start: "newel", end: "none" });
  } else {
    railRun(kit, -rx, bz, rx, bz, y, { start: "none", end: "none" });
  }
}
