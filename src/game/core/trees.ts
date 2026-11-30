import * as THREE from "three";
import { enhanceFoliage } from "./instancing";
import { mulberry32, smoothstep } from "./math";
import { faceted, firTier, fuse, limb, lump, trunk, trunkOffset, type LumpOptions } from "./shapes";

/**
 * 18차 디자인 보완: 나무 한 그루의 모양을 코드로 빚는다. 모든 공간의 숲이 함께 쓴다(지금은 남산둘레길이 쓴다).
 * 예전에는 원기둥 하나에 정이십면체 두세 개(또는 원뿔 세 개)를 얹은 모양이었다. 이제는 나무마다
 * 뿌리가 벌어지고 휘어진 줄기, 땅을 움켜쥔 뿌리, 줄기에서 잎 뭉치로 뻗는 가지, 울퉁불퉁한 잎 뭉치 여러 개로 된 수관을 갖는다.
 *
 * - pine: 소나무. 줄기가 길고 휘어 있으며, 가지 끝마다 납작한 잎 뭉치가 층층이 얹힌다(남산의 소나무처럼 아래가 훤하다).
 *   껍질은 밑동이 잿빛 갈색이고 위로 갈수록 붉어진다(적송의 줄기).
 * - leaf: 활엽수(신갈나무 같은 둥근 나무). 줄기가 짧고 위에서 갈라지며, 잎 뭉치가 둥글게 부푼다.
 * - spread: 옆으로 넓게 퍼지는 나무(단풍나무, 벚나무). 우산처럼 낮고 넓은 수관.
 * - fir: 침엽수(전나무·잣나무). 가장자리가 들쭉날쭉한 단이 층층이 쌓인다.
 *
 * 모양은 나무 기준 좌표(뿌리가 원점, 크기 1)로 만든다. 나무마다 자리·방향·기울기·크기만 달리해 한꺼번에 그린다(인스턴스).
 * 같은 종류라도 몇 가지 변형(variant)을 두어, 숲이 같은 나무의 복사처럼 보이지 않게 한다.
 *
 * 색의 약속: 도형의 color 는 "밝기와 색조의 배율"이다(1이 기본). 인스턴스 색(줄기 색, 잎 색)에 곱해진다.
 * 그래서 같은 모양으로 소나무의 초록과 벚나무의 분홍을 함께 낼 수 있다.
 *
 * detail: "low" 는 휴대전화와 낮은 화질용이다. 잎 뭉치를 20면 덩어리로, 작은 잎 뭉치와 뿌리를 덜어 삼각형을 4분의 1쯤으로 줄인다.
 */

export type TreeKind = "pine" | "leaf" | "spread" | "fir";
export type TreeDetail = "high" | "low";

export interface TreeModel {
  /** 줄기와 가지(뿌리 포함). */
  wood: THREE.BufferGeometry;
  /** 잎(수관). */
  leaf: THREE.BufferGeometry;
}

type Lobe = readonly [x: number, y: number, z: number, radius: number, flatten: number];
type Rgb = readonly [number, number, number];

/** 종류마다의 변형 수. */
export const TREE_VARIANTS: Record<TreeKind, number> = { pine: 3, leaf: 3, spread: 2, fir: 2 };

interface Recipe {
  height: number;
  radius: number;
  bend: number;
  /** 줄기 꼭대기의 굵기(밑동이 1). */
  top: number;
  /** 잎 뭉치들. */
  lobes: readonly Lobe[];
  /** 가지: 줄기의 어느 높이(0..1)에서 몇 번째 잎 뭉치로 뻗는지와 굵기. */
  limbs: readonly (readonly [from: number, lobe: number, radius: number])[];
  shade: [number, number];
  leaf: LumpOptions;
  /** 껍질 색조: 밑동과 꼭대기의 색 배율. 줄기 색(인스턴스 색)에 곱해진다. */
  bark: readonly [base: Rgb, crown: Rgb];
  /** 땅 위로 드러난 뿌리의 수. */
  roots: number;
}

/** 소나무 껍질: 밑동은 잿빛, 위로 갈수록 붉은 갈색. */
const PINE_BARK: readonly [Rgb, Rgb] = [
  [0.8, 0.8, 0.86],
  [1.16, 0.92, 0.8],
];
/** 활엽수 껍질: 밑동이 조금 어둡고 위가 밝은 잿빛 갈색. */
const LEAF_BARK: readonly [Rgb, Rgb] = [
  [0.82, 0.84, 0.86],
  [1.04, 1.0, 0.96],
];

const PINES: Recipe[] = [
  {
    height: 4.7,
    radius: 0.2,
    bend: 2.2,
    top: 0.5,
    lobes: [
      [0, 4.8, 0, 1.75, 0.34],
      [0.95, 5.32, 0.35, 1.25, 0.36],
      [-0.75, 5.78, -0.45, 1.05, 0.38],
      [0.2, 6.28, 0.1, 0.8, 0.42],
      [-1.75, 3.95, 0.5, 0.85, 0.36],
      [1.6, 3.55, -0.9, 0.7, 0.38],
    ],
    limbs: [
      [0.94, 1, 0.075],
      [0.96, 2, 0.07],
      [0.7, 4, 0.08],
      [0.62, 5, 0.07],
    ],
    shade: [0.7, 1.14],
    leaf: { jitter: 0.24, shade: [0.66, 1.12] },
    bark: PINE_BARK,
    roots: 4,
  },
  {
    height: 5.0,
    radius: 0.2,
    bend: 1.4,
    top: 0.52,
    lobes: [
      [0.2, 5.08, 0, 1.6, 0.34],
      [-0.9, 5.58, 0.4, 1.2, 0.36],
      [0.7, 6.02, -0.5, 1.0, 0.38],
      [-0.1, 6.5, 0, 0.75, 0.42],
      [1.9, 4.25, 0.6, 0.9, 0.36],
      [-1.5, 3.65, -0.7, 0.65, 0.38],
    ],
    limbs: [
      [0.95, 1, 0.075],
      [0.96, 2, 0.07],
      [0.72, 4, 0.085],
      [0.6, 5, 0.065],
    ],
    shade: [0.7, 1.14],
    leaf: { jitter: 0.24, shade: [0.66, 1.12] },
    bark: PINE_BARK,
    roots: 3,
  },
  {
    height: 4.4,
    radius: 0.21,
    bend: 2.8,
    top: 0.5,
    lobes: [
      [0, 4.5, 0, 1.9, 0.32],
      [1.0, 5.0, -0.3, 1.3, 0.36],
      [-0.9, 5.36, 0.5, 1.1, 0.38],
      [0.1, 5.9, 0, 0.85, 0.42],
      [-1.9, 3.55, -0.5, 0.8, 0.36],
    ],
    limbs: [
      [0.94, 1, 0.08],
      [0.95, 2, 0.07],
      [0.66, 4, 0.085],
    ],
    shade: [0.7, 1.14],
    leaf: { jitter: 0.24, shade: [0.66, 1.12] },
    bark: PINE_BARK,
    roots: 4,
  },
];

const LEAVES: Recipe[] = [
  {
    height: 2.5,
    radius: 0.23,
    bend: 0.7,
    top: 0.6,
    lobes: [
      [0, 3.55, 0, 1.5, 0.9],
      [1.0, 3.0, 0.35, 1.05, 0.85],
      [-0.9, 3.05, -0.4, 1.0, 0.85],
      [0.1, 2.85, -1.0, 0.85, 0.85],
      [-0.15, 2.95, 1.0, 0.85, 0.85],
      [0.35, 4.3, 0.2, 0.85, 0.85],
    ],
    limbs: [
      [0.8, 1, 0.1],
      [0.82, 2, 0.1],
      [0.86, 3, 0.08],
      [0.86, 4, 0.08],
    ],
    shade: [0.78, 1.06],
    leaf: { jitter: 0.2, shade: [0.7, 1.12] },
    bark: LEAF_BARK,
    roots: 3,
  },
  {
    height: 2.7,
    radius: 0.22,
    bend: 1.0,
    top: 0.58,
    lobes: [
      [0, 3.85, 0, 1.35, 1.0],
      [0.8, 3.25, 0.3, 1.0, 0.9],
      [-0.8, 3.15, -0.3, 0.95, 0.9],
      [0, 3.05, 0.9, 0.8, 0.9],
      [0.1, 4.7, 0, 0.8, 0.9],
    ],
    limbs: [
      [0.82, 1, 0.1],
      [0.84, 2, 0.1],
      [0.86, 3, 0.08],
    ],
    shade: [0.78, 1.06],
    leaf: { jitter: 0.2, shade: [0.7, 1.12] },
    bark: LEAF_BARK,
    roots: 3,
  },
  {
    height: 2.3,
    radius: 0.25,
    bend: 0.5,
    top: 0.62,
    lobes: [
      [0, 3.4, 0, 1.6, 0.85],
      [1.2, 3.1, 0, 0.95, 0.8],
      [-1.15, 3.15, 0.2, 0.95, 0.8],
      [0.2, 3.0, -1.15, 0.9, 0.8],
      [-0.1, 3.05, 1.15, 0.9, 0.8],
    ],
    limbs: [
      [0.8, 1, 0.11],
      [0.8, 2, 0.11],
      [0.84, 3, 0.09],
      [0.84, 4, 0.09],
    ],
    shade: [0.78, 1.06],
    leaf: { jitter: 0.2, shade: [0.7, 1.12] },
    bark: LEAF_BARK,
    roots: 4,
  },
];

const SPREADS: Recipe[] = [
  {
    height: 3.1,
    radius: 0.2,
    bend: 1.2,
    top: 0.56,
    lobes: [
      [0, 4.05, 0, 1.4, 0.72],
      [1.2, 3.6, 0.35, 1.05, 0.7],
      [-1.1, 3.65, -0.45, 1.0, 0.7],
      [0.25, 3.5, 1.15, 0.9, 0.7],
      [-0.2, 3.55, -1.2, 0.9, 0.7],
    ],
    limbs: [
      [0.66, 1, 0.09],
      [0.68, 2, 0.09],
      [0.74, 3, 0.075],
      [0.74, 4, 0.075],
    ],
    shade: [0.78, 1.04],
    leaf: { jitter: 0.2, shade: [0.74, 1.1] },
    bark: LEAF_BARK,
    roots: 3,
  },
  {
    height: 3.2,
    radius: 0.2,
    bend: 1.8,
    top: 0.56,
    lobes: [
      [0.1, 4.2, 0, 1.25, 0.75],
      [1.35, 3.7, -0.2, 1.0, 0.7],
      [-1.25, 3.6, 0.3, 1.05, 0.7],
      [0, 3.45, 1.25, 0.85, 0.7],
      [0.1, 3.5, -1.2, 0.85, 0.7],
      [-0.6, 4.4, -0.2, 0.7, 0.75],
    ],
    limbs: [
      [0.64, 1, 0.09],
      [0.66, 2, 0.09],
      [0.72, 3, 0.075],
      [0.72, 4, 0.075],
    ],
    shade: [0.78, 1.04],
    leaf: { jitter: 0.2, shade: [0.74, 1.1] },
    bark: LEAF_BARK,
    roots: 3,
  },
];

const FIRS: { height: number; radius: number; tiers: readonly (readonly [y: number, radius: number, height: number])[] }[] = [
  {
    height: 1.4,
    radius: 0.17,
    tiers: [
      [0.85, 1.55, 1.5],
      [1.75, 1.3, 1.45],
      [2.6, 1.05, 1.35],
      [3.4, 0.78, 1.25],
      [4.1, 0.5, 1.1],
    ],
  },
  {
    height: 1.6,
    radius: 0.16,
    tiers: [
      [0.95, 1.35, 1.5],
      [1.85, 1.15, 1.5],
      [2.75, 0.92, 1.4],
      [3.6, 0.7, 1.3],
      [4.35, 0.46, 1.2],
    ],
  },
];

/** 잎 뭉치마다 조금씩 다른 색조(연두 쪽, 청록 쪽). 한 그루의 수관이 한 가지 초록으로 칠한 덩어리처럼 보이지 않게 한다. */
const LOBE_TONES: readonly Rgb[] = [
  [1, 1, 1],
  [1.06, 1.08, 0.92],
  [0.94, 0.98, 1.03],
  [1.1, 1.06, 0.88],
  [0.97, 1.0, 0.98],
];

/** 도형의 color(배율)에 위치에 따라 정한 색조를 곱한다. */
function recolor(geometry: THREE.BufferGeometry, tone: (y: number) => Rgb): void {
  const pos = geometry.getAttribute("position");
  const col = geometry.getAttribute("color") as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const [r, g, b] = tone(pos.getY(i));
    col.setXYZ(i, col.getX(i) * r, col.getY(i) * g, col.getZ(i) * b);
  }
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * 수관: 덩어리 여러 개를 자리에 놓고 잇는다.
 * 덩어리마다 색조를 조금 달리하고, 수관 전체로는 아래쪽(속)이 그늘지고 위쪽이 볕을 받게 칠한다.
 */
function crown(seed: number, lobes: readonly Lobe[], options: LumpOptions, detail: TreeDetail): THREE.BufferGeometry {
  const rng = mulberry32(seed * 977 + 13);
  let low = Infinity;
  let high = -Infinity;
  for (const [, y, , r, f] of lobes) {
    low = Math.min(low, y - r * f);
    high = Math.max(high, y + r * f);
  }
  const parts = lobes.map(([x, y, z, r, flatten], i) => {
    const g = lump(seed * 31 + i * 7, { ...options, detail: detail === "high" ? 1 : 0, squash: [1, flatten, 1] });
    g.rotateY(rng() * Math.PI * 2);
    g.scale(r, r, r);
    g.translate(x, y, z);
    const tone = LOBE_TONES[(i + seed) % LOBE_TONES.length];
    recolor(g, (py) => {
      const k = 0.8 + 0.26 * smoothstep(low, high, py);
      return [tone[0] * k, tone[1] * k, tone[2] * k];
    });
    return g;
  });
  return fuse(parts);
}

/** 밑동에서 땅으로 파고드는 뿌리. 줄기와 같은 껍질 색(밑동 쪽)으로 칠한다. */
function roots(seed: number, count: number, radius: number, base: Rgb): THREE.BufferGeometry[] {
  const rng = mulberry32(seed * 59 + 11);
  const turn = rng() * Math.PI * 2;
  return Array.from({ length: count }, (_, i) => {
    const a = turn + (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.7;
    const reach = radius * (2.6 + rng() * 1.2);
    // 줄기 밑동에서 낮고 길게 기어 나가 흙으로 들어간다(가시처럼 솟지 않게 낮게 눕힌다).
    const g = limb([Math.cos(a) * radius * 0.5, radius * 0.8, Math.sin(a) * radius * 0.5], [Math.cos(a) * reach, -radius * 0.55, Math.sin(a) * reach], radius * 0.5, 5);
    recolor(g, () => base);
    return g;
  });
}

function leafy(recipe: Recipe, seed: number, detail: TreeDetail): TreeModel {
  const high = detail === "high";
  // 낮은 화질에서는 작은 잎 뭉치(반지름 0.8 미만)를 덜어 낸다. 큰 덩어리 셋은 언제나 남긴다.
  const keep = recipe.lobes.map((lobe, i) => high || i < 3 || lobe[3] >= 0.8);
  const lobes = recipe.lobes.filter((_, i) => keep[i]);
  const stem = trunk(seed, { sides: high ? 7 : 5, rings: high ? 6 : 3, flare: 1.5, top: recipe.top, bend: recipe.bend, shade: recipe.shade });
  stem.scale(recipe.radius, recipe.height, recipe.radius);
  const [base, top] = recipe.bark;
  recolor(stem, (y) => mix(base, top, smoothstep(0, recipe.height * 0.75, y)));
  // 줄기가 휜 만큼 가지의 뿌리도 옮겨 붙인다.
  const at = (t: number): [number, number, number] => {
    const [ox, oz] = trunkOffset(seed, recipe.bend, t);
    return [ox * recipe.radius, recipe.height * t, oz * recipe.radius];
  };
  const limbs = recipe.limbs
    .filter(([, lobe]) => keep[lobe])
    .map(([from, lobe, radius]) => {
      const [x, y, z, r, flatten] = recipe.lobes[lobe];
      // 가지는 잎 뭉치의 아랫면 가운데로 들어간다. 높은 곳의 가지라 꼭대기의 껍질 색을 쓴다.
      const g = limb(at(from), [x * 0.92, y - r * flatten * 0.35, z * 0.92], radius, high ? 5 : 4);
      recolor(g, () => top);
      return g;
    });
  const rootParts = high ? roots(seed, recipe.roots, recipe.radius, base) : [];
  return { wood: fuse([stem, ...limbs, ...rootParts]), leaf: crown(seed, lobes, recipe.leaf, detail) };
}

function fir(variant: number, detail: TreeDetail): TreeModel {
  const high = detail === "high";
  const recipe = FIRS[variant % FIRS.length];
  const seed = 400 + variant;
  const stem = trunk(seed, { sides: high ? 6 : 5, rings: 2, flare: 1.3, top: 0.7, bend: 0, shade: [0.8, 1] });
  stem.scale(recipe.radius, recipe.height, recipe.radius);
  const last = recipe.tiers.length - 1;
  const tiers = recipe.tiers.map(([y, radius, height], i) => {
    const g = firTier(seed * 7 + i, high ? (i < 2 ? 9 : 7) : 6);
    g.scale(radius, height, radius);
    g.rotateY(i * 0.7 + variant);
    g.translate(0, y, 0);
    // 아래 단은 짙고, 새순이 돋는 위 단은 연하다.
    const t = i / last;
    recolor(g, () => [0.9 + t * 0.14, 0.92 + t * 0.16, 0.94 + t * 0.04]);
    return g;
  });
  return { wood: fuse([stem, ...(high ? roots(seed, 3, recipe.radius, [0.85, 0.85, 0.88]) : [])]), leaf: fuse(tiers) };
}

/** 나무 한 그루의 모양. 쓰고 나면 도형을 dispose 한다. */
export function treeModel(kind: TreeKind, variant: number, detail: TreeDetail = "high"): TreeModel {
  if (kind === "pine") return leafy(PINES[variant % PINES.length], 100 + variant, detail);
  if (kind === "leaf") return leafy(LEAVES[variant % LEAVES.length], 200 + variant, detail);
  if (kind === "spread") return leafy(SPREADS[variant % SPREADS.length], 300 + variant, detail);
  return fir(variant, detail);
}

/**
 * 줄기와 잎을 한 도형으로 이은 나무(그리기 호출을 반으로 줄인다).
 * 줄기의 색(bark)은 도형에 굽고, 잎은 인스턴스 색을 받는다: 꼭짓점마다 leafy(잎 1, 줄기 0)를 두어 treeMaterial 이 가른다.
 * 그래서 같은 모양의 소나무라도 나무마다 잎의 초록이 다르고, 줄기는 언제나 껍질 색이다.
 */
export function treeGeometry(kind: TreeKind, variant: number, detail: TreeDetail, bark: THREE.ColorRepresentation): THREE.BufferGeometry {
  const { wood, leaf } = treeModel(kind, variant, detail);
  const c = new THREE.Color(bark);
  recolor(wood, () => [c.r, c.g, c.b]);
  wood.setAttribute("leafy", new THREE.BufferAttribute(new Float32Array(wood.getAttribute("position").count), 1));
  leaf.setAttribute("leafy", new THREE.BufferAttribute(new Float32Array(leaf.getAttribute("position").count).fill(1), 1));
  return fuse([wood, leaf]);
}

/**
 * treeGeometry 를 그리는 재질. 바람에 흔들리고(줄기와 잎이 함께), 카메라 바로 앞에서는 점점이 비쳐 보인다(enhanceFoliage).
 * 잎만 인스턴스 색을 받고, 잎만 은은히 스스로 밝다(햇빛이 잎을 통과하는 느낌). 줄기는 굽힌 색 그대로다.
 */
export function treeMaterial(options: { sway: number; fadeNear: number; fadeFar: number; glow: THREE.ColorRepresentation; glowIntensity: number }): THREE.MeshLambertMaterial {
  const material = faceted("#ffffff", { emissive: options.glow, emissiveIntensity: options.glowIntensity });
  enhanceFoliage(material, { sway: options.sway, fadeNear: options.fadeNear, fadeFar: options.fadeFar });
  const foliage = material.onBeforeCompile;
  const foliageKey = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    foliage.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float leafy;\nvarying float vLeafy;").replace(
      "#include <color_vertex>",
      `vColor = vec4( 1.0 );
#ifdef USE_COLOR
  vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
  vColor.rgb *= mix( vec3( 1.0 ), instanceColor.rgb, leafy );
#endif
  vLeafy = leafy;`,
    );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vLeafy;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vLeafy;");
  };
  // 같은 흔들림·비침을 쓰는 다른 재질과 셰이더가 섞이지 않게 구분한다.
  material.customProgramCacheKey = () => `${foliageKey}:tree-leafy`;
  return material;
}
