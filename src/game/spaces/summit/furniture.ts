import * as THREE from "three";
import { chamferBox, fuse, paint } from "@/game/core/shapes";
import { BENCH_SEAT, type PlanterSpec } from "./world";

/**
 * 18차 보완(실제 조형 개선): 광장의 시설물을 빚는 곳. 가로등, 난간 기둥과 손잡이, 벤치, 망원경, 화단.
 * 예전에는 상자와 원기둥 몇 개였다. 이제 받침·띠·살·깎은 모서리가 있는 모양이고, 한 시설물은 도형 하나로 이어 붙여 한 번에 그린다.
 * 돌려주는 도형의 color 는 "그 부품의 색 × 밝기"다. 재질은 흰색 바탕(faceted)으로 두고 색은 여기서 정한다.
 * 밤의 빛(달빛, 가로등)을 그대로 받도록 모두 Lambert 재질로 그린다.
 */

const IRON = "#4A536D";
const IRON_DARK = "#394159";
const BRASS = "#B59A63";
const STEEL = "#8E97AC";
const STEEL_LIGHT = "#A9B0C2";
const STONE = "#858CA0";
const STONE_LIGHT = "#A3A9B9";
const SOIL = "#3D4944";
const WOOD = "#B08A66";

/** 윗면은 조금 밝게, 아랫면은 그늘지게. 모든 부품이 같은 규칙을 쓴다. */
const SHADE = (_p: THREE.Vector3, n: THREE.Vector3) => 0.88 + n.y * 0.14 + n.z * -0.03;

const tone = (g: THREE.BufferGeometry, tint: THREE.ColorRepresentation, k = 1) => paint(g, (p, n) => SHADE(p, n) * k, tint);

/** 모서리를 깎은 각재를 자리에 놓는다(돌린 뒤에 밝기를 칠해야 윗면이 밝다). */
function block(
  w: number,
  h: number,
  d: number,
  at: readonly [number, number, number],
  tint: THREE.ColorRepresentation,
  options: { bevel?: number; rx?: number; ry?: number; k?: number } = {},
): THREE.BufferGeometry {
  const g = chamferBox(w, h, d, options.bevel ?? 0.012);
  if (options.rx) g.rotateX(options.rx);
  if (options.ry) g.rotateY(options.ry);
  g.translate(at[0], at[1], at[2]);
  return tone(g, tint, options.k);
}

/** 아래가 y 인 원기둥(각기둥) 조각. */
function drum(rTop: number, rBottom: number, h: number, sides: number, y: number, tint: THREE.ColorRepresentation, x = 0, z = 0): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, sides);
  g.translate(x, y + h / 2, z);
  return tone(g, tint);
}

const UP = new THREE.Vector3(0, 1, 0);

/** 두 점을 잇는 가는 살. */
function strut(a: readonly [number, number, number], b: readonly [number, number, number], thickness: number, tint: THREE.ColorRepresentation): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const length = from.distanceTo(to);
  const g = new THREE.BoxGeometry(thickness, length, thickness);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, to.clone().sub(from).normalize()));
  g.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  return tone(g, tint);
}

/** 점들을 부드럽게 잇는 굽은 관(가로등의 팔). */
function pipe(points: readonly (readonly [number, number, number])[], radius: number, segments: number, sides: number, tint: THREE.ColorRepresentation): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return tone(new THREE.TubeGeometry(curve, segments, radius, sides, false), tint);
}

// ---------- 가로등 ----------

/** 등이 달리는 자리(가로등 기준 좌표). 빛무리와 등의 유리가 이 자리를 함께 쓴다. */
export const LAMP_HEAD = { y: 3.53, z: 0.62 };

/**
 * 가로등: 팔각 받침과 놋쇠 띠, 위로 가늘어지는 기둥, 백조 목처럼 굽은 팔, 그 끝에 매달린 등롱(지붕·살·유리·받침).
 * frame 은 쇠붙이, glass 는 스스로 빛나는 유리다(재질이 달라 둘로 나눈다).
 */
export function lampGeometry(): { frame: THREE.BufferGeometry; glass: THREE.BufferGeometry } {
  const Z = LAMP_HEAD.z;
  const parts: THREE.BufferGeometry[] = [
    // 받침: 팔각 주춧돌 → 띠 → 가늘어지는 목 → 띠
    drum(0.15, 0.19, 0.2, 8, 0, IRON_DARK),
    drum(0.118, 0.15, 0.06, 8, 0.2, BRASS),
    drum(0.074, 0.125, 0.34, 8, 0.26, IRON),
    drum(0.094, 0.094, 0.05, 8, 0.6, BRASS),
    // 기둥과 중간 띠, 꼭대기의 띠와 꼭지
    drum(0.048, 0.07, 3.1, 8, 0.65, IRON),
    drum(0.07, 0.07, 0.05, 8, 2.25, IRON_DARK),
    drum(0.068, 0.068, 0.08, 8, 3.7, BRASS),
    drum(0.012, 0.05, 0.17, 6, 3.78, IRON),
    // 굽은 팔과 그 아래의 덩굴 받침
    pipe([[0, 3.48, 0.02], [0, 3.98, 0.1], [0, 4.2, 0.34], [0, 4.15, 0.54], [0, 4.02, Z]], 0.03, 10, 5, IRON),
    pipe([[0, 3.1, 0.04], [0, 3.46, 0.21], [0, 3.84, 0.24], [0, 4.13, 0.3]], 0.018, 6, 4, IRON_DARK),
    // 등롱: 걸쇠, 지붕, 처마, 받침, 아래 꼭지
    drum(0.02, 0.02, 0.12, 5, 3.9, IRON, 0, Z),
    drum(0.05, 0.25, 0.15, 6, 3.76, IRON_DARK, 0, Z),
    drum(0.252, 0.236, 0.036, 6, 3.724, IRON, 0, Z),
    drum(0.118, 0.086, 0.06, 6, 3.3, IRON_DARK, 0, Z),
    drum(0.03, 0.004, 0.08, 5, 3.22, BRASS, 0, Z),
  ];
  // 유리를 감싸는 여섯 줄의 살.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const s = Math.sin(a);
    const c = Math.cos(a);
    parts.push(strut([s * 0.172, 3.73, Z + c * 0.172], [s * 0.114, 3.355, Z + c * 0.114], 0.02, IRON));
  }
  const glass = new THREE.CylinderGeometry(0.16, 0.104, 0.37, 6);
  glass.translate(0, LAMP_HEAD.y + 0.01, Z);
  return { frame: fuse(parts), glass: paint(glass, (_p, n) => 0.92 + 0.08 * Math.max(0, -n.y)) };
}

// ---------- 난간 ----------

/**
 * 난간 기둥: 바닥 판, 모서리를 깎은 기둥, 목 띠, 네모뿔 갓. height 는 갓 아래까지의 높이.
 * 하트 틀의 키 큰 기둥도 같은 모양을 쓴다(굵기만 다르다).
 */
export function railPostGeometry(height: number, width = 0.12): THREE.BufferGeometry {
  const cap = new THREE.CylinderGeometry(0.014, (width + 0.05) * Math.SQRT1_2, 0.075, 4);
  cap.rotateY(Math.PI / 4);
  cap.translate(0, height + 0.03 + 0.0375, 0);
  return fuse([
    block(width + 0.1, 0.035, width + 0.1, [0, 0.0175, 0], IRON, { bevel: 0.01 }),
    block(width, height, width, [0, height / 2, 0], STEEL, { bevel: 0.02 }),
    block(width + 0.035, 0.028, width + 0.035, [0, height - 0.05, 0], IRON, { bevel: 0.008 }),
    block(width + 0.05, 0.03, width + 0.05, [0, height + 0.015, 0], STEEL_LIGHT, { bevel: 0.008 }),
    tone(cap, STEEL_LIGHT),
  ]);
}

/** 손잡이: 길이 1짜리(x로 늘려 쓴다). 위아래 모서리를 깎아 손에 잡히는 둥근 단면으로 보인다. */
export function handrailGeometry(): THREE.BufferGeometry {
  return fuse([
    block(1, 0.062, 0.13, [0, 0, 0], STEEL_LIGHT, { bevel: 0.02 }),
    // 손잡이를 받치는 얇은 띠. 살(철망)의 위 끝이 여기에 물린다.
    block(1, 0.03, 0.05, [0, -0.045, 0], IRON, { bevel: 0.006 }),
  ]);
}

/** 아래 가로대: 길이 1짜리. */
export function footRailGeometry(): THREE.BufferGeometry {
  return block(1, 0.05, 0.06, [0, 0, 0], IRON, { bevel: 0.012 });
}

// ---------- 벤치 ----------

/**
 * 공원 벤치: 살을 나눈 좌판과 등받이, 무쇠 옆틀(뒷다리가 그대로 등받이 기둥이 되고, 팔걸이가 앞다리로 이어진다).
 * 좌판의 윗면은 예전과 같은 높이(BENCH_SEAT)이고 자리도 같다. 겉모습만 바꿨다.
 */
export function benchGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const LEAN = -0.14;
  // 좌판: 살 네 장. 맨 앞 살은 무릎이 닿는 쪽으로 살짝 숙였다.
  const SLAT = 0.108;
  const GAP = 0.022;
  for (let i = 0; i < 4; i++) {
    const z = 0.02 + (i - 1.5) * (SLAT + GAP);
    const front = i === 3;
    parts.push(
      block(1.74, 0.044, SLAT, [0, BENCH_SEAT - 0.022 - (front ? 0.007 : 0), z + (front ? 0.004 : 0)], WOOD, {
        bevel: 0.01,
        rx: front ? 0.16 : 0,
        k: 0.95 + ((i * 7) % 4) * 0.035,
      }),
    );
  }
  // 등받이: 살 세 장이 뒤로 기운 면을 따라 놓인다.
  const backY = 0.84;
  const backZ = -0.25;
  for (let i = 0; i < 3; i++) {
    const s = (i - 1) * 0.142;
    parts.push(
      block(1.74, 0.112, 0.04, [0, backY + s * Math.cos(LEAN), backZ + s * Math.sin(LEAN)], WOOD, {
        bevel: 0.01,
        rx: LEAN,
        k: 0.94 + ((i * 5) % 3) * 0.045,
      }),
    );
  }
  // 옆틀 둘과 가운데 받침.
  for (const x of [-0.82, 0.82]) {
    // 뒷다리이자 등받이 기둥.
    parts.push(block(0.05, 1.1, 0.062, [x, 0.535, -0.272], IRON, { rx: LEAN, bevel: 0.012 }));
    // 앞다리(조금 벌어진다)와 그 위의 팔걸이 받침.
    parts.push(block(0.05, 0.46, 0.062, [x, 0.225, 0.235], IRON, { rx: 0.1, bevel: 0.012 }));
    parts.push(block(0.045, 0.26, 0.05, [x, 0.55, 0.225], IRON, { bevel: 0.01 }));
    // 좌판을 받치는 가로대.
    parts.push(block(0.05, 0.05, 0.5, [x, BENCH_SEAT - 0.07, 0.0], IRON, { bevel: 0.01 }));
    // 팔걸이: 나무로 덮은 윗면.
    parts.push(block(0.075, 0.035, 0.56, [x, 0.695, -0.02], WOOD, { bevel: 0.012, k: 0.9 }));
    // 발 받침.
    parts.push(block(0.08, 0.02, 0.1, [x, 0.01, 0.262], IRON_DARK, { bevel: 0.006 }));
    parts.push(block(0.08, 0.02, 0.1, [x, 0.01, -0.198], IRON_DARK, { bevel: 0.006 }));
  }
  parts.push(block(0.04, 0.05, 0.46, [0, BENCH_SEAT - 0.07, 0.02], IRON, { bevel: 0.01 }));
  parts.push(block(1.62, 0.036, 0.045, [0, 0.3, 0.02], IRON_DARK, { bevel: 0.01 }));
  return fuse(parts);
}

// ---------- 망원경 ----------

/**
 * 난간 앞의 망원경(관광지의 쌍안 망원경): 볼트로 고정한 받침, 띠를 두른 기둥, 두 갈래 받침대, 두 개의 경통과 대물렌즈, 접안 고무, 초점 손잡이.
 * 머리는 도시 쪽(남쪽, +z)을 향해 살짝 내려다본다.
 */
export function binocularsGeometry(): THREE.BufferGeometry {
  const BODY = "#B9C2D4";
  const DARK = "#39425A";
  const LENS = "#7FB3D1";
  const parts: THREE.BufferGeometry[] = [
    drum(0.23, 0.26, 0.05, 10, 0, IRON_DARK),
    drum(0.11, 0.2, 0.15, 10, 0.05, IRON),
    drum(0.066, 0.086, 0.84, 10, 0.2, IRON),
    drum(0.098, 0.098, 0.05, 10, 0.58, BRASS),
    drum(0.105, 0.075, 0.07, 10, 1.03, IRON_DARK),
    // 두 갈래 받침대.
    block(0.42, 0.05, 0.12, [0, 1.12, 0], IRON, { bevel: 0.012 }),
    block(0.036, 0.25, 0.1, [-0.2, 1.245, 0], IRON, { bevel: 0.01 }),
    block(0.036, 0.25, 0.1, [0.2, 1.245, 0], IRON, { bevel: 0.01 }),
  ];
  // 받침을 바닥에 고정한 볼트 여섯 개.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    parts.push(drum(0.018, 0.018, 0.02, 5, 0.05, BRASS, Math.sin(a) * 0.19, Math.cos(a) * 0.19));
  }

  // 머리: 머리 기준 좌표로 빚은 뒤 한꺼번에 기울여 올린다.
  const head: THREE.BufferGeometry[] = [];
  /** z 방향으로 누운 통. z0 에서 z1 까지, 반지름은 r0 에서 r1 로. */
  const barrel = (x: number, y: number, z0: number, z1: number, r0: number, r1: number, sides: number) => {
    const g = new THREE.CylinderGeometry(r1, r0, z1 - z0, sides);
    g.rotateX(Math.PI / 2);
    g.translate(x, y, (z0 + z1) / 2);
    return g;
  };
  const raw: [THREE.BufferGeometry, string][] = [];
  for (const x of [-0.092, 0.092]) {
    raw.push([barrel(x, 0.02, -0.2, 0.2, 0.07, 0.092, 10), BODY]);
    // 대물렌즈의 테와 유리.
    raw.push([barrel(x, 0.02, 0.2, 0.27, 0.1, 0.1, 10), DARK]);
    raw.push([barrel(x, 0.02, 0.262, 0.276, 0.078, 0.078, 10), LENS]);
    // 접안부: 가는 통과 고무 컵.
    raw.push([barrel(x, 0.02, -0.27, -0.2, 0.046, 0.06, 8), DARK]);
    raw.push([barrel(x, 0.02, -0.31, -0.27, 0.056, 0.05, 8), DARK]);
  }
  // 두 경통을 잇는 몸통과 위의 초점 손잡이, 양옆의 축.
  const bridge = chamferBox(0.2, 0.15, 0.3, 0.02);
  bridge.translate(0, 0, -0.01);
  raw.push([bridge, BODY]);
  const knob = new THREE.CylinderGeometry(0.036, 0.036, 0.05, 8);
  knob.translate(0, 0.1, -0.04);
  raw.push([knob, DARK]);
  const axle = new THREE.CylinderGeometry(0.03, 0.03, 0.46, 8);
  axle.rotateZ(Math.PI / 2);
  axle.translate(0, -0.03, 0);
  raw.push([axle, DARK]);
  for (const [g, tint] of raw) {
    g.rotateX(0.2);
    g.translate(0, 1.31, 0);
    head.push(tone(g, tint));
  }
  return fuse([...parts, ...head]);
}

// ---------- 화단 ----------

/**
 * 화단: 돌을 이어 쌓은 몸통, 그 위에 조금 내민 갓돌, 안쪽의 흙. 윗면의 높이(0.5)는 예전과 같다(덤불과 가로등이 그 위에 선다).
 */
export function planterGeometry(planters: readonly PlanterSpec[]): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const BODY_H = 0.42;
  const COPING = 0.08;
  const RIM = 0.2;
  for (const p of planters) {
    const alongZ = p.d > p.w;
    const length = alongZ ? p.d : p.w;
    const across = alongZ ? p.w : p.d;
    // 몸통은 1.2m 남짓한 돌을 이어 쌓는다. 돌마다 밝기가 조금 다르고, 깎은 모서리가 줄눈으로 보인다.
    const count = Math.round(length / 1.25);
    const step = length / count;
    for (let i = 0; i < count; i++) {
      const s = -length / 2 + step * (i + 0.5);
      const k = 0.93 + (((i * 37 + Math.round(p.x * 3)) % 7) / 7) * 0.12;
      parts.push(
        block(alongZ ? across - 0.06 : step, BODY_H, alongZ ? step : across - 0.06, [p.x + (alongZ ? 0 : s), BODY_H / 2, p.z + (alongZ ? s : 0)], STONE, {
          bevel: 0.014,
          k,
        }),
      );
    }
    // 갓돌: 네 변을 두른다. 긴 변은 두 토막으로 나눠 이음매를 낸다.
    const y = BODY_H + COPING / 2;
    const long = (offset: number) => {
      for (const half of [-1, 1]) {
        const g = block(alongZ ? RIM : length / 2 - 0.01, COPING, alongZ ? length / 2 - 0.01 : RIM, [0, 0, 0], STONE_LIGHT, { bevel: 0.016 });
        g.translate(p.x + (alongZ ? offset : (half * length) / 4), y, p.z + (alongZ ? (half * length) / 4 : offset));
        parts.push(g);
      }
    };
    long(across / 2 - RIM / 2 + 0.02);
    long(-(across / 2 - RIM / 2 + 0.02));
    for (const end of [-1, 1]) {
      const e = end * (length / 2 - RIM / 2 + 0.02);
      parts.push(
        block(alongZ ? across - RIM * 2 + 0.04 : RIM, COPING, alongZ ? RIM : across - RIM * 2 + 0.04, [p.x + (alongZ ? 0 : e), y, p.z + (alongZ ? e : 0)], STONE_LIGHT, {
          bevel: 0.016,
        }),
      );
    }
    // 흙.
    const soil = new THREE.BoxGeometry(p.w - RIM * 1.6, 0.04, p.d - RIM * 1.6);
    soil.translate(p.x, BODY_H + 0.02, p.z);
    parts.push(tone(soil, SOIL));
  }
  return fuse(parts);
}
