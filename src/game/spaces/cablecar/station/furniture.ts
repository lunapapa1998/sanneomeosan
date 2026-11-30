import * as THREE from "three";
import { beam, octSlab, type Kit } from "../kit";
import type { Batch } from "../build";
import type { Placed } from "../world";
import { BRAND_GREEN, GLASS_DARK, IRON, IVORY, PLANKS, RUBBER, STEEL_DARK, STEEL_LIGHT, STONE, WOOD, WOOD_DARK, WOOD_DEEP } from "./palette";

/**
 * 18차 디자인 보완(승강장): 가로등, 망원경, 벤치, 안내판의 받침.
 * 자리·방향·충돌체는 world.ts 그대로이고, 벤치의 좌판 높이(0.46m)와 안내판 글씨판의 크기·자리도 그대로다.
 */

/** 가로등: 팔각 받침, 가늘어지는 기둥과 고리, 네 기둥의 등롱(빛나는 유리는 따로), 지붕과 꼭지. */
export function lamp(frame: Kit, glow: Batch, x: number, y: number, z: number): void {
  frame.add(octSlab(0.17, 0.17, 0.05, y, y + 0.12), BRAND_GREEN, x, 0, z, 0, 0, 0, { tone: 0.9 });
  frame.add(octSlab(0.12, 0.12, 0.035, y + 0.12, y + 0.32), BRAND_GREEN, x, 0, z);
  frame.cyl(0.042, 0.06, 2.76, 6, BRAND_GREEN, x, y + 1.7, z);
  for (const h of [0.34, 2.2, 3.03]) frame.cyl(0.072, 0.072, 0.05, 6, BRAND_GREEN, x, y + h, z, 0, 0, 0, { tone: 0.85 });
  // 등롱
  frame.box(0.3, 0.04, 0.3, BRAND_GREEN, x, y + 3.08, z);
  for (const sx of [-0.13, 0.13]) {
    for (const sz of [-0.13, 0.13]) frame.box(0.028, 0.46, 0.028, BRAND_GREEN, x + sx, y + 3.33, z + sz);
  }
  frame.box(0.33, 0.045, 0.33, BRAND_GREEN, x, y + 3.58, z, 0, 0, 0, { tone: 0.9 });
  frame.add(new THREE.ConeGeometry(0.28, 0.2, 4, 1), BRAND_GREEN, x, y + 3.7, z, Math.PI / 4, 0, 0, { tone: 0.82 });
  frame.add(new THREE.IcosahedronGeometry(0.045, 0), BRAND_GREEN, x, y + 3.84, z);
  glow.box(0.22, 0.42, 0.22, x, y + 3.33, z);
}

/** 동전을 넣는 망원경: 받침과 기둥, U자 받침대, 초록 몸통과 렌즈 통, 아이보리 차양, 눈 대는 곳. */
export function viewer(kit: Kit, v: Placed, y: number): void {
  kit.at(v.x, y, v.z, v.heading);
  kit.add(octSlab(0.2, 0.2, 0.06, 0, 0.05), STEEL_DARK);
  kit.cyl(0.072, 0.1, 0.93, 8, STEEL_LIGHT, 0, 0.515, 0);
  kit.cyl(0.11, 0.11, 0.06, 8, STEEL_DARK, 0, 0.99, 0);
  // 동전 넣는 상자(뒤쪽)
  kit.box(0.13, 0.17, 0.08, IVORY, 0, 0.82, -0.1);
  kit.box(0.05, 0.008, 0.01, RUBBER, 0, 0.87, -0.142);
  // U자 받침대
  kit.box(0.52, 0.05, 0.12, STEEL_DARK, 0, 1.04, 0);
  for (const sx of [-0.245, 0.245]) kit.box(0.05, 0.25, 0.12, STEEL_DARK, sx, 1.165, 0);
  for (const sx of [-0.29, 0.29]) kit.cyl(0.05, 0.05, 0.06, 8, BRAND_GREEN, sx, 1.24, 0, 0, 0, Math.PI / 2);
  // 몸통은 축(높이 1.24)을 중심으로 앞이 조금 숙여진다(산 아래 서울을 본다).
  const tilt = 0.1;
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  const part = (dy: number, dz: number): [number, number] => [1.24 + dy * c - dz * s, dy * s + dz * c];
  {
    const [py, pz] = part(0, 0.02);
    kit.box(0.42, 0.22, 0.34, BRAND_GREEN, 0, py, pz, 0, tilt);
  }
  {
    const [py, pz] = part(0.125, 0.06);
    kit.box(0.44, 0.025, 0.42, IVORY, 0, py, pz, 0, tilt);
  }
  for (const sx of [-0.1, 0.1]) {
    const [py, pz] = part(0, 0.22);
    kit.cyl(0.068, 0.068, 0.11, 8, BRAND_GREEN, sx, py, pz, 0, Math.PI / 2 + tilt, 0, { tone: 0.9 });
    const [gy, gz] = part(0, 0.28);
    kit.cyl(0.054, 0.054, 0.012, 8, GLASS_DARK, sx, gy, gz, 0, Math.PI / 2 + tilt, 0, { even: true });
  }
  {
    const [py, pz] = part(0.02, -0.2);
    kit.box(0.34, 0.1, 0.07, IRON, 0, py, pz, 0, tilt);
  }
  for (const sx of [-0.08, 0.08]) {
    const [py, pz] = part(0.02, -0.255);
    kit.cyl(0.036, 0.036, 0.05, 8, RUBBER, sx, py, pz, 0, Math.PI / 2 + tilt, 0);
  }
  kit.at();
}

/** 벤치: 나무 널 네 장의 좌판과 기울어진 등널 세 장, 무쇠 옆틀(다리·등받이 기둥·팔걸이)과 아래의 버팀대. 좌판 윗면 0.46m. */
export function bench(kit: Kit, b: Placed, y: number): void {
  kit.at(b.x, y, b.z, b.heading);
  const L = 1.72;
  [0.175, 0.05, -0.075, -0.2].forEach((z, i) => kit.box(L, 0.035, 0.105, PLANKS[i % PLANKS.length], 0, 0.4425, z, 0, 0, 0, { tone: 0.88 }));
  // 등널: 아래에서 위로 갈수록 뒤로 기운다.
  const back = -0.19;
  [0.62, 0.76, 0.9].forEach((h, i) => kit.box(L, 0.085, 0.03, PLANKS[(i + 2) % PLANKS.length], 0, h, -0.27 - (h - 0.5) * 0.19, 0, back, 0, { tone: 0.86 }));
  for (const sx of [-0.77, 0.77]) {
    beam(kit, [sx, 0, 0.21], [sx, 0.425, 0.18], 0.06, 0.06, IRON);
    beam(kit, [sx, 0, -0.25], [sx, 0.43, -0.25], 0.06, 0.06, IRON);
    beam(kit, [sx, 0.43, -0.25], [sx, 1.0, -0.36], 0.055, 0.055, IRON);
    beam(kit, [sx, 0.41, 0.25], [sx, 0.41, -0.28], 0.05, 0.05, IRON);
    // 팔걸이: 나무 손잡이와 앞의 받침
    beam(kit, [sx, 0.425, 0.2], [sx, 0.655, 0.2], 0.04, 0.04, IRON);
    kit.box(0.075, 0.04, 0.5, WOOD_DARK, sx, 0.675, -0.03);
    for (const fz of [0.21, -0.25]) kit.box(0.09, 0.03, 0.1, IRON, sx, 0.015, fz, 0, 0, 0, { tone: 0.8 });
  }
  kit.box(1.5, 0.04, 0.04, IRON, 0, 0.14, -0.03);
  kit.at();
}

/**
 * 안내판의 받침: 돌 받침 위의 두 기둥, 아래 가로대, 글씨판을 두른 나무 테와 아래 선반, 지붕(널 두 장, 비늘 줄, 초록 용마루), 지붕 버팀대.
 * 글씨판(BoardFace)은 판 앞 4cm 에 그대로 걸리고, 테는 글씨판 바깥에서만 앞으로 나온다.
 * 판(글씨 뒤의 나무)은 solid 에 넣어 예전처럼 카메라 가까이에서도 비치지 않는다.
 */
export function signStand(fine: Kit, solid: Kit, sign: Placed, y: number): void {
  fine.at(sign.x, y, sign.z, sign.heading);
  solid.at(sign.x, y, sign.z, sign.heading);
  for (const sx of [-0.86, 0.86]) {
    solid.box(0.26, 0.16, 0.26, STONE, sx, 0.08, 0);
    fine.box(0.12, 2.06, 0.12, WOOD_DARK, sx, 1.19, 0);
    fine.box(0.15, 0.05, 0.15, WOOD_DEEP, sx, 2.2, 0);
    // 지붕 버팀대(앞뒤)
    for (const sz of [-1, 1]) beam(fine, [sx, 1.98, 0], [sx, 2.18, sz * 0.26], 0.05, 0.045, WOOD_DARK);
  }
  fine.box(1.6, 0.08, 0.06, WOOD_DARK, 0, 0.55, 0);
  // 글씨판 뒤의 나무 판
  solid.box(1.62, 1.04, 0.07, WOOD, 0, 1.36, 0);
  // 테: 글씨판(가로 ±0.76, 세로 0.885~1.835)의 바깥만 두른다.
  fine.box(1.72, 0.06, 0.1, WOOD, 0, 1.875, 0.01, 0, 0, 0, { tone: 1.05 });
  fine.box(1.72, 0.06, 0.1, WOOD, 0, 0.845, 0.01, 0, 0, 0, { tone: 1.05 });
  for (const sx of [-0.8, 0.8]) fine.box(0.06, 1.09, 0.1, WOOD, sx, 1.36, 0.01, 0, 0, 0, { tone: 1.05 });
  fine.box(1.76, 0.035, 0.13, WOOD_DARK, 0, 0.8, 0.035);
  // 뒷면: 판을 붙잡는 가로 띠와 X자 버팀(뒤에서 보아도 만든 물건처럼 보이게)
  for (const h of [1.0, 1.72]) fine.box(1.62, 0.07, 0.035, WOOD_DARK, 0, h, -0.052);
  beam(fine, [-0.74, 0.92, -0.05], [0.74, 1.8, -0.05], 0.03, 0.06, WOOD_DARK, { tone: 0.92 });
  beam(fine, [0.74, 0.92, -0.05], [-0.74, 1.8, -0.05], 0.03, 0.06, WOOD_DARK, { tone: 0.92 });
  // 지붕: 용마루에서 앞뒤로 내려오는 널과 비늘 줄
  const tilt = 0.54;
  for (const side of [-1, 1]) {
    const cy = 2.245;
    const cz = side * 0.21;
    const t = side * tilt;
    fine.box(2.26, 0.04, 0.5, WOOD_DEEP, 0, cy, cz, 0, t);
    for (const along of [-0.12, 0.04, 0.2]) {
      // 널 윗면 위의 비늘 줄: 널의 좌표에서 위로 0.03, 처마 쪽으로 along 만큼.
      const a = side * along;
      const dy = 0.03 * Math.cos(t) - a * Math.sin(t);
      const dz = 0.03 * Math.sin(t) + a * Math.cos(t);
      fine.box(2.3, 0.025, 0.07, WOOD_DARK, 0, cy + dy, cz + dz, 0, t, 0, { tone: 0.92 });
    }
  }
  fine.box(2.32, 0.06, 0.12, BRAND_GREEN, 0, 2.39, 0);
  fine.at();
  solid.at();
}
