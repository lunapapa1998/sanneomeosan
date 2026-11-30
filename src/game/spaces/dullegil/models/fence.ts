import * as THREE from "three";
import { fuse, paint } from "@/game/core/shapes";
import { drum, light, rod, stone } from "./kit";

/**
 * 18차 디자인 보완(실제 조형 개선): 숲길의 울타리와 가로등.
 * 예전에는 네모 기둥과 네모 가로대, 원기둥 위에 상자 하나와 네모뿔 하나였다.
 * 자리(world.ts)와 기둥의 높이는 그대로다. 울타리 기둥 꼭대기에는 작은 새(숲길의 작은 발견)가 앉으므로 꼭대기 높이를 바꾸지 않았다.
 */

const POST = "#9C7B58";
const POST_TOP = "#C9A97E";
const BAND = "#5C4A3C";
const STONE = "#A3A396";

/**
 * 울타리 기둥: 받침돌을 딛고 선 통나무 기둥. 꼭대기는 모서리를 둥글게 깎은 마구리(나이테 색)이고, 위쪽에 짙은 띠를 둘렀다.
 * 바닥이 y=0, 꼭대기가 y=0.975(놓을 때 0.06 내려 앉힌다: 예전 기둥의 꼭대기와 같은 높이).
 */
export function fencePostGeometry(): THREE.BufferGeometry {
  return fuse([
    // 받침돌(땅에 반쯤 묻힌 납작한 돌).
    stone(71, 0.15, [1, 0.42, 0.86], [0.01, 0.03, -0.01], STONE),
    // 통나무 기둥: 밑이 조금 굵다.
    drum(0.066, 0.076, 1.0, 8, [0, -0.04, 0], POST),
    // 위쪽의 띠(쇠띠처럼 짙다).
    drum(0.07, 0.07, 0.035, 8, [0, 0.86, 0], BAND),
    // 꼭대기: 둥글게 깎은 모서리와 마구리.
    drum(0.05, 0.066, 0.015, 8, [0, 0.96, 0], POST_TOP, 1.04),
  ]);
}

/**
 * 울타리 가로대: 통나무 하나(길이 1, z 방향). 놓을 때 기둥 사이의 거리만큼 늘인다.
 * 껍질 쪽은 결의 밝기가 면마다 조금씩 다르고, 잘린 두 끝(마구리)은 밝은 나이테 색이다.
 */
export function fenceRailGeometry(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.042, 0.046, 1, 7, 1);
  g.rotateX(Math.PI / 2);
  g.rotateZ(0.3);
  return paint(g, (p, n) => {
    if (Math.abs(n.z) > 0.9) return 1.22;
    // 껍질의 결: 옆면마다 밝기가 다르다(같은 면의 꼭짓점은 같은 값).
    const side = Math.round(Math.atan2(n.y, n.x) * 2);
    return light(n) * (0.92 + ((side * 37) % 7) * 0.025) * (1 + p.z * 0.04);
  });
}

const LAMP_IRON = "#4E5A52";
const LAMP_DARK = "#3C463F";
const LAMP_BRASS = "#A98E5E";

/** 등이 달린 높이(가로등 기준 좌표). 등의 유리와 지붕이 이 높이를 함께 쓴다. */
const HEAD = { bottom: 2.92, top: 3.26 };

/**
 * 숲길 가로등: 팔각 받침과 띠, 위로 가늘어지는 기둥, 등을 받치는 받침판, 네 귀의 살, 네모뿔 지붕과 꼭지.
 * frame 은 쇠붙이, glass 는 스스로 빛나는 등의 유리다(재질이 달라 둘로 나눈다). 바닥이 y=0.
 */
export function lampGeometry(): { frame: THREE.BufferGeometry; glass: THREE.BufferGeometry } {
  const parts: THREE.BufferGeometry[] = [
    // 받침: 팔각 주춧대 → 띠 → 가늘어지는 목
    drum(0.15, 0.19, 0.2, 8, [0, -0.02, 0], LAMP_DARK),
    drum(0.125, 0.15, 0.05, 8, [0, 0.18, 0], LAMP_BRASS, 0.95),
    drum(0.07, 0.115, 0.3, 8, [0, 0.23, 0], LAMP_IRON),
    // 기둥과 띠
    drum(0.045, 0.066, 2.4, 8, [0, 0.5, 0], LAMP_IRON),
    drum(0.07, 0.07, 0.05, 8, [0, 1.25, 0], LAMP_DARK),
    drum(0.06, 0.07, 0.06, 8, [0, 2.84, 0], LAMP_BRASS, 0.95),
    // 등의 받침판(아래가 좁은 네모 접시)과 아래 꼭지
    drum(0.15, 0.09, 0.06, 4, [0, HEAD.bottom - 0.06, 0], LAMP_DARK),
    drum(0.03, 0.006, 0.07, 4, [0, HEAD.bottom - 0.13, 0], LAMP_BRASS),
    // 지붕: 처마 테 → 네모뿔 → 꼭지
    drum(0.2, 0.2, 0.03, 4, [0, HEAD.top - 0.01, 0], LAMP_DARK),
    drum(0.05, 0.21, 0.16, 4, [0, HEAD.top + 0.02, 0], LAMP_IRON),
    drum(0.012, 0.03, 0.06, 6, [0, HEAD.top + 0.18, 0], LAMP_BRASS),
  ];
  // 유리를 감싸는 네 귀의 살과 가운데 띠.
  for (const [x, z] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]) {
    parts.push(rod([x * 0.112, HEAD.bottom - 0.005, z * 0.112], [x * 0.112, HEAD.top + 0.005, z * 0.112], 0.014, 4, LAMP_DARK));
  }
  // 4각 조각의 반지름은 대각선 길이라, 유리(반너비 0.1)보다 조금 바깥에 오도록 0.155 로 둔다.
  parts.push(drum(0.155, 0.155, 0.02, 4, [0, (HEAD.bottom + HEAD.top) / 2 - 0.01, 0], LAMP_DARK));
  const glass = new THREE.BoxGeometry(0.2, HEAD.top - HEAD.bottom, 0.2);
  glass.translate(0, (HEAD.bottom + HEAD.top) / 2, 0);
  return { frame: fuse(parts), glass: paint(glass, (_p, n) => 0.94 + 0.06 * Math.max(0, n.y)) };
}
