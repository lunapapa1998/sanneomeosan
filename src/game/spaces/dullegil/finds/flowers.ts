import * as THREE from "three";
import { mulberry32 } from "@/game/core/math";
import { join, part, place, rod, soft, type Painter } from "./geo";

/**
 * 18차 디자인 보완: 길가의 들꽃. 예전에는 막대 끝에 납작한 공 하나와 점 하나였다.
 * 이제는 송이마다 꽃잎이 있고(종류마다 꽃잎의 수·모양·벌어짐이 다르다), 꽃받침, 살짝 휜 줄기, 줄기의 잎 두 장과 밑동의 잎이 있다.
 * 꽃의 자리·키·색은 예전과 같다(아이보리·노랑·선넘어선 보라·분홍). 실제 꽃의 이름을 붙이지 않는다(사실 정보를 지어내지 않는다).
 * 아홉 송이를 한 덩어리로 이어 그리기 호출 하나로 그린다. 바람에 흔들림은 꼭짓점 셰이더가 높이에 비례해 준다.
 */

/** 예전과 같은 아홉 송이: [x, z, 키, 색]. */
const BLOOMS = [
  [0, 0, 0.34, "#F4F0E7"],
  [0.22, 0.1, 0.28, "#F2C94C"],
  [-0.2, 0.14, 0.31, "#B7A7D8"],
  [0.1, -0.22, 0.26, "#F4F0E7"],
  [-0.14, -0.16, 0.36, "#F2C94C"],
  [0.3, -0.1, 0.3, "#B7A7D8"],
  [-0.32, -0.02, 0.27, "#F4F0E7"],
  [0.05, 0.27, 0.33, "#F29BB4"],
  [-0.05, -0.33, 0.29, "#F29BB4"],
] as const;

interface Style {
  petals: number;
  length: number;
  width: number;
  /** 꽃잎이 위로 들린 각도(오목한 꽃일수록 크다). */
  cup: number;
  /** 꽃잎 끝이 넓은 정도(0이면 고른 띠, 1이면 끝이 둥글게 넓다). */
  flare: number;
  heart: string;
  heartSize: number;
}

/** 색마다 다른 꽃의 모양. 아이보리는 가는 꽃잎이 많은 꽃, 노랑은 오목한 다섯 잎, 보라는 뾰족한 별꼴, 분홍은 넓고 둥근 다섯 잎. */
const STYLE: Record<string, Style> = {
  "#F4F0E7": { petals: 11, length: 0.048, width: 0.014, cup: 0.12, flare: 0.25, heart: "#E8B53A", heartSize: 0.022 },
  "#F2C94C": { petals: 5, length: 0.04, width: 0.037, cup: 0.55, flare: 0.9, heart: "#C79A2E", heartSize: 0.014 },
  "#B7A7D8": { petals: 5, length: 0.046, width: 0.026, cup: 0.3, flare: 0.1, heart: "#77619E", heartSize: 0.013 },
  "#F29BB4": { petals: 5, length: 0.042, width: 0.04, cup: 0.22, flare: 1, heart: "#F6DA8C", heartSize: 0.014 },
};

const STEM_LOW = new THREE.Color("#4F7D49");
const STEM_HIGH = new THREE.Color("#6E9E5E");
const LEAF = new THREE.Color("#5E8C55");
const LEAF_TIP = new THREE.Color("#86B46C");

/** 꽃잎 하나(꽃의 가운데에서 +x 로 뻗는다). 밑은 좁고 짙으며, 끝은 넓고 밝다. */
function petal(style: Style, color: THREE.Color, transform: THREE.Matrix4[]): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 7, 4);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    // 밑(-x)은 좁게: 끝이 둥근 꽃잎일수록 밑이 더 좁다.
    const w = 1 - style.flare * 0.55 * soft(0.3, -1, x);
    pos.setZ(i, pos.getZ(i) * w);
  }
  const deep = color.clone().multiplyScalar(0.8);
  const bright = color.clone().lerp(new THREE.Color("#FFFFFF"), 0.18);
  const paint: Painter = (p, _n, out) => out.copy(deep).lerp(color, soft(-1, -0.2, p.x)).lerp(bright, soft(0.2, 1, p.x) * 0.7);
  return part(g, paint, [place([style.length / 2, 0, 0], [0, 0, 0], [style.length / 2, 0.0035, style.width / 2]), ...transform]);
}

/** 잎 하나(+x 로 뻗는 버들잎 꼴). 끝으로 갈수록 밝다. */
function leaf(length: number, width: number, transform: THREE.Matrix4[]): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 6, 3);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    // 양 끝이 뾰족하고 가운데보다 조금 앞이 가장 넓다.
    pos.setZ(i, pos.getZ(i) * Math.pow(Math.max(0, Math.sin(((x + 1) / 2) * Math.PI)), 0.7));
  }
  return part(g, (p, _n, out) => out.copy(LEAF).lerp(LEAF_TIP, soft(-0.6, 1, p.x)), [place([length / 2, 0, 0], [0, 0, 0], [length / 2, 0.004, width / 2]), ...transform]);
}

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

function frame(at: THREE.Vector3, yaw: number, pitch: number, roll = 0): THREE.Matrix4 {
  return new THREE.Matrix4().compose(at, _q.setFromEuler(_e.set(pitch, yaw, roll, "YXZ")), new THREE.Vector3(1, 1, 1));
}

let flowerGeometry: THREE.BufferGeometry | null = null;

/** 아홉 송이를 한 덩어리로(숲길에 꽃밭은 하나라 한 번 만들어 다시 쓴다). 기준: 꽃밭의 가운데 땅, 위가 +y. */
export function flowersGeometryOnce(): THREE.BufferGeometry {
  if (flowerGeometry) return flowerGeometry;
  const rng = mulberry32(424);
  const parts: THREE.BufferGeometry[] = [];
  BLOOMS.forEach(([x, z, h, hex], index) => {
    const style = STYLE[hex];
    const color = new THREE.Color(hex);
    const lean = new THREE.Vector2((rng() - 0.5) * 0.07, (rng() - 0.5) * 0.07);
    const base = new THREE.Vector3(x, -0.02, z);
    const mid = new THREE.Vector3(x + lean.x * 0.3, h * 0.5, z + lean.y * 0.3);
    const top = new THREE.Vector3(x + lean.x, h, z + lean.y);
    // 줄기: 두 마디로 살짝 휜다. 아래는 짙고 위는 연하다.
    parts.push(rod([base.x, base.y, base.z], [mid.x, mid.y + 0.004, mid.z], 0.0078, 0.0064, STEM_LOW, 5));
    parts.push(rod([mid.x, mid.y - 0.004, mid.z], [top.x, top.y, top.z], 0.0064, 0.0052, STEM_HIGH, 5));
    // 줄기의 잎 두 장(어긋나게), 밑동의 잎 두 장(땅 가까이 비스듬히 눕는다).
    const turn = rng() * Math.PI * 2;
    for (const [k, y, len, rise] of [
      [0, h * 0.24, 0.055, 0.6],
      [1, h * 0.42, 0.045, 0.75],
    ] as const) {
      const at = new THREE.Vector3(x + lean.x * (y / h), y, z + lean.y * (y / h));
      parts.push(leaf(len, 0.016, [frame(at, turn + k * Math.PI + (rng() - 0.5) * 0.6, 0, rise)]));
    }
    for (let k = 0; k < 2; k++) {
      parts.push(leaf(0.075 + rng() * 0.03, 0.02, [frame(new THREE.Vector3(x, 0.006, z), turn + Math.PI / 2 + k * Math.PI + (rng() - 0.5) * 0.8, 0, 0.28 + rng() * 0.15)]));
    }
    // 꽃: 위를 보되 조금씩 다른 쪽으로 고개를 든다.
    const head = frame(top, rng() * Math.PI * 2, -(0.22 + rng() * 0.25));
    const spin = rng() * Math.PI;
    for (let i = 0; i < style.petals; i++) {
      const around = new THREE.Matrix4().makeRotationY(spin + (i / style.petals) * Math.PI * 2 + (rng() - 0.5) * 0.12);
      const cup = new THREE.Matrix4().makeRotationZ(style.cup + (rng() - 0.5) * 0.12);
      parts.push(petal(style, color, [cup, around, head]));
    }
    // 꽃술(가운데가 봉긋한 원판)과 꽃받침(꽃 아래의 초록 망울).
    parts.push(part(new THREE.SphereGeometry(1, 8, 5), (p, _n, out) => out.set(style.heart).multiplyScalar(0.85 + soft(-0.2, 0.9, p.y) * 0.25), [place([0, 0.004, 0], [0, 0, 0], [style.heartSize, style.heartSize * 0.55, style.heartSize]), head]));
    parts.push(part(new THREE.SphereGeometry(1, 7, 4), STEM_HIGH, [place([0, -0.008, 0], [0, 0, 0], [0.011, 0.012, 0.011]), head]));
    // 두 송이에는 아직 피지 않은 망울이 곁가지에 달려 있다.
    if (index === 1 || index === 6) {
      const from = new THREE.Vector3(x + lean.x * 0.55, h * 0.55, z + lean.y * 0.55);
      const bud = from.clone().add(new THREE.Vector3(Math.cos(turn) * 0.04, h * 0.22, Math.sin(turn) * 0.04));
      parts.push(rod([from.x, from.y, from.z], [bud.x, bud.y, bud.z], 0.0045, 0.0038, STEM_HIGH, 5));
      parts.push(part(new THREE.SphereGeometry(1, 8, 5), (p, _n, out) => out.copy(STEM_HIGH).lerp(color, soft(-0.2, 0.8, p.y)), place([bud.x, bud.y + 0.012, bud.z], [0, 0, 0], [0.011, 0.018, 0.011])));
    }
  });
  flowerGeometry = join(parts);
  return flowerGeometry;
}

/** 바람의 시계(모든 들꽃이 함께 쓴다). 장면이 매 프레임 더해 준다. 움직임 줄이기에서는 멈춰 둔다. */
export const flowerWind = { value: 0 };

let flowerMaterial: THREE.MeshLambertMaterial | null = null;

/**
 * 들꽃의 재질: 꼭짓점의 색을 쓰는 부드러운 재질. 꼭짓점 셰이더가 높이의 제곱에 비례해 옆으로 흔든다
 * (뿌리는 그대로, 꽃송이는 1~2cm 남짓). 송이마다 자리가 달라 흔들리는 박자가 조금씩 어긋난다.
 */
export function flowersMaterialOnce(): THREE.MeshLambertMaterial {
  if (flowerMaterial) return flowerMaterial;
  const m = new THREE.MeshLambertMaterial({ color: "#ffffff", vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uFlowerWind = flowerWind;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float uFlowerWind;").replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
  {
    float h = max(position.y, 0.0);
    float ph = uFlowerWind * 1.6 + position.x * 4.1 + position.z * 3.3;
    transformed.x += sin(ph) * 0.14 * h * h;
    transformed.z += cos(ph * 0.83) * 0.1 * h * h;
  }`,
    );
  };
  m.customProgramCacheKey = () => "dullegil-flowers-wind";
  flowerMaterial = m;
  return m;
}
