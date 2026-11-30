import { beam, octSlab, strut, type Kit, type P3 } from "../kit";
import { cableY, groundAt, LINE_X } from "../world";
import { CONCRETE_DARK, HAZARD, PYLON_BRACE, PYLON_DECK, PYLON_LEG, RUBBER, SHEAVE_PLATE, STEEL, STEEL_DARK, STEEL_LIGHT } from "./palette";

/**
 * 18차 디자인 보완(철탑): 줄 사이의 철탑 두 개.
 * 예전에는 네모뿔 기둥 하나, 그 위의 상자 팔, 줄 위를 누르는 상자와 바퀴 두 개였다. 이번에는
 * - 탑: 아래가 넓고 위가 좁은 네 다리, 층마다 가로재와 X자 가새로 엮은 격자 탑. 다리마다 콘크리트 기초와 바닥판
 * - 머리: 탑 꼭대기의 트러스 팔 두 줄과 그 위의 정비 발판(발판 테두리, 가운데 난간), 탑 앞면을 따라 오르는 사다리
 * - 받침 바퀴: 줄 아래에서 줄을 받치는 바퀴 세 개짜리 받침(노란 옆판, 고무 홈, 바깥 테두리), 그 받침을 세운 기둥
 *
 * 객차와 부딪치지 않게 한 것(객차는 고친 모양 그대로, 줄의 높이 cableY 를 따라 기울지 않고 움직인다):
 * - 예전 바퀴는 줄 위에 있어서 객차가 철탑을 지날 때 객차의 바퀴와 몇 cm 씩 겹쳤다. 받침 바퀴를 줄 아래로 옮겼다.
 * - 객차의 바퀴(줄 위)는 철탑을 지날 때 오르막 쪽 바퀴가 줄보다 낮아진다(객차가 기울지 않으므로). 그래서 받침 바퀴를
 *   철탑 꼭대기에서 오르막 쪽(-z, 경사가 완만한 쪽)으로 0.5m 부터 두고, 홈 바닥을 줄에서 2cm 띄웠다.
 * - 바퀴의 바깥 테두리는 객차 바퀴(줄 중심에서 ±4.2cm)와 집게 턱(±5.25cm 바깥) 사이(±4.3~5.1cm)에 두어,
 *   줄의 아랫부분을 감싸 보이면서도 어느 것과도 겹치지 않는다. 숫자로 확인한 값이다(작업 기록 참고).
 * - 팔과 발판은 줄보다 1.1m 아래, 바깥쪽으로 줄에서 0.3m 까지만 뻗는다. 객차의 매달기 팔은 줄의 바깥쪽 0.55m 로 올라간다.
 * 철탑의 자리(z)와 줄의 길(cableY), 타는 시간은 그대로다.
 */

const ROPE_R = 0.045;
export const SHEAVE = {
  /** 홈 바닥의 반지름 */
  radius: 0.14,
  /** 줄 아랫면과 홈 바닥 사이 */
  gap: 0.02,
  /** 바깥 테두리가 홈 바닥보다 큰 만큼 */
  lip: 0.05,
  /** 고무 홈의 반폭 */
  tread: 0.027,
  /** 바깥 테두리의 안쪽·바깥쪽(줄 중심에서) */
  lipIn: 0.043,
  lipOut: 0.051,
  /** 옆판의 안쪽·바깥쪽 */
  plateIn: 0.054,
  plateOut: 0.07,
  /** 첫 바퀴가 꼭대기에서 오르막 쪽으로 떨어진 거리와 바퀴 사이 */
  start: 0.5,
  step: 0.36,
  count: 3,
} as const;

/** 철탑 하나의 받침 바퀴 자리(z, 굴대 높이). 아래·위 철탑 모두 오르막은 -z 쪽이다. */
export function sheaveCenters(zp: number): { z: number; y: number }[] {
  const out: { z: number; y: number }[] = [];
  for (let i = 0; i < SHEAVE.count; i++) {
    const z = zp - (SHEAVE.start + SHEAVE.step * i);
    out.push({ z, y: cableY(z) - ROPE_R - SHEAVE.gap - SHEAVE.radius });
  }
  return out;
}

/** 옆판의 양 끝(굴대 선을 앞뒤로 0.2m 늘린다)과 높이(굴대 선 기준 아래 0.095 ~ 위 0.035). */
export function sheavePlate(zp: number): { z0: number; y0: number; z1: number; y1: number; below: number; above: number } {
  const c = sheaveCenters(zp);
  const a = c[0];
  const b = c[c.length - 1];
  const slope = (b.y - a.y) / (b.z - a.z);
  const z0 = a.z + 0.2;
  const z1 = b.z - 0.2;
  return { z0, y0: a.y + slope * (z0 - a.z), z1, y1: a.y + slope * (z1 - a.z), below: 0.095, above: 0.035 };
}

/** 팔(트러스)과 발판의 높이: 꼭대기의 줄 높이 기준. */
export const HEAD = { armTop: -1.1, armBottom: -1.55, reach: LINE_X + 0.3, front: 0.45, back: -0.86, deckFront: 0.62, deckBack: -1.0 } as const;

const BASE = 1.35;
const TOP = 0.5;

/** 받침 하나(줄 x 위치에 하나씩). */
function sheaveTrain(kit: Kit, x: number, zp: number, armTop: number): void {
  const centers = sheaveCenters(zp);
  for (const c of centers) {
    kit.cyl(SHEAVE.radius, SHEAVE.radius, SHEAVE.tread * 2, 8, RUBBER, x, c.y, c.z, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) {
      const lx = s * (SHEAVE.lipIn + SHEAVE.lipOut) * 0.5;
      kit.cyl(SHEAVE.radius + SHEAVE.lip, SHEAVE.radius + SHEAVE.lip, SHEAVE.lipOut - SHEAVE.lipIn, 10, STEEL_LIGHT, x + lx, c.y, c.z, 0, 0, Math.PI / 2);
    }
    kit.cyl(0.022, 0.022, SHEAVE.plateOut * 2 + 0.02, 6, STEEL_DARK, x, c.y, c.z, 0, 0, Math.PI / 2);
  }
  const p = sheavePlate(zp);
  const mid = (p.above - p.below) / 2;
  const h = p.above + p.below;
  for (const s of [-1, 1]) {
    const px = x + s * (SHEAVE.plateIn + SHEAVE.plateOut) * 0.5;
    beam(kit, [px, p.y0 + mid, p.z0], [px, p.y1 + mid, p.z1], SHEAVE.plateOut - SHEAVE.plateIn, h, SHEAVE_PLATE);
  }
  // 흔들 받침의 굴대와 U자 받침, 발판까지 내려가는 기둥(가운데 바퀴 아래)
  const m = centers[Math.floor(centers.length / 2)];
  const pivot = m.y - 0.13;
  kit.cyl(0.032, 0.032, SHEAVE.plateOut * 2 + 0.03, 8, STEEL_DARK, x, pivot + 0.05, m.z, 0, 0, Math.PI / 2);
  kit.box(SHEAVE.plateOut * 2 + 0.02, 0.05, 0.16, SHEAVE_PLATE, x, pivot, m.z, 0, 0, 0, { tone: 0.9 });
  kit.box(0.1, pivot - armTop, 0.12, STEEL, x, (pivot + armTop) / 2, m.z);
  kit.box(0.2, 0.03, 0.2, STEEL_DARK, x, armTop + 0.055, m.z);
}

/** 철탑 하나. 격자 탑과 머리는 pylon(카메라 가까이에서 비치는 재질), 기초는 solid 에 넣는다. */
export function buildPylon(pylon: Kit, solid: Kit, zp: number): void {
  const top = cableY(zp);
  const armTop = top + HEAD.armTop;
  const armBottom = top + HEAD.armBottom;
  const head = armBottom;

  // ---------- 다리와 기초 ----------
  const legs: { base: P3; top: P3 }[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const bx = sx * BASE;
      const bz = zp + sz * BASE;
      const g = groundAt(bx, bz);
      solid.add(octSlab(0.42, 0.42, 0.1, g - 0.6, g + 0.25), CONCRETE_DARK, bx, 0, bz);
      solid.add(octSlab(0.32, 0.32, 0.08, g + 0.25, g + 0.36), CONCRETE_DARK, bx, 0, bz, 0, 0, 0, { tone: 1.06 });
      pylon.box(0.36, 0.035, 0.36, STEEL_DARK, bx, g + 0.378, bz);
      legs.push({ base: [bx, g + 0.395, bz], top: [sx * TOP, head, zp + sz * TOP] });
    }
  }
  for (const leg of legs) strut(pylon, leg.base, leg.top, 0.11, 4, PYLON_LEG);
  const legAt = (i: number, y: number): P3 => {
    const { base, top: t } = legs[i];
    const f = (y - base[1]) / (t[1] - base[1]);
    return [base[0] + (t[0] - base[0]) * f, y, base[2] + (t[2] - base[2]) * f];
  };
  // 네 면: 다리 번호 [-x-z, -x+z, +x-z, +x+z] = [0,1,2,3]
  const faces: [number, number][] = [
    [1, 3],
    [3, 2],
    [2, 0],
    [0, 1],
  ];
  const lowest = Math.max(...legs.map((l) => l.base[1])) + 0.7;
  const panels = Math.max(3, Math.round((head - lowest) / 2.3));
  const levels: number[] = [];
  for (let k = 0; k <= panels; k++) {
    // 위로 갈수록 칸이 조금씩 낮아진다(탑이 가늘어지는 것과 맞춘다).
    const t = k / panels;
    levels.push(lowest + (head - lowest) * (t * 0.82 + t * t * 0.18));
  }
  for (const [a, b] of faces) {
    for (let k = 0; k <= panels; k++) {
      strut(pylon, legAt(a, levels[k]), legAt(b, levels[k]), k === panels ? 0.07 : 0.05, 4, PYLON_BRACE);
      if (k < panels) {
        strut(pylon, legAt(a, levels[k]), legAt(b, levels[k + 1]), 0.04, 4, PYLON_BRACE, { tone: 0.96 });
        strut(pylon, legAt(b, levels[k]), legAt(a, levels[k + 1]), 0.04, 4, PYLON_BRACE, { tone: 0.96 });
      }
    }
  }
  // 맨 아래 칸: 다리 밑동에서 첫 가로재까지 짧은 가새
  for (const [a, b] of faces) {
    strut(pylon, legs[a].base, legAt(b, levels[0]), 0.04, 4, PYLON_BRACE, { tone: 0.94 });
    strut(pylon, legs[b].base, legAt(a, levels[0]), 0.04, 4, PYLON_BRACE, { tone: 0.94 });
  }
  // 꼭대기의 평면 가새(머리가 비틀리지 않게)
  strut(pylon, legAt(0, head), legAt(3, head), 0.04, 4, PYLON_BRACE);
  strut(pylon, legAt(1, head), legAt(2, head), 0.04, 4, PYLON_BRACE);

  // ---------- 머리: 트러스 팔 두 줄 ----------
  const R = HEAD.reach;
  for (const fz of [HEAD.front, HEAD.back]) {
    const z = zp + fz;
    pylon.box(R * 2, 0.12, 0.14, STEEL, 0, armTop - 0.06, z);
    pylon.box(R * 2, 0.12, 0.14, STEEL, 0, armBottom + 0.06, z, 0, 0, 0, { tone: 0.92 });
    const n = 8;
    for (let k = 0; k <= n; k++) {
      const x = -R + ((R * 2) / n) * k;
      pylon.box(0.08, armTop - armBottom - 0.24, 0.1, STEEL, x, (armTop + armBottom) / 2, z, 0, 0, 0, { tone: 0.95 });
      if (k < n) {
        const xb = x + (R * 2) / n;
        const up = k < n / 2;
        beam(pylon, [x, up ? armBottom + 0.12 : armTop - 0.12, z], [xb, up ? armTop - 0.12 : armBottom + 0.12, z], 0.09, 0.06, STEEL, { tone: 0.9 });
      }
    }
  }
  // 두 팔을 잇는 보: 탑 다리 위, 줄 아래, 양 끝
  for (const x of [-R + 0.05, -LINE_X, -TOP, TOP, LINE_X, R - 0.05]) {
    pylon.box(0.1, 0.12, HEAD.front - HEAD.back, STEEL, x, armTop - 0.06, zp + (HEAD.front + HEAD.back) / 2, 0, 0, 0, { tone: 0.94 });
  }
  // 뒤 팔은 탑 머리보다 뒤에 있어서 아래에서 받친다.
  for (const sx of [-1, 1]) {
    pylon.box(0.1, 0.1, -HEAD.back - TOP + 0.1, STEEL, sx * TOP, armBottom + 0.05, zp + (HEAD.back - TOP) / 2);
    strut(pylon, legAt(sx < 0 ? 0 : 2, head - 1.3), [sx * TOP, armBottom, zp + HEAD.back], 0.04, 4, STEEL);
  }
  // 발판: 어두운 격자판과 테두리, 가운데 난간(받침 바퀴와 객차가 지나는 줄 아래는 비워 둔다)
  const deckZ = zp + (HEAD.deckFront + HEAD.deckBack) / 2;
  const deckD = HEAD.deckFront - HEAD.deckBack;
  pylon.box(R * 2, 0.04, deckD, PYLON_DECK, 0, armTop + 0.02, deckZ);
  for (let gx = -R + 0.55; gx < R; gx += 0.55) pylon.box(0.025, 0.012, deckD - 0.04, STEEL_DARK, gx, armTop + 0.046, deckZ);
  for (const ez of [HEAD.deckFront, HEAD.deckBack]) pylon.box(R * 2, 0.12, 0.03, STEEL, 0, armTop + 0.1, zp + ez - Math.sign(ez) * 0.015);
  for (const ex of [-R, R]) pylon.box(0.03, 0.12, deckD, STEEL, ex - Math.sign(ex) * 0.015, armTop + 0.1, deckZ);
  const railX = LINE_X - 0.5;
  for (const x of [-railX, -railX / 2, 0, railX / 2, railX]) strut(pylon, [x, armTop + 0.04, zp + HEAD.deckBack + 0.05], [x, armTop + 0.92, zp + HEAD.deckBack + 0.05], 0.025, 4, HAZARD);
  for (const h of [0.5, 0.92]) pylon.box(railX * 2, 0.04, 0.04, HAZARD, 0, armTop + h, zp + HEAD.deckBack + 0.05);

  // ---------- 받침 바퀴 ----------
  for (const x of [-LINE_X, LINE_X]) sheaveTrain(pylon, x, zp, armTop);

  // ---------- 사다리: 탑 앞면(아래 승강장 쪽, 올라가며 보이는 면)을 따라 ----------
  const out = 0.16;
  const g0 = groundAt(0, zp + BASE + out) + 0.05;
  const bottomZ = zp + BASE + out;
  const topZ = zp + TOP + out;
  const zAt = (y: number) => bottomZ + (topZ - bottomZ) * ((y - g0) / (armTop - g0));
  for (const sx of [-0.22, 0.22]) strut(pylon, [sx, g0, bottomZ], [sx, armTop + 0.9, topZ], 0.025, 4, STEEL_LIGHT);
  for (let y = g0 + 0.35; y < armTop + 0.05; y += 0.45) strut(pylon, [-0.22, y, zAt(y)], [0.22, y, zAt(y)], 0.018, 3, STEEL_LIGHT);
  // 사다리를 탑에 붙잡는 받침
  for (let y = g0 + 2.5; y < armTop - 1; y += 4.2) {
    const z = zAt(y);
    for (const sx of [-0.22, 0.22]) beam(pylon, [sx, y, z], [sx, y, z - out + 0.02], 0.03, 0.03, STEEL_DARK);
  }
}
