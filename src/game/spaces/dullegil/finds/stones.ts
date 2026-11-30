import * as THREE from "three";
import { mulberry32 } from "@/game/core/math";
import { faceted } from "@/game/core/shapes";
import { CAIRN_MAX } from "@/lib/profile";
import { facePaint, hash3, join, moss } from "./geo";

/**
 * 18차 디자인 보완: 나의 돌탑의 돌. 예전에는 같은 정십이면체를 눌러 쌓았다.
 * 이제는 돌마다 모양이 다르다: 정이십면체를 쪼개 꼭짓점을 조금씩 밀고, 위아래를 눌러 평평하게 해서
 * 서로 기대어 쌓일 만한 납작하고 각진 돌을 만든다. 돌마다 조금씩 돌려 앉히고, 실제 모양의 높이를 재어 위의 돌을 얹는다.
 *
 * - 밑돌(처음부터 있는 넷): 회색 화강암 빛. 면마다 밝기가 조금씩 다르고(돌의 결), 땅에 닿는 쪽은 젖어 짙으며,
 *   위를 본 면에는 이끼가, 드문드문 옅은 지의류가 앉았다. 둘레에 반쯤 묻힌 조약돌과 이끼 방석이 있다.
 * - 방문자가 올린 돌(최대 CAIRN_MAX 개): 냇가의 조약돌처럼 덜 각지고 밝다. 산넘어산의 색(아이보리, 선넘어선 보라,
 *   서울로 하늘색, 산넘어산 초록)을 아주 옅게 머금은 돌이 번갈아 놓여, 내가 올린 돌이 밑돌과 구별된다.
 * 돌의 수·순서·크기의 줄어듦·돌탑이 자라는 높이는 예전과 같다(배율 1.5, 밑돌 넷, 위로 갈수록 작아지는 반지름).
 */

export const BASE_STONES = 4;
/** 공간에서의 배율(예전 돌탑과 같다). */
export const CAIRN_SCALE = 1.5;

const GRANITE = ["#9C9D92", "#A9A598", "#90948B", "#ADA89A"].map((c) => new THREE.Color(c));
const DAMP = new THREE.Color("#666A60");
const LICHEN = new THREE.Color("#C8CBA0");
const MOSS_ON_STONE = [new THREE.Color("#6F9460"), new THREE.Color("#83A86A")];
/** 방문자의 돌: 회갈색 조약돌에 산넘어산의 색을 아주 옅게 섞었다(아이보리·보라·하늘·초록이 번갈아). */
const PEBBLE = ["#D9D3C4", "#C9C1D7", "#BFCCD3", "#C7CFBD", "#D3C5B1", "#CEC6DA", "#C3D0D6", "#D8D1C2", "#C9D1C0"].map((c) =>
  // 색이 너무 또렷하면 사탕처럼 보여, 돌의 회색 쪽으로 조금 되돌린다.
  new THREE.Color(c).lerp(new THREE.Color("#C8C4BA"), 0.35),
);

/** i 번째 돌의 가로 반지름(예전과 같은 규칙). */
function stoneRadius(i: number): number {
  return i < BASE_STONES ? 0.36 - i * 0.045 : Math.max(0.085, 0.19 - (i - BASE_STONES) * 0.012);
}

/**
 * 납작하고 각진 돌 하나(가운데가 원점). 위아래를 눌러 평평한 면을 만들어, 쌓았을 때 서로 기댈 수 있다.
 * wedge 만큼 한쪽이 두껍고 다른 쪽이 얇은 쐐기 꼴이 된다(돌탑의 돌은 대개 반듯하지 않다).
 */
function pebble(seed: number, r: number, flat: number, depth: number, jitter: number, wedge = 0): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const pos = g.getAttribute("position");
  const cap = 0.6;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // 같은 자리의 꼭짓점은 같은 양만큼 밀어 면이 벌어지지 않는다.
    const k = 1 + (hash3(Math.round(x * 40), Math.round(y * 40), Math.round(z * 40), seed) - 0.5) * 2 * jitter;
    let ny = y * k;
    if (Math.abs(ny) > cap) ny = Math.sign(ny) * (cap + (Math.abs(ny) - cap) * 0.3);
    pos.setXYZ(i, x * k * r, ny * r * flat * (1 + wedge * x), z * k * r * depth);
  }
  return g;
}

export interface CairnStone {
  geometry: THREE.BufferGeometry;
  x: number;
  y: number;
  z: number;
}

export interface CairnLayout {
  /** 밑돌 넷과 둘레의 조약돌·이끼(한 덩어리). */
  base: THREE.BufferGeometry;
  /** 방문자가 올리는 돌. i 번째 돌은 언제나 같은 모양·자리다(가운데가 원점인 도형과 그 자리). */
  stones: CairnStone[];
}

let layout: CairnLayout | null = null;

/** 돌탑 전체의 배치를 한 번 계산한다. 아래에서부터 실제 모양의 높이를 재어 쌓으므로, 돌의 수와 상관없이 i 번째 돌의 자리는 같다. */
export function cairnLayoutOnce(): CairnLayout {
  if (layout) return layout;
  const rng = mulberry32(77);
  const baseParts: THREE.BufferGeometry[] = [];
  const stones: CairnStone[] = [];
  const box = new THREE.Box3();
  let top = 0;
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < BASE_STONES + CAIRN_MAX; i++) {
    const visitor = i >= BASE_STONES;
    const r = stoneRadius(i);
    // 두께·깊이·쐐기를 돌마다 달리한다. 평균 두께는 예전 돌탑과 같은 높이로 자라도록 맞췄다(다 쌓으면 약 1.9m).
    const g = visitor
      ? pebble(300 + i * 7, r, 0.32 + rng() * 0.12, 0.72 + rng() * 0.18, 0.1, (rng() - 0.5) * 0.6)
      : pebble(100 + i * 13, r, i === 0 ? 0.42 : 0.44 + rng() * 0.06, 0.84 + rng() * 0.08, 0.13, (rng() - 0.5) * 0.4);
    // 돌마다 다른 방향으로 앉히고 조금 기울인다(반듯하게 쌓인 기둥처럼 보이지 않게).
    g.rotateY(rng() * Math.PI * 2);
    g.rotateX((rng() - 0.5) * 0.22);
    g.rotateZ((rng() - 0.5) * 0.22);
    g.computeBoundingBox();
    box.copy(g.boundingBox!);
    const bottom = -box.min.y;
    // 아래 돌의 윗면에 조금 파묻히게 얹는다(울퉁불퉁한 면끼리 맞물린 깊이). 맨 밑돌은 땅에 3할쯤 묻힌다.
    const y = top - bottom * (i === 0 ? 0.32 : 0.26) + bottom;
    // 위의 돌은 아래 돌 위에서 조금씩 비켜 앉는다.
    if (i > 0) {
      cx = cx * 0.45 + (rng() - 0.5) * r * 0.36;
      cz = cz * 0.45 + (rng() - 0.5) * r * 0.36;
    }
    top = y + box.max.y;
    if (!visitor) {
      g.translate(cx, y, cz);
      baseParts.push(paintGranite(g, i));
    } else {
      stones.push({ geometry: paintPebble(g, i - BASE_STONES), x: cx, y, z: cz });
    }
  }
  // 밑돌 둘레: 반쯤 묻힌 조약돌 아홉, 이끼 방석 셋.
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + rng() * 0.5;
    const d = 0.4 + rng() * 0.09;
    const r = 0.032 + rng() * 0.03;
    const g = pebble(500 + k * 3, r, 0.62, 0.9, 0.16);
    g.rotateY(rng() * Math.PI);
    g.translate(Math.cos(a) * d, r * 0.1, Math.sin(a) * d);
    baseParts.push(paintGranite(g, k % GRANITE.length));
  }
  baseParts.push(moss(41, [0.27, 0.12, 0.17], [0.11, 0.045, 0.08], 0.4));
  baseParts.push(moss(43, [-0.3, 0.03, 0.2], [0.12, 0.05, 0.1], 1.1));
  baseParts.push(moss(47, [-0.12, 0.02, -0.38], [0.1, 0.04, 0.09], 2.0));
  layout = { base: join(baseParts), stones };
  return layout;
}

/** 밑돌의 색: 돌의 결(면마다 밝기), 볕을 받는 윗면, 땅 가까이 젖은 아랫부분, 위를 본 면의 이끼와 드문 지의류. */
function paintGranite(g: THREE.BufferGeometry, index: number): THREE.BufferGeometry {
  const tone = GRANITE[index % GRANITE.length];
  return facePaint(g, (c, n, out) => {
    const grain = hash3(Math.round(c.x * 90), Math.round(c.y * 90), Math.round(c.z * 90), 7 + index);
    out.copy(tone).multiplyScalar(0.9 + grain * 0.14);
    out.multiplyScalar(0.84 + Math.max(0, n.y) * 0.2 - Math.max(0, -n.y) * 0.14);
    out.lerp(DAMP, (1 - THREE.MathUtils.smoothstep(c.y, 0.0, 0.14)) * 0.55);
    // 맨 아래 두 돌의 위를 본 면에는 이끼가, 드문드문 옅은 지의류가 앉았다.
    if (index <= 1 && n.y > 0.3 && grain < 0.42 && c.y < 0.3) out.copy(MOSS_ON_STONE[grain < 0.2 ? 0 : 1]).multiplyScalar(0.85 + n.y * 0.2);
    else if (grain > 0.93 && n.y > -0.1) out.lerp(LICHEN, 0.65);
  });
}

/** 방문자의 돌: 밝은 조약돌 색. 면마다 아주 조금 다르고, 윗면이 밝다. */
function paintPebble(g: THREE.BufferGeometry, index: number): THREE.BufferGeometry {
  const tone = PEBBLE[index % PEBBLE.length];
  return facePaint(g, (c, n, out) => {
    const grain = hash3(Math.round(c.x * 120), Math.round(c.y * 120), Math.round(c.z * 120), 31 + index);
    out.copy(tone).multiplyScalar(0.93 + grain * 0.08);
    out.multiplyScalar(0.86 + Math.max(0, n.y) * 0.18 - Math.max(0, -n.y) * 0.12);
  });
}

let material: THREE.MeshLambertMaterial | null = null;

/** 돌의 재질: 공통 도구의 각진 재질(꼭짓점의 색이 실제 색). 밑돌과 방문자의 돌이 함께 쓴다. */
export function cairnMaterialOnce(): THREE.MeshLambertMaterial {
  if (!material) material = faceted("#ffffff");
  return material;
}
