import * as THREE from "three";
import { enhanceFoliage } from "@/game/core/instancing";
import { faceted } from "@/game/core/shapes";
import { flat } from "./build";
import { Kit, loft, octagon, octSlab, runFrame, wallRun, type P3, type XZ } from "./kit";
import { SEASON_LOOK, type Season } from "./seasons";
import { CABIN, HANG } from "./world";

/**
 * 18차 디자인 보완(실제 조형 개선): 케이블카 객차의 모양.
 * 예전 객차는 상자 몸통에 가는 기둥 여섯 개와 납작한 지붕이었다. 이번에는
 * - 몸통: 네 모서리를 깎은 팔각 몸통, 바닥 밑이 안쪽으로 좁아지는 아랫배, 아이보리 치마띠와 허리띠, 가는 장식선
 * - 창: 사방에 비치는 유리(옅은 하늘빛, 위로 갈수록 하늘이 비친다)와 창틀·가운데 살·모서리 이음매
 * - 문: 양 끝의 두 짝 문. 아래는 빨간 판과 발판 보호판, 위는 유리, 가운데가 갈라지는 고무선과 세로 손잡이
 * - 지붕: 빗물막이 처마 위로 둥글게 줄어드는 지붕, 앞뒤 작은 등, 환기구
 * - 매달기: 지붕 받침에서 옆으로 휘어 올라가 줄을 무는 팔, 줄 위를 구르는 바퀴 두 개와 옆판
 * 크기(폭 2.4m, 길이 3.4m, 허리 0.95m, 지붕 2.5m 안팎)와 매달린 길이(HANG)는 그대로라 타는 자리·카메라·문 여닫기가 그대로다.
 * 유리는 깊이를 쓰지 않는 반투명이라, 안에서 볼 때도 풍경이 그대로 보인다.
 */

const HW = CABIN.halfWidth;
const HL = CABIN.halfLength;
const BELT = CABIN.wall;
/** 모서리를 깎은 폭. */
const C = 0.16;
/** 창의 아래(허리띠 위)와 위(머리띠 아래). */
const SILL = BELT + 0.07;
const HEAD = 2.32;
/** 문짝의 윗변. */
const DOOR_TOP = HEAD - 0.035;
/** 지붕 꼭대기. */
const CROWN = HEAD + 0.44;
/** 문짝의 경첩 자리: 깎은 모서리 안쪽의 좁은 문틀 바로 옆이다. */
export const HINGE_X = HW - C - 0.06;
export const HINGE_Z = HL - 0.035;
/** 문짝 한 장의 폭. 두 장이 가운데에서 2cm 남짓 떨어져 만난다. */
const LEAF = HINGE_X - 0.012;

const RED = "#C8452F";
const CREAM = "#F3E7CE";
const LINING = "#EDE2CC";
const CEILING = "#F4F0E7";
const CHARCOAL = "#39424A";
const STEEL = "#9BA4AB";
const STEEL_LIGHT = "#CDD3D7";
const RUBBER = "#2B3034";
const GLASS = "#D6ECF4";
const PLANKS = ["#9C7757", "#8C6A4F", "#A88160", "#93704F"];

/** 유리의 투명도: 아래는 맑고 위로 갈수록 하늘빛이 비친다. 가장 진한 곳도 35% 남짓이라 풍경을 가리지 않는다. */
const glassAlpha = (p: THREE.Vector3) => 0.12 + 0.22 * THREE.MathUtils.clamp((p.y - SILL) / (HEAD - SILL), 0, 1);

const P = octagon(HW, HL, C);
/** 문이 없는 둘레: 깎은 모서리 넷과 옆면 둘. */
const SIDES: [XZ, XZ][] = [
  [P[0], P[1]],
  [P[1], P[2]],
  [P[2], P[3]],
  [P[4], P[5]],
  [P[5], P[6]],
  [P[6], P[7]],
];
/** 양 끝면에서 깎은 모서리와 경첩 사이의 좁은 문틀. */
const JAMBS: [XZ, XZ][] = [
  [P[3], [HINGE_X, -HL]],
  [[-HINGE_X, -HL], P[4]],
  [P[7], [-HINGE_X, HL]],
  [[HINGE_X, HL], P[0]],
];
const RING: [XZ, XZ][] = P.map((p, i) => [p, P[(i + 1) % P.length]]);

/** 유리 한 장과 그 위의 비스듬한 반사 두 줄. */
function pane(glass: Kit, w: number, h: number, x: number, y: number, z: number, heading: number, out: [number, number]): void {
  glass.plane(w, h, GLASS, x, y, z, heading, 0, 0, { alpha: glassAlpha, even: true });
  // 반사는 유리보다 4mm 바깥에 둔다(깊이를 쓰지 않으므로 겹쳐도 깜빡이지 않는다).
  const ox = out[0] * 0.004;
  const oz = out[1] * 0.004;
  const along = Math.min(w * 0.22, 0.32);
  // 판의 가로 방향(heading 으로 돌린 x 축).
  const ax = Math.cos(heading);
  const az = -Math.sin(heading);
  glass.plane(0.07, h * 0.8, "#ffffff", x + ox - ax * along, y, z + oz - az * along, heading, 0, 0.55, { alpha: 0.26, even: true });
  glass.plane(0.03, h * 0.6, "#ffffff", x + ox - ax * (along - 0.12), y + 0.04, z + oz - az * (along - 0.12), heading, 0, 0.55, { alpha: 0.22, even: true });
}

/** 문짝 한 장. s = -1 이면 경첩에서 -x 쪽으로, 1 이면 +x 쪽으로 뻗는다. 안팎이 같은 모양이라 양 끝 문에 함께 쓴다. */
function buildLeaf(s: 1 | -1): { solid: THREE.BufferGeometry; glass: THREE.BufferGeometry } {
  const solid = new Kit();
  const glass = new Kit(true);
  const at = (d: number) => s * d;
  const mid = at(LEAF / 2);
  // 허리 아래의 빨간 판, 발에 차이는 자리의 금속 보호판, 장식선, 허리띠
  solid.box(LEAF, BELT - 0.025, 0.05, RED, mid, (0.025 + BELT) / 2, 0);
  solid.box(LEAF - 0.07, 0.13, 0.058, STEEL, mid, 0.105, 0);
  solid.box(LEAF, 0.03, 0.062, CREAM, mid, 0.795, 0);
  solid.box(LEAF, SILL - BELT, 0.11, CREAM, mid, (BELT + SILL) / 2, 0);
  // 유리를 두르는 틀: 경첩 쪽, 맞닿는 쪽, 윗변
  const frameH = DOOR_TOP - SILL;
  solid.box(0.026, frameH, 0.055, CREAM, at(0.013), SILL + frameH / 2, 0);
  solid.box(0.022, frameH, 0.055, CREAM, at(LEAF - 0.023), SILL + frameH / 2, 0);
  solid.box(LEAF, 0.05, 0.055, CREAM, mid, DOOR_TOP - 0.025, 0);
  // 두 짝이 만나는 고무: 닫히면 문 가운데에 어두운 선이 하나 생긴다.
  solid.box(0.012, DOOR_TOP - 0.025, 0.06, RUBBER, at(LEAF - 0.006), (0.025 + DOOR_TOP) / 2, 0);
  // 세로 손잡이(안팎 양쪽). 허리띠에 걸쳐 낮게 달아, 안에서 앞을 볼 때 눈높이의 풍경을 가리지 않는다.
  const hx = at(LEAF - 0.1);
  for (const f of [-1, 1]) {
    solid.rod([hx, 0.62, f * 0.072], [hx, 1.22, f * 0.072], 0.017, 6, STEEL_LIGHT);
    for (const y of [0.67, 1.17]) solid.box(0.022, 0.022, 0.05, STEEL_LIGHT, hx, y, f * 0.048);
  }
  // 문의 유리: 틀 안쪽 전체
  const gw = LEAF - 0.026 - 0.034;
  const gh = DOOR_TOP - 0.05 - SILL;
  pane(glass, gw, gh, at(0.026 + gw / 2), SILL + gh / 2, 0, 0, [0, 1]);
  return { solid: solid.build(), glass: glass.build() };
}

export function buildCabin() {
  const shell = new Kit();
  const floor = new Kit();
  const roof = new Kit();
  const lamp = new Kit();
  const glass = new Kit(true);

  // ---------- 몸통 ----------
  // 아랫배: 바닥 밑에서 안쪽으로 좁아진다. 위는 열어 두고 바닥판이 덮는다.
  shell.add(
    loft(
      [
        { y: -0.58, pts: octagon(HW - 0.36, HL - 0.36, 0.1) },
        { y: -0.47, pts: octagon(HW - 0.13, HL - 0.13, C * 0.8) },
        { y: -0.3, pts: octagon(HW, HL, C) },
        { y: 0, pts: octagon(HW, HL, C) },
      ],
      { bottom: true },
    ),
    RED,
  );
  // 아이보리 치마띠와 바닥의 검은 밑판
  shell.add(octSlab(HW + 0.03, HL + 0.03, C + 0.012, -0.36, -0.26), CREAM);
  shell.add(octSlab(HW - 0.46, HL - 0.46, 0.08, -0.63, -0.575), CHARCOAL);
  // 허리 아래의 벽(바깥은 빨강, 안은 아이보리 안감)과 가는 장식선
  for (const [a, b] of SIDES) {
    wallRun(shell, a, b, 0, BELT, 0, 0.05, RED);
    wallRun(shell, a, b, 0.78, 0.81, -0.008, 0.02, CREAM);
  }
  for (const [a, b] of [...SIDES, ...JAMBS]) {
    wallRun(shell, a, b, 0.02, BELT, 0.05, 0.025, LINING);
    // 허리띠: 창 아래를 한 바퀴 두르는 아이보리 띠(창틀의 아랫변)
    wallRun(shell, a, b, BELT, SILL, -0.03, 0.135, CREAM);
  }
  // 문틀: 문 양옆의 좁은 기둥이 바닥부터 머리띠까지 올라간다.
  for (const [a, b] of JAMBS) wallRun(shell, a, b, 0, HEAD, -0.012, 0.075, CREAM);
  // 머리띠: 창의 윗변. 한 바퀴를 다 두른다(문 위 포함).
  for (const [a, b] of RING) wallRun(shell, a, b, HEAD, HEAD + 0.1, -0.012, 0.11, CREAM);
  // 창의 살: 옆면 가운데 하나, 깎은 모서리와 옆면이 만나는 이음매 넷. 안에서 볼 때 풍경을 가리지 않게 가늘게 했다.
  const glassMid = (SILL + HEAD) / 2;
  const glassH = HEAD - SILL;
  for (const sx of [-1, 1]) {
    shell.box(0.05, glassH, 0.05, CREAM, sx * (HW - 0.028), glassMid, 0);
    for (const sz of [-1, 1]) shell.box(0.032, glassH, 0.032, CREAM, sx * (HW - 0.028), glassMid, sz * (HL - C));
    // 옆면 아래의 환기 틈 세 줄(앞뒤 두 곳)
    for (const sz of [-1, 1]) {
      for (const y of [0.17, 0.24, 0.31]) shell.box(0.012, 0.028, 0.46, RUBBER, sx * (HW + 0.002), y, sz * 0.92);
    }
  }
  // 천장(안쪽)
  shell.add(octSlab(HW - 0.04, HL - 0.04, C, HEAD + 0.01, HEAD + 0.045), CEILING);

  // ---------- 매달기 ----------
  // 지붕 받침 → 흔들림을 받는 핀 → 옆으로 휘어 올라가는 팔 → 줄을 무는 집게와 줄 위를 구르는 바퀴.
  // 팔이 옆(+x, 줄의 바깥쪽)으로 비켜 올라가서 철탑의 받침과 부딪치지 않는다.
  shell.box(0.34, 0.07, 1.15, CHARCOAL, 0, CROWN + 0.035, 0);
  shell.cyl(0.05, 0.05, 0.34, 8, STEEL, 0, CROWN + 0.18, 0, 0, Math.PI / 2);
  const knee: P3 = [0, CROWN + 0.5, 0];
  const elbow: P3 = [0.55, CROWN + 1.05, 0];
  const shoulder: P3 = [0.55, HANG + 0.1, 0];
  shell.rod([0, CROWN + 0.07, 0], knee, 0.085, 8, CHARCOAL);
  shell.rod(knee, elbow, 0.075, 8, CHARCOAL);
  shell.rod(elbow, shoulder, 0.075, 8, CHARCOAL);
  for (const joint of [knee, elbow]) shell.add(new THREE.IcosahedronGeometry(0.105, 0), CHARCOAL, joint[0], joint[1], joint[2]);
  shell.box(0.2, 0.2, 0.24, CHARCOAL, shoulder[0], shoulder[1], 0);
  shell.box(0.47, 0.15, 0.2, CHARCOAL, 0.335, HANG + 0.1, 0);
  // 집게: 줄 위의 몸통과 줄 양옆의 턱
  shell.box(0.24, 0.17, 0.48, CHARCOAL, 0, HANG + 0.15, 0);
  for (const sx of [-1, 1]) shell.box(0.045, 0.13, 0.4, CHARCOAL, sx * 0.075, HANG, 0);
  // 줄 위를 구르는 바퀴 두 개(테두리가 있어 줄이 홈에 물린다)와 바퀴를 잡는 옆판
  for (const wz of [-0.42, 0.42]) {
    shell.cyl(0.12, 0.12, 0.06, 10, STEEL, 0, HANG + 0.165, wz, 0, 0, Math.PI / 2);
    for (const sx of [-1, 1]) shell.cyl(0.136, 0.136, 0.012, 10, CHARCOAL, sx * 0.036, HANG + 0.165, wz, 0, 0, Math.PI / 2);
    shell.cyl(0.035, 0.035, 0.25, 6, STEEL_LIGHT, 0, HANG + 0.165, wz, 0, 0, Math.PI / 2);
  }
  for (const sx of [-1, 1]) shell.box(0.025, 0.12, 1.12, CHARCOAL, sx * 0.1, HANG + 0.1, 0);

  // ---------- 지붕 ----------
  // 빗물막이 처마(조금 어둡게) 위로, 가장자리에서 가운데로 둥글게 줄어드는 지붕.
  roof.add(octSlab(HW + 0.075, HL + 0.075, C + 0.03, HEAD + 0.1, HEAD + 0.16), "#ffffff", 0, 0, 0, 0, 0, 0, { tone: 0.84 });
  roof.add(
    loft(
      [
        { y: HEAD + 0.16, pts: octagon(HW + 0.02, HL + 0.02, C + 0.01) },
        { y: HEAD + 0.34, pts: octagon(HW - 0.16, HL - 0.18, C) },
        { y: CROWN, pts: octagon(HW - 0.46, HL - 0.52, C * 0.8) },
      ],
      { top: true },
    ),
    "#ffffff",
  );
  // 지붕 위의 작은 환기구와 점검 뚜껑
  roof.box(0.3, 0.08, 0.3, "#ffffff", -0.42, CROWN + 0.04, -0.72, 0, 0, 0, { tone: 0.88 });
  roof.box(0.42, 0.04, 0.36, "#ffffff", -0.4, CROWN + 0.02, 0.7, 0, 0, 0, { tone: 0.92 });

  // ---------- 불빛 ----------
  // 천장의 긴 등과 지붕 앞뒤의 작은 표시등
  lamp.box(0.16, 0.02, 1.5, "#ffffff", 0, HEAD, 0);
  for (const sz of [-1, 1]) lamp.add(new THREE.SphereGeometry(0.06, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), "#ffffff", 0.3, CROWN, sz * 1.0);

  // ---------- 바닥 ----------
  // 어두운 바닥판 위에 나무 널 여덟 장. 널 사이 틈으로 바닥판이 보여 줄눈이 생긴다. 양 끝 문턱에는 금속판.
  floor.add(octSlab(HW - 0.03, HL - 0.03, C, -0.09, -0.04), "#4A3D32");
  for (let i = 0; i < 8; i++) {
    const xc = -1.008 + i * 0.288;
    const xo = Math.abs(xc) + 0.135;
    const zMax = Math.min(HL, HW + HL - C - xo) - 0.03;
    floor.box(0.27, 0.045, zMax * 2, PLANKS[i % PLANKS.length], xc, -0.0225, 0);
  }
  for (const sz of [-1, 1]) floor.box(HINGE_X * 2 - 0.04, 0.012, 0.15, STEEL, 0, 0.006, sz * (HL - 0.11));

  // ---------- 유리 ----------
  // 옆면 두 장씩, 깎은 모서리 한 장씩. 문의 유리는 문짝에 따로 있다.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) pane(glass, 1.5, glassH, sx * (HW - 0.028), glassMid, sz * 0.775, (sx * Math.PI) / 2, [sx, 0]);
  }
  for (const [a, b] of [SIDES[0], SIDES[2], SIDES[3], SIDES[5]]) {
    const f = runFrame(a, b);
    glass.plane(f.length - 0.03, glassH, GLASS, f.mx - f.nx * 0.028, glassMid, f.mz - f.nz * 0.028, f.heading, 0, 0, { alpha: glassAlpha, even: true });
  }

  // ---------- 재질 ----------
  const shellMat = faceted("#ffffff");
  const floorMat = faceted("#ffffff");
  const roofMat = faceted(SEASON_LOOK.winter.cabinRoof);
  const lampMat = flat("#FFE6BA", { emissive: "#FFC676", emissiveIntensity: 0.9 });
  // 유리: 깊이를 쓰지 않아 뒤의 풍경과 캐릭터가 가려지지 않는다. 그림자도 만들지 않는다.
  const glassMat = new THREE.MeshLambertMaterial({ color: "#ffffff", vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  // 카메라가 객차 안팎을 드나들 때 아주 가까운 부분은 점점이 비쳐 보이게 한다(예전 객차와 같은 거리).
  for (const material of [shellMat, roofMat, glassMat]) enhanceFoliage(material, { fadeNear: 0.45, fadeFar: 1.1 });

  const pieces: { geometry: THREE.BufferGeometry; material: THREE.Material; cast: boolean; receive: boolean }[] = [
    { geometry: shell.build(), material: shellMat, cast: true, receive: false },
    { geometry: floor.build(), material: floorMat, cast: false, receive: true },
    { geometry: roof.build(), material: roofMat, cast: true, receive: false },
    { geometry: lamp.build(), material: lampMat, cast: false, receive: false },
    { geometry: glass.build(), material: glassMat, cast: false, receive: false },
  ];

  const toMinusX = buildLeaf(-1);
  const toPlusX = buildLeaf(1);

  const paint = (season: Season) => {
    roofMat.color.set(SEASON_LOOK[season].cabinRoof);
  };
  const dispose = () => {
    for (const piece of pieces) {
      piece.geometry.dispose();
      piece.material.dispose();
    }
    for (const leaf of [toMinusX, toPlusX]) {
      leaf.solid.dispose();
      leaf.glass.dispose();
    }
  };
  return { pieces, shellMat, glassMat, toMinusX, toPlusX, paint, dispose };
}

export type CabinAssets = ReturnType<typeof buildCabin>;
