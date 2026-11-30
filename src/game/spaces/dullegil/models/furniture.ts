import * as THREE from "three";
import { fuse } from "@/game/core/shapes";
import { BENCH_SEAT, DECK_SEAT } from "../world";
import { beam, board, drum, grain, rod, stone, type V3 } from "./kit";

/**
 * 18차 디자인 보완(실제 조형 개선): 숲길의 벤치, 쉼터의 평상, 들머리 안내판의 뼈대.
 * 예전에는 상자 두세 개(벤치), 널 일곱 장과 네모 다리(평상), 기둥 둘과 판자 둘(안내판 지붕)이었다.
 * 앉는 높이(BENCH_SEAT, DECK_SEAT)와 자리, 판의 크기는 그대로이고 모양만 바꿨다.
 */

export const WOOD = "#BC9469";
export const WOOD_DARK = "#7C5E45";
export const WOOD_PALE = "#D3B48A";
const IRON = "#3F4743";
const STONE = "#A9A89C";

// ---------- 벤치 ----------

/** 등받이 기둥이 뒤로 젖혀진 각(예전 벤치와 같은 각). */
const BACK_TILT = 0.14;

/**
 * 숲길 벤치(벤치 기준 좌표: x 는 벤치의 길이, +z 는 앉은 사람이 보는 앞, 바닥이 y=0).
 * - 좌판: 결이 다른 널 네 장(사이가 조금씩 벌어져 있다), 위가 BENCH_SEAT 에 닿는다.
 * - 옆틀: 짙은 색의 앞다리와, 뒤로 젖혀져 등받이까지 이어지는 뒷다리, 그 둘을 잇는 좌판 받침과 팔걸이.
 * - 등받이: 가로 널 세 장. 예전의 등받이 판과 같은 자리·같은 기울기다.
 * - 다리 밑의 쇠 받침과, 팔걸이를 고정한 쇠못 머리.
 */
export function benchGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const top = BENCH_SEAT;
  // 좌판 널: 앞에서 뒤로 네 장. 앞 널은 모서리를 더 둥글게 깎아 앉는 사람의 다리가 닿는 곳을 부드럽게 했다.
  [-0.18, -0.06, 0.06, 0.18].forEach((z, i) => {
    parts.push(board(1.76, 0.042, 0.106, [0, top - 0.021, 0.02 + z], WOOD, { k: grain(i + 1, 0.06), bevel: i === 3 ? 0.016 : 0.01 }));
  });
  // 좌판 가운데 받침(좌판이 처지지 않게).
  parts.push(board(0.05, 0.06, 0.44, [0, top - 0.072, 0.02], WOOD_DARK, { k: 0.92 }));

  const s = Math.sin(BACK_TILT);
  const c = Math.cos(BACK_TILT);
  for (const x of [-0.72, 0.72]) {
    const out = Math.sign(x);
    // 앞다리: 바닥에서 팔걸이까지.
    parts.push(board(0.075, 0.66, 0.075, [x, 0.33, 0.2], WOOD_DARK));
    // 뒷다리 겸 등받이 기둥: 바닥에서 뒤로 젖혀지며 올라간다.
    const foot: V3 = [x, 0, -0.2];
    const head: V3 = [x, 1.06 * c, -0.2 - 1.06 * s];
    parts.push(beam(foot, head, 0.075, 0.07, WOOD_DARK));
    // 좌판 받침(앞다리와 뒷다리를 잇는 가로대)과 아래쪽 가로대.
    parts.push(board(0.06, 0.07, 0.5, [x, top - 0.077, 0.0], WOOD_DARK, { k: 0.95 }));
    parts.push(board(0.05, 0.05, 0.42, [x, 0.12, 0.0], WOOD_DARK, { k: 0.9 }));
    // 팔걸이: 등받이 기둥에서 앞다리 너머까지, 끝을 둥글게 깎았다.
    parts.push(board(0.085, 0.036, 0.56, [x + out * 0.01, 0.678, 0.0], WOOD, { k: grain(x * 3, 0.05), bevel: 0.014 }));
    // 다리 밑의 쇠 받침(땅에 묻히지 않게 디딘 자리).
    for (const z of [0.2, -0.2]) parts.push(drum(0.05, 0.055, 0.025, 6, [x, 0, z], IRON));
    // 앞다리와 좌판 받침을 잡은 쇠못 머리(바깥쪽 면).
    parts.push(rod([x + out * 0.036, top - 0.077, 0.2], [x + out * 0.05, top - 0.077, 0.2], 0.016, 6, IRON));
    parts.push(rod([x + out * 0.036, top - 0.077, -0.16], [x + out * 0.05, top - 0.077, -0.16], 0.016, 6, IRON));
  }
  // 등받이 널 세 장: 기둥의 앞면에 붙어 같은 각으로 젖혀져 있다.
  [0.62, 0.78, 0.94].forEach((along, i) => {
    const y = along * c + 0.055 * s;
    const z = -0.2 - along * s + 0.055 * c;
    parts.push(board(1.7, 0.1, 0.032, [0, y, z], i === 1 ? WOOD_PALE : WOOD, { rx: -BACK_TILT, k: grain(i + 7, 0.05) }));
  });
  return fuse(parts);
}

// ---------- 평상 ----------

/**
 * 쉼터의 평상(평상 기준 좌표, 앉는 자리는 +z 쪽 가장자리). 2.4m 네모, 윗면이 DECK_SEAT.
 * - 마루널 아홉 장: 결과 색이 조금씩 다르고, 몇 장은 중간에서 이어 붙인 자리가 보인다.
 * - 마루널 아래를 두른 짙은 테두리(귀틀), 모서리와 긴 변 가운데의 다리 여섯, 다리를 디딘 주춧돌.
 * - 옆의 가로대(다리를 잇는다). 앉는 쪽(+z)에는 다리를 내려놓을 수 있게 가로대를 두지 않는다.
 */
export function deckGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const top = DECK_SEAT;
  const span = 2.36;
  const count = 9;
  const gap = 0.018;
  const w = (span - gap * (count - 1)) / count;
  for (let i = 0; i < count; i++) {
    const x = -span / 2 + w / 2 + i * (w + gap);
    const color = i % 3 === 1 ? WOOD_PALE : WOOD;
    // 세 장 걸러 한 장은 두 널을 이어 붙였다(이음 자리가 널마다 다르다).
    if (i % 3 === 2) {
      const cut = -0.5 + (i / count) * 0.9;
      const a = cut + span / 2;
      const b = span / 2 - cut;
      parts.push(board(w, 0.045, a - 0.006, [x, top - 0.0225, -span / 2 + a / 2], color, { k: grain(i, 0.07) }));
      parts.push(board(w, 0.045, b - 0.006, [x, top - 0.0225, span / 2 - b / 2], color, { k: grain(i + 20, 0.07) }));
    } else {
      parts.push(board(w, 0.045, span, [x, top - 0.0225, 0], color, { k: grain(i, 0.07) }));
    }
  }
  // 귀틀: 마루널 바로 아래를 두른 테두리.
  const rim = top - 0.045 - 0.05;
  parts.push(board(2.44, 0.1, 0.06, [0, rim, 1.19], WOOD_DARK));
  parts.push(board(2.44, 0.1, 0.06, [0, rim, -1.19], WOOD_DARK));
  parts.push(board(0.06, 0.1, 2.32, [1.19, rim, 0], WOOD_DARK));
  parts.push(board(0.06, 0.1, 2.32, [-1.19, rim, 0], WOOD_DARK));
  // 마루널을 받치는 장선(아래에서 보인다).
  for (const z of [-0.6, 0, 0.6]) parts.push(board(2.32, 0.06, 0.06, [0, rim - 0.01, z], WOOD_DARK, { k: 0.86 }));
  // 다리 여섯과 주춧돌.
  const legTop = rim - 0.05;
  const legs: [number, number][] = [
    [-1.1, -1.1],
    [1.1, -1.1],
    [-1.1, 1.1],
    [1.1, 1.1],
    [-1.1, 0],
    [1.1, 0],
  ];
  legs.forEach(([x, z], i) => {
    const foot = 0.07;
    parts.push(board(0.11, legTop - foot, 0.11, [x, foot + (legTop - foot) / 2, z], WOOD_DARK, { k: grain(i + 40, 0.05) }));
    parts.push(stone(60 + i, 0.15, [1, 0.5, 0.9], [x, 0.02, z], STONE));
  });
  // 옆의 가로대: 왼쪽·오른쪽 다리를 잇는다.
  for (const x of [-1.1, 1.1]) parts.push(board(0.05, 0.06, 2.2, [x, 0.17, 0], WOOD_DARK, { k: 0.9 }));
  // 뒤쪽 가로대.
  parts.push(board(2.2, 0.06, 0.05, [0, 0.17, -1.1], WOOD_DARK, { k: 0.9 }));
  return fuse(parts);
}

// ---------- 들머리 안내판의 뼈대 ----------

/** 안내판의 판(글이 그려진 그림의 바탕). 이 자리와 크기는 예전과 같다(그림 판은 Props 가 따로 그린다). */
export const SIGN_BOARD = { y: 1.36, width: 1.62, height: 1.04, depth: 0.07, face: { width: 1.52, height: 0.95, z: 0.04 } };

/**
 * 들머리 안내판의 뼈대: 주춧돌 위의 두 기둥, 판 뒤의 가로 널, 그림 둘레의 액자 테, 판 위의 가로대, 너와를 세 겹으로 얹은 맞배지붕.
 * 판의 앞면(그림)은 그리지 않는다. 그림 판이 놓일 자리 앞을 비워 둔다.
 */
export function signFrameGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const B = SIGN_BOARD;
  // 주춧돌과 기둥.
  for (const x of [-0.86, 0.86]) {
    parts.push(drum(0.15, 0.18, 0.14, 6, [x, -0.04, 0], STONE));
    parts.push(board(0.13, 2.14, 0.13, [x, 1.07, 0], WOOD_DARK, { k: grain(x * 5, 0.05) }));
    // 기둥머리의 받침과, 그 위에서 용마루를 받치는 짧은 동자기둥.
    parts.push(board(0.17, 0.05, 0.4, [x, 2.115, 0], WOOD_DARK, { k: 0.92 }));
    parts.push(board(0.08, 0.12, 0.08, [x, 2.19, 0], WOOD_DARK, { k: 0.9 }));
  }
  // 판: 가로 널 네 장을 이어 붙인 판(뒤에서 보면 널의 이음이 보인다).
  const plank = B.height / 4;
  for (let i = 0; i < 4; i++) {
    const y = B.y - B.height / 2 + plank / 2 + i * plank;
    parts.push(board(B.width, plank - 0.008, B.depth, [0, y, 0], "#E9E0C6", { k: grain(i + 3, 0.04), endGrain: 0.92 }));
  }
  // 그림 둘레의 액자 테(그림 판보다 앞으로 조금 나와 있다. 그림을 가리지 않게 바깥에 둔다).
  const fx = B.face.width / 2 + 0.032;
  const fy = B.face.height / 2 + 0.032;
  const fz = 0.056;
  parts.push(board(B.face.width + 0.128, 0.064, 0.042, [0, B.y + fy, fz], WOOD, { k: 0.96 }));
  parts.push(board(B.face.width + 0.128, 0.064, 0.042, [0, B.y - fy, fz], WOOD, { k: 0.9 }));
  parts.push(board(0.064, B.face.height, 0.042, [fx, B.y, fz], WOOD, { k: 0.94 }));
  parts.push(board(0.064, B.face.height, 0.042, [-fx, B.y, fz], WOOD, { k: 0.94 }));
  // 판 위의 가로대(두 기둥을 잇는다).
  parts.push(board(1.86, 0.08, 0.09, [0, 2.0, 0], WOOD_DARK, { k: 0.95 }));
  // 맞배지붕: 용마루, 양쪽 비탈에 세 겹으로 겹쳐 얹은 너와.
  const ridge = 2.27;
  const slope = 0.5;
  parts.push(board(2.2, 0.08, 0.08, [0, ridge + 0.01, 0], WOOD_DARK, { rx: Math.PI / 4, k: 0.82 }));
  for (const side of [1, -1]) {
    for (let row = 0; row < 3; row++) {
      // 비탈을 따라 용마루에서 처마로 내려가며, 아래 겹이 위 겹 밑으로 들어가 층이 진다.
      const along = 0.09 + row * 0.13;
      const lift = 0.016 * (2 - row);
      const y = ridge - along * Math.sin(slope) + lift;
      const z = side * along * Math.cos(slope);
      parts.push(board(2.16 - row * 0.02, 0.032, 0.17, [0, y, z], row % 2 ? "#6E523D" : WOOD_DARK, { rx: side * slope, k: grain(row + side * 5, 0.06), endGrain: 0.86 }));
    }
    // 박공(지붕 양 끝의 비스듬한 널).
    for (const x of [-1.09, 1.09]) {
      parts.push(beam([x, ridge + 0.02, 0], [x, ridge - 0.44 * Math.sin(slope) - 0.02, side * 0.44 * Math.cos(slope)], 0.035, 0.07, "#6A4F3B"));
    }
  }
  return fuse(parts);
}
