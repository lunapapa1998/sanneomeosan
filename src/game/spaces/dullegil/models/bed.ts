import * as THREE from "three";
import { fuse, paint } from "@/game/core/shapes";
import { board, drum, grain, light, rod, tube, type V3 } from "./kit";

/**
 * 18차 디자인 보완(실제 조형 개선): 숲의 침대(데크와 침대의자)의 모양.
 * 기획자가 준 실물 사진(남산둘레길의 야외 침대의자)을 구조 참고로만 썼다: 몸의 굴곡을 따르는 S자 의자,
 * 밝은 갈색 나무 살과 짙은 금속 틀, 팔걸이와 쿠션 없음, 짙은 갈색 널의 데크와 둥근 봉 난간, 데크를 뚫고 자라는 소나무의 나무틀.
 * 예전에는 같은 상자를 늘여 붙인 살과 네모난 금속 막대였다. 이제 살은 모서리를 깎은 널이고, 틀은 곡선을 따라 굽은 금속 관이다.
 * 눕는 자리(world.ts 의 침대 기준점)는 곡선(PROFILE)에 맞춘 값이라, 곡선과 살의 두께는 예전 그대로 두었다.
 */

/**
 * 옆에서 본 침대의자의 곡선(z: 발 쪽이 +, y: 데크 위 높이). 발받침이 살짝 올라오고, 엉덩이에서 내려갔다가, 등받이가 길게 일어선다.
 * 머리가 크고 다리가 짧은 "작은 여행자"의 몸에 맞춘 치수다: 등받이가 머리 끝까지 받치고, 너비는 머리보다 넓다.
 * 눕는 자리(world.ts 의 침대 기준점)와 함께 맞춘 값이므로 한쪽만 바꾸지 않는다.
 */
export const PROFILE: [number, number][] = [
  [-1.3, 1.1],
  [-1.0, 0.927],
  [-0.7, 0.752],
  [-0.42, 0.588],
  [-0.18, 0.46],
  [0.1, 0.42],
  [0.42, 0.5],
  [0.7, 0.5],
  [0.95, 0.44],
];
const SLATS = 28;
/** 슬랫 너비와 옆 프레임의 자리. */
const WIDTH = 1.06;
const FRAME_X = 0.46;

const SLAT = new THREE.Color("#D8B27C");
const SLAT_DARK = new THREE.Color("#C39A66");
const METAL = "#3E4A45";
const PAD = "#2E3531";

/**
 * 침대의자 하나(의자 기준 좌표, 데크 윗면이 y=0). 나무 살과 금속 틀을 한 도형으로 굽는다.
 * - 살 28장: 곡선을 따라 놓이고, 살마다 결의 색이 조금씩 다르다.
 * - 틀: 살 아래를 곡선 그대로 따라가는 두 줄의 금속 관, 그 사이의 가로대 셋.
 * - 다리: 바깥으로 살짝 벌어진 앞뒤 다리, 바닥의 긴 가로대와 받침, 등받이를 받치는 버팀대, 데크를 긁지 않는 고무 발.
 */
export function loungerGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    PROFILE.map(([z, y]) => new THREE.Vector3(0, y, z)),
    false,
    "centripetal",
  );
  const parts: THREE.BufferGeometry[] = [];
  const tmp = new THREE.Color();
  for (let i = 0; i < SLATS; i++) {
    const t = (i + 0.5) / SLATS;
    const p = curve.getPointAt(t);
    const d = curve.getTangentAt(t);
    const shade = (i * 0.618) % 1;
    tmp.copy(SLAT).lerp(SLAT_DARK, shade);
    parts.push(board(WIDTH, 0.03, 0.07, [0, p.y, p.z], tmp, { rx: -Math.atan2(d.y, d.z), k: grain(i, 0.05), bevel: 0.009, endGrain: 0.82 }));
  }
  // 살 아래의 곡선 틀: 살의 아랫면에 닿도록 곡선을 0.04 내려 따라간다.
  const below = (x: number): V3[] => {
    const pts: V3[] = [];
    for (let k = 0; k <= 16; k++) {
      const p = curve.getPointAt(k / 16);
      const d = curve.getTangentAt(k / 16);
      // 곡선의 아래쪽 법선 방향으로 내린다(기울어진 등받이에서도 살 밑에 붙는다).
      pts.push([x, p.y - 0.04 * d.z, p.z + 0.04 * d.y]);
    }
    return pts;
  };
  for (const x of [-FRAME_X, FRAME_X]) parts.push(tube(below(x), 0.022, 40, 6, METAL));
  // 곡선 위의 높이(앞뒤 z 에서): 다리와 가로대를 틀에 붙일 때 쓴다.
  const frameAt = (z: number): V3 => {
    let best = curve.getPointAt(0);
    for (let k = 0; k <= 120; k++) {
      const p = curve.getPointAt(k / 120);
      if (Math.abs(p.z - z) < Math.abs(best.z - z)) best = p;
    }
    return [0, best.y - 0.045, best.z];
  };
  // 틀 사이의 가로대: 등받이 위, 허리 아래, 발받침.
  for (const z of [-1.1, -0.2, 0.75]) {
    const [, y, zz] = frameAt(z);
    parts.push(rod([-FRAME_X, y, zz], [FRAME_X, y, zz], 0.016, 6, METAL));
  }
  // 다리(앞 z=0.7, 뒤 z=-0.95): 틀에서 바닥으로, 바깥으로 조금 벌어진다.
  const front = frameAt(0.7);
  const back = frameAt(-0.95);
  for (const x of [-FRAME_X, FRAME_X]) {
    const out = Math.sign(x) * 0.03;
    parts.push(rod([x, front[1], front[2]], [x + out, 0.02, front[2] + 0.04], 0.022, 6, METAL));
    parts.push(rod([x, back[1], back[2]], [x + out, 0.02, back[2] - 0.03], 0.022, 6, METAL));
    // 바닥의 긴 가로대(앞다리와 뒷다리를 잇는다)와, 그 위에서 등받이를 받치는 버팀대.
    parts.push(rod([x + out, 0.11, front[2] + 0.034], [x + out, 0.11, back[2] - 0.024], 0.018, 6, METAL));
    const brace = frameAt(-0.45);
    parts.push(rod([x + out * 0.6, 0.11, -0.2], [x, brace[1], brace[2]], 0.016, 5, METAL));
    // 고무 발.
    parts.push(drum(0.034, 0.038, 0.022, 6, [x + out, 0, front[2] + 0.04], PAD));
    parts.push(drum(0.034, 0.038, 0.022, 6, [x + out, 0, back[2] - 0.03], PAD));
  }
  // 앞뒤 바닥 가로대.
  parts.push(rod([-FRAME_X - 0.03, 0.11, front[2] + 0.034], [FRAME_X + 0.03, 0.11, front[2] + 0.034], 0.018, 6, METAL));
  parts.push(rod([-FRAME_X - 0.03, 0.11, back[2] - 0.024], [FRAME_X + 0.03, 0.11, back[2] - 0.024], 0.018, 6, METAL));
  return fuse(parts);
}

const PLANK_A = new THREE.Color("#6F564B");
const PLANK_B = new THREE.Color("#7C6155");
const FASCIA = "#54423A";
const RAMP = "#7C6155";
const FRAME = "#B08A5E";

/**
 * 데크(데크 기준 좌표: x 는 길과 나란한 너비, +z 는 숲 안쪽, 데크 윗면이 y=0).
 * - 마루널: 길과 나란히 깐 널이 줄마다 3~4장으로 이어지고, 이음 자리가 줄마다 어긋난다. 널마다 색과 결이 조금씩 다르다.
 * - 옆면: 위아래 두 장의 띠널과, 난간 기둥 아래로 내려오는 동바리.
 * - 길에서 오르는 경사판: 가로 널 넷과 그 밑의 멍에.
 * - 데크를 뚫고 자란 소나무 둘레의 나무틀(trunks: 데크 기준 좌표). 휘어 오른 줄기가 틀에 닿지 않게 넉넉히 둘렀다.
 */
export function deckGeometry(width: number, depth: number, trunks: readonly [number, number][]): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rows = Math.round(depth / 0.32);
  const pitch = depth / rows;
  const tmp = new THREE.Color();
  for (let r = 0; r < rows; r++) {
    const z = -depth / 2 + (r + 0.5) * pitch;
    // 이음 자리: 줄마다 다르게 어긋난다.
    const shift = ((r * 1.37) % 1) * 2.6;
    const cuts = [-width / 2];
    for (let x = -width / 2 + 1.2 + shift; x < width / 2 - 1.2; x += 3.1 + ((r * 0.7) % 1) * 0.6) cuts.push(x);
    cuts.push(width / 2);
    for (let k = 0; k < cuts.length - 1; k++) {
      const a = cuts[k];
      const b = cuts[k + 1];
      tmp.copy(PLANK_A).lerp(PLANK_B, (r * 0.37 + k * 0.53) % 1);
      parts.push(board(b - a - 0.012, 0.08, pitch - 0.022, [(a + b) / 2, -0.04, z], tmp, { k: grain(r * 7 + k, 0.06), bevel: 0.01, endGrain: 0.78 }));
    }
  }
  // 옆면의 띠널(뒤, 왼쪽, 오른쪽). 길 쪽(앞)은 경사판이 덮는다.
  const band = (y: number, h: number, k: number) => {
    parts.push(board(width + 0.1, h, 0.05, [0, y, depth / 2 + 0.025], FASCIA, { k }));
    parts.push(board(0.05, h, depth, [-width / 2 - 0.025, y, 0], FASCIA, { k }));
    parts.push(board(0.05, h, depth, [width / 2 + 0.025, y, 0], FASCIA, { k }));
  };
  band(-0.15, 0.15, 1);
  band(-0.34, 0.2, 0.9);
  // 동바리: 옆면 바깥으로 내려온 굵은 각재. 난간 기둥(world.ts 의 간격: 옆 1.6m, 뒤 1.625m) 바로 아래에 둔다.
  for (let z = -depth / 2; z <= depth / 2 + 0.01; z += 1.6) {
    for (const x of [-width / 2 - 0.06, width / 2 + 0.06]) parts.push(board(0.1, 0.5, 0.1, [x, -0.25, z], "#4A3A33", { k: 0.95 }));
  }
  for (let x = -width / 2; x <= width / 2 + 0.01; x += 1.625) parts.push(board(0.1, 0.5, 0.1, [x, -0.25, depth / 2 + 0.06], "#4A3A33", { k: 0.95 }));
  // 경사판: 예전 판과 같은 자리·기울기(데크 앞 0.44, 0.3 라디안)에 가로 널 넷을 겹치지 않게 놓는다.
  const tilt = -0.3;
  const center: V3 = [0, -0.155, -depth / 2 - 0.44];
  const along = (s: number): V3 => [0, center[1] - s * Math.sin(-tilt), center[2] - s * Math.cos(-tilt)];
  [-0.36, -0.12, 0.12, 0.36].forEach((s, i) => {
    const [, y, z] = along(s);
    parts.push(board(width, 0.07, 0.23, [0, y, z], RAMP, { rx: tilt, k: grain(i + 50, 0.06), endGrain: 0.78 }));
  });
  // 경사판 밑의 멍에(경사판을 받치는 비스듬한 각재).
  for (let x = -width / 2 + 0.3; x <= width / 2; x += 3.1) {
    const top = along(-0.48);
    const bottom = along(0.48);
    parts.push(board(0.08, 0.08, 0.98, [x, (top[1] + bottom[1]) / 2 - 0.07, (top[2] + bottom[2]) / 2], "#4A3A33", { rx: tilt }));
  }
  // 소나무 둘레의 나무틀: 네 변과 모서리 기둥.
  const half = 0.58;
  for (const [tx, tz] of trunks) {
    parts.push(board(half * 2 + 0.12, 0.1, 0.12, [tx, 0.05, tz + half], FRAME, { k: 1.02 }));
    parts.push(board(half * 2 + 0.12, 0.1, 0.12, [tx, 0.05, tz - half], FRAME, { k: 0.96 }));
    parts.push(board(0.12, 0.1, half * 2 - 0.12, [tx + half, 0.05, tz], FRAME, { k: 1.0 }));
    parts.push(board(0.12, 0.1, half * 2 - 0.12, [tx - half, 0.05, tz], FRAME, { k: 0.94 }));
    for (const [cx, cz] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ])
      parts.push(board(0.15, 0.13, 0.15, [tx + cx * half, 0.065, tz + cz * half], "#9A7650"));
  }
  return fuse(parts);
}

/** 데크 난간의 기둥: 바닥 판, 위로 조금 가늘어지는 둥근 기둥, 목 띠, 네모뿔 갓. 바닥이 데크 윗면(y=0). */
export function railPostGeometry(): THREE.BufferGeometry {
  return fuse([
    drum(0.11, 0.12, 0.03, 8, [0, 0, 0], "#3B2E28"),
    drum(0.07, 0.08, 1.02, 8, [0, 0.03, 0], "#4A3A33"),
    drum(0.085, 0.085, 0.035, 8, [0, 0.9, 0], "#3B2E28"),
    drum(0.02, 0.1, 0.09, 4, [0, 1.05, 0], "#3B2E28"),
  ]);
}

/** 데크 난간의 가로대: 둥근 봉 하나(길이 1, z 방향). 끝의 마구리는 조금 밝다. */
export function deckRailGeometry(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.048, 0.048, 1, 8, 1);
  g.rotateX(Math.PI / 2);
  return paint(g, (_p, n) => (Math.abs(n.z) > 0.9 ? 1.15 : light(n)), "#4A3A33");
}
