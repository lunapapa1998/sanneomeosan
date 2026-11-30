import * as THREE from "three";
import { mulberry32 } from "@/game/core/math";
import { FLOOR, type PlanterSpec } from "./world";

/**
 * 18차 보완(실제 조형 개선): 광장 바닥.
 * 예전에는 1.7m 네모 판을 바둑판처럼 깐 평면이었다. 이제 손바닥 두세 뼘 크기의 돌(사고석)을 어긋나게(막쌓기 줄눈) 깔고,
 * 돌마다 윗모서리를 비스듬히 깎아 줄눈이 오목하게 파여 보인다. 가장자리에는 길고 밝은 테두리 돌을 둘렀고(난간이 그 위에 선다),
 * 가운데의 옅은 고리 무늬는 예전 자리 그대로 밝은 돌로 남겼다.
 * 돌의 길이·색이 조금씩 달라 같은 무늬가 되풀이되지 않는다. 한 도형으로 이어 붙여 한 번에 그린다.
 */

/** 돌의 윗면 높이. 캐릭터는 y = 0 을 걷는다(1.4cm 는 발밑에서 보이지 않는다). */
const TOP = 0.014;
/** 돌 가장자리의 높이. 바닥 기단의 윗면(-0.03)보다 위라서 줄눈 사이로 어두운 기단이 보인다. */
const EDGE = -0.012;
/** 깎은 모서리의 너비. */
const BEVEL = 0.03;
/** 돌 사이의 줄눈. */
const JOINT = 0.028;
/** 테두리 돌의 너비. */
const BORDER = 0.72;

// 푸른 기가 도는 화강암에 따뜻한 잿빛 돌을 섞는다. 달빛 아래에서 바닥이 한 가지 보랏빛으로 뭉개지지 않는다.
const GRANITE = ["#8A92A7", "#7E879C", "#939AAE", "#858C9F", "#8C8B96", "#8F8C93"].map((c) => new THREE.Color(c));
const BORDER_STONE = new THREE.Color("#A2A8B8");
const RING = new THREE.Color("#A7ABBA");
const CENTER = new THREE.Color("#717A90");

/** 윗면이 평평하고 네 모서리가 깎인 돌 하나(삼각형 10개). x0..x1, z0..z1 은 줄눈을 뺀 바깥 윤곽. */
function stone(pos: number[], col: number[], x0: number, x1: number, z0: number, z1: number, color: THREE.Color, top = TOP): void {
  const b = Math.min(BEVEL, (x1 - x0) * 0.3, (z1 - z0) * 0.3);
  const o = [
    [x0, EDGE, z0],
    [x1, EDGE, z0],
    [x1, EDGE, z1],
    [x0, EDGE, z1],
  ];
  const i = [
    [x0 + b, top, z0 + b],
    [x1 - b, top, z0 + b],
    [x1 - b, top, z1 - b],
    [x0 + b, top, z1 - b],
  ];
  const quad = (a: number[], bb: number[], c: number[], d: number[], k: number) => {
    // 위에서 보아 시계 반대 방향(면이 위·바깥을 본다).
    for (const p of [a, d, c, a, c, bb]) {
      pos.push(p[0], p[1], p[2]);
      col.push(color.r * k, color.g * k, color.b * k);
    }
  };
  quad(i[0], i[1], i[2], i[3], 1);
  // 깎은 모서리는 윗면보다 조금 어둡게 칠해, 달빛이 비스듬히 들어도 돌 하나하나의 윤곽이 읽힌다.
  quad(o[0], o[1], i[1], i[0], 0.86);
  quad(o[1], o[2], i[2], i[1], 0.9);
  quad(o[2], o[3], i[3], i[2], 0.94);
  quad(o[3], o[0], i[0], i[3], 0.9);
}

export function pavingGeometry(planters: readonly PlanterSpec[]): THREE.BufferGeometry {
  const rng = mulberry32(17);
  const pos: number[] = [];
  const col: number[] = [];
  const color = new THREE.Color();
  const g = JOINT / 2;

  // 화단 아래에 깔릴 돌은 그리지 않는다(어차피 보이지 않는다).
  const hidden = (x: number, z: number) =>
    planters.some((p) => Math.abs(x - p.x) < p.w / 2 - 0.1 && Math.abs(z - p.z) < p.d / 2 - 0.1);

  // --- 테두리: 길고 밝은 판석. 네 변을 두르고, 모서리는 정사각형 돌로 맞춘다 ---
  const run = (from: number, to: number, fixed0: number, fixed1: number, alongX: boolean) => {
    const length = to - from;
    const count = Math.max(1, Math.round(length / 1.45));
    const step = length / count;
    for (let k = 0; k < count; k++) {
      const a = from + step * k + g;
      const b = from + step * (k + 1) - g;
      const mid = (a + b) / 2;
      if (alongX ? hidden(mid, (fixed0 + fixed1) / 2) : hidden((fixed0 + fixed1) / 2, mid)) continue;
      color.copy(BORDER_STONE).multiplyScalar(0.94 + rng() * 0.1);
      if (alongX) stone(pos, col, a, b, fixed0 + g, fixed1 - g, color);
      else stone(pos, col, fixed0 + g, fixed1 - g, a, b, color);
    }
  };
  const inX0 = FLOOR.minX + BORDER;
  const inX1 = FLOOR.maxX - BORDER;
  const inZ0 = FLOOR.minZ + BORDER;
  const inZ1 = FLOOR.maxZ - BORDER;
  run(inX0, inX1, FLOOR.minZ, inZ0, true);
  run(inX0, inX1, inZ1, FLOOR.maxZ, true);
  run(inZ0, inZ1, FLOOR.minX, inX0, false);
  run(inZ0, inZ1, inX1, FLOOR.maxX, false);
  for (const [x0, z0] of [
    [FLOOR.minX, FLOOR.minZ],
    [inX1, FLOOR.minZ],
    [FLOOR.minX, inZ1],
    [inX1, inZ1],
  ]) {
    if (hidden(x0 + BORDER / 2, z0 + BORDER / 2)) continue;
    color.copy(BORDER_STONE).multiplyScalar(0.9);
    stone(pos, col, x0 + g, x0 + BORDER - g, z0 + g, z0 + BORDER - g, color);
  }

  // --- 안쪽: 줄마다 어긋나게 깐 사고석. 돌의 길이가 조금씩 달라 줄눈이 고르게 반복되지 않는다 ---
  const ROW = 0.62;
  const rows = Math.round((inZ1 - inZ0) / ROW);
  const depth = (inZ1 - inZ0) / rows;
  for (let r = 0; r < rows; r++) {
    const z0 = inZ0 + r * depth;
    const z1 = z0 + depth;
    let x = inX0;
    // 줄의 첫 돌을 반쯤 잘라 윗줄과 줄눈이 엇갈리게 한다.
    let first = r % 2 ? 0.42 + rng() * 0.12 : 0.8 + rng() * 0.2;
    while (x < inX1 - 0.05) {
      const length = first || 0.72 + rng() * 0.34;
      first = 0;
      let x1 = Math.min(inX1, x + length);
      // 끝에 너무 짧은 조각이 남으면 이번 돌을 늘려 채운다.
      if (inX1 - x1 < 0.3) x1 = inX1;
      const cx = (x + x1) / 2;
      const cz = (z0 + z1) / 2;
      const tone = rng();
      const shade = 0.93 + rng() * 0.12;
      if (!hidden(cx, cz)) {
        color.copy(GRANITE[Math.floor(tone * GRANITE.length) % GRANITE.length]);
        // 예전 바닥의 고리 무늬를 같은 자리에 밝은 돌로 남기고, 한가운데는 짙은 돌로 눈길을 모은다.
        const ring = Math.hypot(cx, cz - 0.4);
        if (ring > 5.3 && ring < 6.9) color.lerp(RING, 0.8);
        else if (ring < 1.3) color.lerp(CENTER, 0.7);
        color.multiplyScalar(shade);
        stone(pos, col, x + g, x1 - g, z0 + g, z1 - g, color);
      }
      x = x1;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}
