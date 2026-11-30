import * as THREE from "three";
import { beam, Kit, octSlab } from "../kit";
import { HANG, LINE_X, WHEEL_Z } from "../world";
import { BOLT, BRAND_GREEN, HAZARD, MACHINE, MACHINE_DARK, RUBBER, STEEL, STEEL_DARK, STEEL_LIGHT, WHEEL, WHEEL_DARK } from "./palette";

/**
 * 18차 디자인 보완(승강장): 줄을 돌리는 큰 바퀴와 그것을 매단 문형 구조.
 * 예전에는 각기둥 두 개와 상자 보 하나, 납작한 고리에 막대 세 개를 엇갈려 놓은 바퀴였다. 이번에는
 * - 기둥: H형강(앞뒤 날개판과 가운데 판, 일정한 간격의 보강판), 바닥판과 앵커 볼트
 * - 보: 위아래 현재 사이를 수직재와 사재로 엮은 트러스, 기둥과 보를 잇는 버팀대
 * - 구동부: 보 가운데에 매달린 아이보리 감속기와 초록 전동기, 배전함, 바퀴로 내려가는 축과 이음매
 * - 큰 바퀴: 줄이 물리는 고무 홈과 위아래 테두리, I형 바퀴살 여덟 개와 안쪽 테, 볼트를 두른 굴대와 초록 굴대 덮개
 * 기둥의 자리(충돌체 x=±7.5)와 바퀴의 높이·크기(줄이 감기는 반지름 = 줄 간격의 절반)는 그대로다.
 */

const POST_X = 7.5;
/** 트러스 아래·위 현재의 가운데 높이(승강장 바닥 기준). */
const CHORD_LOW = 7.62;
const CHORD_HIGH = 8.42;
const POST_TOP = 8.54;

/** 문형 구조와 구동부(움직이지 않는 부분). dir = 1 아래, -1 위. */
export function buildGantry(frame: Kit, dir: 1 | -1, y: number): void {
  const wz = dir * WHEEL_Z;
  // ---------- 기둥 ----------
  for (const s of [-1, 1]) {
    const x = s * POST_X;
    const h = POST_TOP - 0.05;
    frame.box(0.62, 0.05, 0.56, STEEL_DARK, x, y + 0.025, wz);
    for (const bx of [-0.23, 0.23]) {
      for (const bz of [-0.2, 0.2]) frame.cyl(0.032, 0.032, 0.07, 6, BOLT, x + bx, y + 0.085, wz + bz);
    }
    // 날개판 두 장(앞뒤)과 가운데 판
    for (const fz of [-0.17, 0.17]) frame.box(0.42, h, 0.05, STEEL, x, y + 0.05 + h / 2, wz + fz);
    frame.box(0.05, h, 0.29, STEEL, x, y + 0.05 + h / 2, wz, 0, 0, 0, { tone: 0.9 });
    // 보강판: 가운데 판 양쪽에 일정한 간격으로
    for (let sy = 1.2; sy < h - 0.4; sy += 1.45) {
      for (const sx of [-0.11, 0.11]) frame.box(0.17, 0.025, 0.29, STEEL, x + sx, y + sy, wz, 0, 0, 0, { tone: 0.95 });
    }
    // 기둥 머리판
    frame.box(0.5, 0.05, 0.46, STEEL_DARK, x, y + POST_TOP + 0.025, wz);
    // 버팀대: 기둥 옆구리에서 아래 현재로 비스듬히
    const inner = x - s * 0.21;
    beam(frame, [inner, y + 6.05, wz], [s * 5.55, y + CHORD_LOW - 0.09, wz], 0.22, 0.14, STEEL);
    frame.box(0.04, 0.42, 0.3, STEEL_DARK, inner - s * 0.02, y + 6.15, wz);
  }
  // ---------- 트러스 보 ----------
  const span = POST_X * 2 - 0.42;
  for (const cy of [CHORD_LOW, CHORD_HIGH]) {
    frame.box(span, 0.2, 0.36, STEEL, 0, y + cy, wz);
    // 현재의 아래 날개(조금 넓고 어둡게)
    frame.box(span, 0.035, 0.4, STEEL_DARK, 0, y + cy - 0.1, wz);
  }
  const panels = 12;
  const px = span / panels;
  for (let k = 0; k <= panels; k++) {
    const x = -span / 2 + px * k;
    frame.box(0.1, CHORD_HIGH - CHORD_LOW - 0.2, 0.16, STEEL, x, y + (CHORD_LOW + CHORD_HIGH) / 2, wz, 0, 0, 0, { tone: 0.94 });
    if (k < panels) {
      const up = k % 2 === 0;
      const xa = x;
      const xb = x + px;
      beam(frame, [xa, y + (up ? CHORD_LOW + 0.1 : CHORD_HIGH - 0.1), wz], [xb, y + (up ? CHORD_HIGH - 0.1 : CHORD_LOW + 0.1), wz], 0.14, 0.08, STEEL, { tone: 0.9 });
    }
  }
  // ---------- 구동부 ----------
  // 보 가운데에 매단 판 두 장 → 감속기(아이보리, 초록 띠) → 축과 이음매 → 큰 바퀴의 굴대
  for (const hx of [-0.62, 0.62]) frame.box(0.07, 0.36, 0.72, STEEL_DARK, hx, y + CHORD_LOW - 0.28, wz);
  frame.add(octSlab(0.78, 0.56, 0.16, y + 6.56, y + 7.2), MACHINE, 0, 0, wz);
  frame.add(octSlab(0.8, 0.58, 0.17, y + 6.82, y + 6.92), BRAND_GREEN, 0, 0, wz);
  frame.add(octSlab(0.72, 0.5, 0.14, y + 7.2, y + 7.25), MACHINE_DARK, 0, 0, wz);
  // 감속기 앞뒤 면의 방열 갈비
  for (const rx of [-0.45, -0.15, 0.15, 0.45]) {
    for (const sz of [-1, 1]) frame.box(0.04, 0.26, 0.04, MACHINE_DARK, rx, y + 7.04, wz + sz * 0.575);
  }
  // 전동기: 옆으로 누운 초록 통과 냉각 날개, 끝 덮개
  frame.cyl(0.27, 0.27, 0.78, 12, BRAND_GREEN, 1.17, y + 6.88, wz, 0, 0, Math.PI / 2);
  for (const fx of [0.95, 1.1, 1.25, 1.4]) frame.cyl(0.3, 0.3, 0.035, 12, STEEL_DARK, fx, y + 6.88, wz, 0, 0, Math.PI / 2);
  frame.cyl(0.2, 0.22, 0.08, 12, STEEL_LIGHT, 1.6, y + 6.88, wz, 0, 0, Math.PI / 2);
  frame.box(0.5, 0.06, 0.46, STEEL_DARK, 1.17, y + 6.58, wz);
  // 배전함과 노란 경고 띠
  // (감속기 옆면에 붙인다)
  frame.box(0.42, 0.52, 0.26, MACHINE, -0.99, y + 6.86, wz);
  frame.box(0.44, 0.06, 0.28, HAZARD, -0.99, y + 7.05, wz);
  for (const sz of [-1, 1]) frame.box(0.3, 0.02, 0.02, STEEL_DARK, -0.99, y + 6.72, wz + sz * 0.14);
  // 축(움직이지 않는 덮개)과 이음매, 베어링 고리
  frame.cyl(0.15, 0.15, 0.62, 10, STEEL_LIGHT, 0, y + HANG + 0.52, wz);
  frame.cyl(0.25, 0.25, 0.08, 10, STEEL_DARK, 0, y + HANG + 0.42, wz);
  frame.cyl(0.24, 0.27, 0.14, 10, STEEL, 0, y + 6.49, wz);
}

/** 큰 바퀴(움직이는 부분, 원점은 바퀴 가운데). 아래·위 승강장이 같은 모양을 함께 쓴다. */
export function buildBullWheel(): THREE.BufferGeometry {
  const kit = new Kit();
  const v = (r: number, h: number) => new THREE.Vector2(r, h);
  const R = LINE_X;
  // 테: 위아래 테두리 사이가 오목하게 파여 줄이 물린다. 홈은 고무를 댄 어두운 색이다.
  kit.add(
    new THREE.LatheGeometry(
      [v(R - 0.2, -0.13), v(R + 0.08, -0.13), v(R + 0.13, -0.1), v(R + 0.13, -0.065), v(R + 0.03, -0.048)],
      36,
    ),
    WHEEL,
  );
  kit.add(new THREE.LatheGeometry([v(R + 0.03, -0.048), v(R - 0.045, -0.02), v(R - 0.05, 0), v(R - 0.045, 0.02), v(R + 0.03, 0.048)], 36), RUBBER);
  kit.add(
    new THREE.LatheGeometry([v(R + 0.03, 0.048), v(R + 0.13, 0.065), v(R + 0.13, 0.1), v(R + 0.08, 0.13), v(R - 0.2, 0.13), v(R - 0.2, -0.13)], 36),
    WHEEL,
  );
  // 바퀴살: 위아래 날개가 있는 I형 여덟 개
  const spokes = 8;
  const inner = 0.62;
  const outer = R - 0.19;
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * Math.PI * 2 + Math.PI / spokes;
    const c = Math.cos(a);
    const s = Math.sin(a);
    beam(kit, [c * inner, 0, s * inner], [c * outer, 0, s * outer], 0.05, 0.2, WHEEL_DARK);
    for (const fy of [-0.1, 0.1]) beam(kit, [c * inner, fy, s * inner], [c * outer, fy, s * outer], 0.15, 0.03, WHEEL);
    // 테와 만나는 곳의 덧판
    beam(kit, [c * (outer - 0.32), 0, s * (outer - 0.32)], [c * outer, 0, s * outer], 0.11, 0.17, WHEEL_DARK, { tone: 0.95 });
    // 안쪽 테: 이웃한 살을 잇는 짧은 보
    const b = a + (Math.PI * 2) / spokes;
    const ri = 1.78;
    beam(kit, [c * ri, 0, s * ri], [Math.cos(b) * ri, 0, Math.sin(b) * ri], 0.06, 0.13, WHEEL_DARK);
  }
  // 굴대: 위아래 테두리판과 볼트, 아래에 초록 덮개
  kit.cyl(0.55, 0.55, 0.4, 12, STEEL_LIGHT, 0, 0, 0);
  for (const fy of [-0.2, 0.2]) kit.cyl(0.68, 0.68, 0.05, 12, WHEEL_DARK, 0, fy, 0);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    kit.cyl(0.035, 0.035, 0.05, 6, BOLT, Math.cos(a) * 0.61, 0.245, Math.sin(a) * 0.61);
  }
  kit.add(new THREE.ConeGeometry(0.36, 0.24, 10, 1), BRAND_GREEN, 0, -0.34, 0, 0, Math.PI);
  return kit.build();
}
