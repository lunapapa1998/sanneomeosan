import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bake, bakeWith, join, lathe, mixColor, place, type Shade } from "./build";

/**
 * 18차: 작은 여행자의 몸 조각. 모든 여행자가 같은 도형을 나눠 쓴다(한 번 만들어 두고 다시 쓴다).
 * 정체성은 그대로다: 하얗고 둥근 머리, 짧고 통통한 팔다리, 반팔 티셔츠와 반바지, 코·입·머리카락 없음(05차 확정).
 * 고친 것은 "개발 시제품" 같던 공과 캡슐의 덩어리를 옷과 몸의 모양으로 다듬은 것이다:
 * - 머리: 아래쪽 볼과 턱에 살짝 살을 붙여 찹쌀떡 같은 얼굴(눈은 그 면을 따라 붙는다).
 * - 티셔츠: 둥근 어깨, 목둘레의 골지 깃, 말아 올린 밑단, 밑단 근처의 아주 옅은 주름, 소매는 따로 열린 통.
 * - 반바지: 밑단 아래로 살짝 보이는 허리 밴드, 다리마다 접어 올린 밑단과 안쪽 그늘(18h: 고무줄 끈은 뺐다).
 * - 팔: 소매에서 나온 짧은 팔과 엄지가 있는 벙어리장갑 꼴의 손.
 * - 다리: 짧은 다리와 운동화(홈이 팬 밑창, 앞코 고무, 발목 둘레). 운동화는 발목을 축으로 따로 젖혀진다(발뒤꿈치부터 딛는 걸음).
 *   18h: 운동화의 색은 반바지 색 계열이다(SHOE 위의 설명).
 * 크기(키, 엉덩이 높이, 머리의 자리와 크기)는 예전과 같다. 앉는 자리·눕는 자리·명상 자세가 그대로 맞는다.
 */

export const HEAD_Y = 1.34;
export const HEAD_R = 0.46;
/** 머리를 가로로 조금 넓히고 세로로 조금 눌렀다(예전 mesh 의 scale 과 같은 값). */
const HEAD_SCALE: readonly [number, number, number] = [1.04, 0.97, 1];

/**
 * 2026-12-03 캐릭터 리디자인(기획자 지시서, docs/CHARACTER_REDESIGN.md 5·8절): 얼굴·팔·다리는 시안의 살빛, 반바지는 올리브, 신발은 둥근 갈색.
 * 티셔츠는 기획자 결정으로 화이트 그대로(시안의 크림색은 쓰지 않는다). 머리카락은 둥근 단발(양옆 똥머리 없음), 눈은 지금의 실눈 그대로, 코 없음, 입은 짧은 웃는 곡선.
 */
export const BODY = "#FDD2A8";
/** 반바지: 시안의 올리브(고르는 옷이 아니다). */
export const SHORTS = "#A68A4B";
/** 머리카락: 볼륨감 있는 풍성한 검은 머리(기획자 2차 결정). 순수 검정은 쓰지 않고 따뜻한 먹색, 정수리 앞쪽에 옅은 윤기 띠. */
export const HAIR = "#3A3230";
const HAIR_SHINE = "#6E5E57";
/** 몸통(티셔츠·반바지)의 가로 배율: 시안의 "몸통 너비는 머리 너비의 약 0.5"에 가깝게 좁혔다. 팔의 자리와 티셔츠 글자 띠도 같은 배율을 쓴다. */
export const TORSO_X = 0.8;
/** 아이보리(확정 색). */
export const IVORY = "#F4F0E7";

/** sRGB 글자 색을 배율만큼 밝히거나 어둡게 하고, 다른 색과 섞는다(운동화 색을 반바지 색에서 끌어낸다). */
function tone(base: string, k: number, mixWith?: string, t = 0): string {
  const c = new THREE.Color(base);
  if (mixWith) c.lerp(new THREE.Color(mixWith), t);
  // THREE.Color 는 선형 값으로 들고 있어, 밝기 배율은 sRGB 의 명도에 곱한다(눈으로 보는 밝기 그대로).
  const hsl = c.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
  c.setHSL(hsl.h, hsl.s, THREE.MathUtils.clamp(hsl.l * k, 0, 1), THREE.SRGBColorSpace);
  return `#${c.getHexString()}`;
}

/**
 * 18h(지시 7): 운동화는 반바지와 같은 색 계열로 맞춘다. 예전에는 산넘어산 초록의 운동화와 아이보리 앞코·밑창이라
 * 반바지와 따로 놀았다. 이제 몸통은 반바지 색을 조금 어둡게, 앞코는 몸통과 같은 색을 조금 밝게,
 * 밑창은 반바지 색에 아이보리를 섞은 옅은 색으로 둔다. 반바지 색(SHORTS)을 바꾸면 운동화도 함께 따라간다.
 */
export const SHOE = "#A66E4A";
const SOLE = tone(SHOE, 1, IVORY, 0.5);
/** 몸의 제 빛(예전 Matte glow 0.16). */
export const SKIN_GLOW = 0.16;

const smooth = THREE.MathUtils.smoothstep;
const gauss = (x: number, c: number, w: number) => Math.exp(-(((x - c) / w) ** 2));

/**
 * 머리 겉면의 부풀림(단위 방향 d 에서의 반지름 배율). 볼은 얼굴 아래쪽 양옆에, 턱은 얼굴 아래 가운데에 조금.
 * 눈과 볼터치를 이 면에 정확히 붙이려고 모양을 함수 하나로 둔다.
 */
function headSwell(d: THREE.Vector3): number {
  const front = smooth(d.z, -0.15, 0.75);
  const side = smooth(Math.abs(d.x), 0.05, 0.6);
  const cheek = gauss(d.y, -0.3, 0.27) * front * (0.45 + 0.55 * side);
  const chin = gauss(d.y, -0.68, 0.2) * Math.max(0, d.z) ** 2;
  return 1 + cheek * 0.05 + chin * 0.03;
}

/** 단위 방향 d 쪽 머리 겉면의 점(머리 중심 기준). */
export function headPoint(d: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
  const k = HEAD_R * headSwell(d);
  return out.set(d.x * k * HEAD_SCALE[0], d.y * k * HEAD_SCALE[1], d.z * k * HEAD_SCALE[2]);
}

/** 머리 겉면 근처의 아무 점을 겉면 위로 옮긴다(중심에서 그 점 쪽으로 곧게 내다본 자리). lift 만큼 띄운다. */
export function onHead(p: THREE.Vector3, lift: number, out = new THREE.Vector3()): THREE.Vector3 {
  const d = new THREE.Vector3(p.x / HEAD_SCALE[0], p.y / HEAD_SCALE[1], p.z / HEAD_SCALE[2]).normalize();
  headPoint(d, out);
  // 겉면의 방향(대략): 중심에서 나가는 방향을 늘린 비율로 보정한다.
  const n = new THREE.Vector3(out.x / HEAD_SCALE[0] ** 2, out.y / HEAD_SCALE[1] ** 2, out.z / HEAD_SCALE[2] ** 2).normalize();
  return out.addScaledVector(n, lift);
}

let cache: ReturnType<typeof buildBody> | null = null;
/** 몸 조각을 처음 쓸 때 한 번만 만든다(서버에서 그리지 않으므로 화면에서만 불린다). */
export function bodyParts() {
  if (!cache) cache = buildBody();
  return cache;
}

function buildHead(): THREE.BufferGeometry {
  const g = mergeVertices(new THREE.SphereGeometry(1, 40, 28).deleteAttribute("uv").deleteAttribute("normal"), 1e-5);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const d = new THREE.Vector3();
  const out = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).normalize();
    headPoint(d, out);
    pos.setXYZ(i, out.x, out.y, out.z);
  }
  // 목 쪽(아래)은 티셔츠 깃에 가려 그늘지고, 정수리는 볕을 받는다.
  // 귀는 풍성한 옆머리에 덮여 보이지 않으므로 만들지 않는다(2026-12-03 2차 리디자인).
  return bake(g, BODY, (p) => THREE.MathUtils.lerp(0.8, 1.02, smooth(p.y / HEAD_R, -0.98, -0.2)), SKIN_GLOW, true);
}

/**
 * 머리카락: 머리를 감싸는 둥근 단발(2026-12-03 리디자인). 이마 앞은 눈 위에서 곧게 자른 앞머리, 옆과 뒤는 턱 높이까지 둥글게.
 * 머리 겉면에서 조금 띄운 껍질에서 얼굴 자리를 비운 모양이라, 머리를 감싼 두께가 실루엣에 둥글게 보인다(양옆 똥머리는 없다).
 */
/**
 * 2026-12-03 2차 리디자인(기획자: "머리에 딱 붙는 단발 대신 볼륨감 있는 풍성한 검은 머리, 동물의 숲 참고").
 * 특정 캐릭터를 본뜨지 않고, 둥글고 부드러운 큰 머리 덩어리라는 느낌만 가져왔다:
 * - 머리보다 한참 크게 부푼 둥근 덩어리(정수리·관자놀이가 도톰하다). 가닥이나 결은 넣지 않는다.
 * - 앞머리는 둥근 덩어리 셋이 이마로 내려온 모양(가운데가 가장 길다). 그 사이는 위로 둥글게 파인다.
 * - 옆머리는 볼을 감싸 턱 높이까지, 뒤는 목덜미까지. 끝은 바깥으로 살짝 말린다.
 * 머리 겉면에서 띄운 껍질이며, 덮지 않는 곳(얼굴)은 머리 속으로 스며들어 가장자리가 둥근 두께로 보인다.
 */
const BANG_LOBES = [-0.62, 0, 0.62] as const;
/** 앞머리의 아래 가장자리(방향의 높이, turn = 정면에서 돌아간 각도). 덩어리 가운데에서 가장 낮고(0.2), 덩어리 사이는 위로 둥글게 파인다. */
function bangEdge(turn: number): number {
  let lobe = 0;
  for (const c of BANG_LOBES) lobe = Math.max(lobe, Math.exp(-(((turn - c) / (c === 0 ? 0.3 : 0.26)) ** 2)) * (c === 0 ? 1 : 0.85));
  // 3차(기획자: "조금 더 둥글고 짧게"): 앞머리도 조금 짧게(가장 낮은 곳 0.2 → 0.25).
  return 0.4 - 0.15 * lobe;
}
/** 머리카락 가장자리의 높이(방향의 y). 앞은 앞머리, 옆은 볼 위(예전 턱 높이에서 짧게), 뒤는 뒤통수 아래(예전 목덜미에서 짧게). 얼굴 옆선에서 부드럽게 이어진다. */
function hairEdge(turn: number): number {
  const a = Math.abs(turn);
  const bottom = THREE.MathUtils.lerp(-0.18, -0.38, smooth(a, 1.4, 2.6));
  return THREE.MathUtils.lerp(bangEdge(turn), bottom, smooth(a, 0.74, 0.98));
}
/**
 * 머리카락의 부푼 정도(머리 겉면 대비 배율). 3차(기획자: "조금 더 둥글고 짧게"): 거의 고르게 부풀려 바깥 윤곽이 공처럼 둥글다.
 * 예전의 관자놀이 볼록함(0.07)과 아래 끝의 바깥 말림(버섯·종 모양을 만들던 것)을 줄이거나 없앴다. 정수리만 살짝 더 도톰하다.
 */
function hairLift(d: THREE.Vector3): number {
  const top = 0.05 * smooth(d.y, -0.1, 0.8);
  const temple = 0.025 * smooth(Math.abs(d.x), 0.35, 0.85) * Math.exp(-(((d.y - 0.15) / 0.45) ** 2));
  const bangs = 0.03 * smooth(d.z, 0.3, 0.8) * smooth(d.y, 0.15, 0.45);
  return 1.13 + top + temple + bangs;
}
/**
 * 머리카락: 정수리에서 가장자리까지를 격자로 펼친 둥근 덩어리. 가장자리(앞머리 덩어리, 옆·뒤의 끝)가 격자의 한 줄이라
 * 계단처럼 들쭉날쭉하지 않다. 가장자리에서 머리 겉면까지 둥글게 말려 들어가는 테두리가 두께를 보여 준다.
 */
function buildHair(): THREE.BufferGeometry {
  const AROUND = 288;
  const DOWN = 72;
  const RIM = 10;
  const rows = DOWN + RIM;
  const positions: number[] = [];
  const d = new THREE.Vector3();
  const out = new THREE.Vector3();
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= AROUND; i++) {
      const turn = -Math.PI + (i / AROUND) * Math.PI * 2;
      const phiEdge = Math.acos(THREE.MathUtils.clamp(hairEdge(turn), -1, 1));
      let phi: number;
      let lift: number;
      if (j <= DOWN) {
        // 덩어리의 겉면: 정수리(φ=0)에서 가장자리까지.
        phi = (j / DOWN) * phiEdge;
        d.set(Math.sin(phi) * Math.sin(turn), Math.cos(phi), Math.sin(phi) * Math.cos(turn));
        lift = hairLift(d);
      } else {
        // 테두리: 가장자리에서 머리 겉면 쪽으로 둥글게 말려 들어간다(두께가 둥근 끝으로 보인다).
        const s2 = (j - DOWN) / RIM;
        const q = s2 * Math.PI * 0.5;
        phi = phiEdge + 0.035 * Math.sin(q);
        d.set(Math.sin(phiEdge) * Math.sin(turn), Math.cos(phiEdge), Math.sin(phiEdge) * Math.cos(turn));
        const edgeLift = hairLift(d);
        lift = THREE.MathUtils.lerp(0.985, edgeLift, Math.cos(q));
        d.set(Math.sin(phi) * Math.sin(turn), Math.cos(phi), Math.sin(phi) * Math.cos(turn));
      }
      headPoint(d, out).multiplyScalar(lift);
      positions.push(out.x, out.y, out.z);
    }
  }
  const index: number[] = [];
  const row = AROUND + 1;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < AROUND; i++) {
      const a0 = j * row + i;
      const b0 = a0 + row;
      index.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  // 이음매(-π 와 π)와 정수리의 같은 자리 꼭짓점을 모아 매끈한 면의 방향을 잰다.
  const merged = mergeVertices(g, 1e-5);
  merged.computeVertexNormals();
  // 색: 부드러운 먹색. 정수리 앞쪽에 옅은 윤기 띠, 아래와 안쪽은 조금 더 어둡게.
  return bakeWith(
    merged,
    (p, n, c) => {
      const r = Math.hypot(p.x, p.y, p.z) || 1;
      const band = Math.exp(-((((p.y / r) - 0.6) / 0.13) ** 2)) * smooth(p.z / r, -0.3, 0.5);
      mixColor(c, HAIR, HAIR_SHINE, band * 0.85);
      c.multiplyScalar(0.92 + Math.max(0, n.y) * 0.12 - Math.max(0, -n.y) * 0.1);
    },
    0.06,
  );
}

/** 티셔츠 몸통의 옆선(아래에서 위로). 글자 띠(PRINT_Y 0.645 언저리)의 높이에서는 예전 모양 그대로 둔다(글자가 겉면에 붙도록). */
const SHIRT_PROFILE: readonly (readonly [number, number])[] = [
  [0.001, 0.392],
  [0.3, 0.392],
  [0.352, 0.394],
  [0.376, 0.401],
  [0.388, 0.414],
  [0.386, 0.43],
  [0.38, 0.441],
  [0.375, 0.449],
  [0.375, 0.465],
  [0.371, 0.51],
  [0.362, 0.56],
  [0.345, 0.7],
  [0.326, 0.775],
  [0.3, 0.83],
  [0.262, 0.872],
  [0.218, 0.9],
  [0.185, 0.914],
  [0.14, 0.928],
  [0.001, 0.94],
];

function buildShirt(): THREE.BufferGeometry {
  const g = mergeVertices(lathe(SHIRT_PROFILE, 40).deleteAttribute("uv").deleteAttribute("normal"), 1e-5);
  // 밑단 근처에만 아주 옅은 세로 주름(천의 느낌). 글자 띠의 높이에는 닿지 않는다.
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const w = (1 - smooth(p.y, 0.43, 0.53)) * smooth(Math.hypot(p.x, p.z), 0.3, 0.36);
    if (w <= 0) continue;
    const a = Math.atan2(p.z, p.x);
    const k = 1 + (Math.sin(a * 7 + 0.6) * 0.6 + Math.sin(a * 11 + 2.1) * 0.4) * 0.012 * w;
    pos.setXYZ(i, p.x * k, p.y, p.z * k);
  }
  g.scale(1.1 * TORSO_X, 1, 0.95);
  const shade: Shade = (q, n) => {
    // 아래로 갈수록 조금 어둡고, 밑단의 아랫면은 그늘, 밑단 위의 접힌 선은 옅게 어둡다. 겨드랑이(옆구리 위쪽)도 그늘.
    let k = THREE.MathUtils.lerp(0.88, 1.03, smooth(q.y, 0.4, 0.9));
    k -= Math.max(0, -n.y) * 0.22;
    k -= gauss(q.y, 0.446, 0.006) * 0.08;
    k -= gauss(q.y, 0.74, 0.08) * smooth(Math.abs(q.x), 0.3, 0.37) * 0.1;
    return k;
  };
  const shirt = bake(g, "#ffffff", shade, 0.04, true);
  // 목둘레의 골지 깃: 머리가 앉는 자리를 둥글게 감싼다.
  const collar = place(new THREE.TorusGeometry(0.19, 0.026, 6, 36), [0, 0.915, 0], [Math.PI / 2, 0, 0], [1.1 * Math.max(TORSO_X, 0.9), 0.95, 1]);
  const collarBaked = bake(collar, "#ffffff", (_q, n) => 0.9 + n.y * 0.06, 0.04);
  return join([shirt, collarBaked]);
}

function buildHips(): THREE.BufferGeometry {
  // 반바지의 엉덩이: 티셔츠 밑단 아래로 허리 밴드가 살짝 보인다.
  // 18h(지시 7): 가운데에 늘어지던 고무줄 끈 두 가닥과 밴드의 잔주름(골)을 뺐다. 밴드는 한 톤 어두운 띠로만 남겨 단순하게.
  const hips = lathe(
    [
      [0.001, 0.205],
      [0.12, 0.21],
      [0.22, 0.235],
      [0.29, 0.272],
      [0.33, 0.315],
      [0.346, 0.35],
      [0.356, 0.36],
      [0.362, 0.37],
      [0.362, 0.388],
      [0.356, 0.398],
      [0.35, 0.43],
      [0.34, 0.47],
      [0.001, 0.48],
    ],
    28,
  );
  hips.scale(1.08 * Math.max(TORSO_X, 0.9), 1, 0.92);
  return bake(
    hips,
    SHORTS,
    (q, n) => {
      // 허리 밴드(0.36~0.39)는 한 톤 어둡게(골 무늬 없이). 가랑이 쪽 아랫면은 그늘.
      if (q.y > 0.356 && q.y < 0.392) return 0.88;
      return 0.95 - Math.max(0, -n.y) * 0.25;
    },
    0.05,
    true,
  );
}

/** 소매: 어깨 쪽은 둥글게 닫히고 팔 쪽은 열린 통. 안쪽 벽은 그늘이 진다(위에서 아래로 적은 구간이 안쪽 면). */
function buildSleeve(side: number): THREE.BufferGeometry {
  // 어깨 쪽은 둥근 모자처럼 부드럽게 닫히고(몸통의 어깨선과 이어지게), 아래로 갈수록 조금 벌어진다(A자).
  const g = lathe(
    [
      [0.094, -0.07],
      [0.097, -0.136],
      [0.107, -0.15],
      [0.12, -0.148],
      [0.125, -0.136],
      [0.123, -0.1],
      [0.119, -0.045],
      [0.116, 0.0],
      [0.109, 0.035],
      [0.092, 0.064],
      [0.064, 0.084],
      [0.032, 0.093],
      [0.001, 0.095],
    ],
    24,
  );
  // 소매의 둥근 머리는 몸통 쪽으로 조금 들여 어깨에 묻히게 하고, 바깥쪽 아래는 조금 벌린다.
  g.rotateZ(0.12 * side);
  place(g, [-0.012 * side, -0.012, 0]);
  return bake(
    g,
    "#ffffff",
    (q, n) => {
      // 기울이기 전의 자리로 되돌려 재면 안쪽 벽인지 알 수 있다.
      const inside = Math.hypot(q.x + 0.012 * side + (q.y + 0.012) * 0.12 * side, q.z) < 0.11 && q.y < -0.06;
      if (inside) return 0.5;
      // 몸 쪽(겨드랑이)은 그늘, 바깥 위쪽은 볕.
      return 0.93 + n.y * 0.06 - Math.max(0, -n.x * side) * 0.1 - gauss(q.y, -0.152, 0.01) * 0.06;
    },
    0.04,
  );
}

/** 팔과 손: 소매에서 나온 짧은 팔, 손바닥이 몸을 보는 벙어리장갑 꼴의 손, 앞쪽의 엄지. */
function buildArm(side: number): THREE.BufferGeometry {
  const arm = place(new THREE.CylinderGeometry(0.074, 0.07, 0.17, 18, 1, true), [0.008 * side, -0.17, 0]);
  const hand = place(new THREE.SphereGeometry(1, 20, 14), [0.008 * side, -0.3, 0.004], [0, 0, 0], [0.064, 0.084, 0.074]);
  const thumb = place(new THREE.CapsuleGeometry(0.023, 0.026, 4, 10), [-0.004 * side, -0.283, 0.058], [-1.0, 0, 0.18 * side]);
  const skin: Shade = (q, n) => 0.92 + n.y * 0.06 - Math.max(0, -n.x * side) * 0.06;
  return join([bake(arm, BODY, skin, SKIN_GLOW), bake(hand, BODY, skin, SKIN_GLOW), bake(thumb, BODY, (q, n) => 0.95 + n.y * 0.05, SKIN_GLOW)]);
}

/** 다리: 접어 올린 반바지 밑단과 그 안의 다리. 발(운동화)은 따로 움직이므로 buildShoe 에 둔다. */
function buildLeg(): THREE.BufferGeometry {
  const shorts = lathe(
    [
      [0.118, -0.06],
      [0.121, -0.122],
      [0.134, -0.142],
      [0.152, -0.138],
      [0.158, -0.122],
      [0.155, -0.09],
      [0.153, -0.01],
      [0.147, 0.055],
      [0.126, 0.105],
      [0.075, 0.138],
      [0.001, 0.148],
    ],
    26,
  );
  const shortsBaked = bake(
    shorts,
    SHORTS,
    (q, n) => {
      if (Math.hypot(q.x, q.z) < 0.128 && q.y < -0.05) return 0.42;
      return 0.93 + n.y * 0.05 - gauss(q.y, -0.124, 0.012) * 0.07;
    },
    0.05,
  );
  // 바닥은 닫는다: 발을 들고 앞뒤로 젖힐 때 운동화 입구로 다리 속이 비쳐 보이지 않게.
  const leg = place(new THREE.CylinderGeometry(0.112, 0.1, 0.2, 20, 1), [0, -0.16, 0]);
  return join([shortsBaked, bake(leg, BODY, (_q, n) => 0.93 + n.y * 0.05, SKIN_GLOW)]);
}

/** 운동화의 앞뒤 가운데와 반 길이(발목 기준). 앞코는 z 0.2, 뒤꿈치는 z -0.11. */
const SHOE_MID = 0.045;
const SHOE_HALF = 0.155;
/** 운동화의 발바닥 윤곽 가운데에서 뒤꿈치·앞코 끝까지(베벨 포함). 걸음에서 발이 땅에 닿는 점을 잴 때 쓴다(Avatar.tsx). */
export const SHOE_HEEL_Z = SHOE_MID - SHOE_HALF - 0.008;
export const SHOE_TOE_Z = SHOE_MID + SHOE_HALF + 0.008;
/** 운동화 밑창의 반폭(베벨 포함). */
export const SHOE_HALF_WIDTH = 0.118;
/** 발목(다리 끝)에서 밑창 바닥까지. */
export const SHOE_DROP = 0.1;

/**
 * 운동화(2026-12-03 2차 리디자인: "신발 모양이 지저분하다"). 홈이 팬 밑창·앞코 고무·발목 테를 빼고,
 * 둥근 갈색 덩어리 하나에 바닥 쪽만 조금 밝은 밑창 띠를 칠했다. 발목(다리 끝)이 기준점이고 바닥이 0.1 아래(땅)에 닿는다.
 * 발끝·뒤꿈치·폭(SHOE_TOE_Z, SHOE_HEEL_Z, SHOE_HALF_WIDTH)은 걸음의 땅 닿기 계산에 쓰이므로 예전 치수에 맞췄다.
 */
function buildShoe(): THREE.BufferGeometry {
  const g = mergeVertices(new THREE.SphereGeometry(1, 48, 32).deleteAttribute("uv").deleteAttribute("normal"), 1e-5);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // 발끝은 둥글고 넓게, 뒤꿈치는 조금 좁게. 윗면은 발등 쪽이 조금 높다.
    const front = smooth(v.z, -0.6, 0.6);
    const x = v.x * SHOE_HALF_WIDTH * THREE.MathUtils.lerp(0.86, 1, front);
    let y = -0.042 + v.y * 0.062 * (v.y > 0 ? THREE.MathUtils.lerp(1.05, 0.8, front) : 1);
    // 바닥은 평평하게(땅에 닿는 면), 모서리는 둥글게.
    y = Math.max(y, -SHOE_DROP + 0.004 * (1 - Math.abs(v.y)));
    const z = SHOE_MID + v.z * (SHOE_HALF + 0.008);
    pos.setXYZ(i, x, Math.max(y, -SHOE_DROP), z);
  }
  g.computeVertexNormals();
  return bakeWith(
    g,
    (p, n, c) => {
      // 바닥에서 1.6cm 높이까지는 밝은 밑창, 그 위는 갈색. 경계는 부드럽게.
      mixColor(c, SHOE, SOLE, 1 - smooth(p.y, -SHOE_DROP + 0.012, -SHOE_DROP + 0.022));
      c.multiplyScalar(0.86 + Math.max(0, n.y) * 0.14);
    },
    0.06,
  );
}

function buildBody() {
  return {
    head: buildHead(),
    hair: buildHair(),
    shirt: buildShirt(),
    hips: buildHips(),
    sleeve: { [1]: buildSleeve(1), [-1]: buildSleeve(-1) } as Record<number, THREE.BufferGeometry>,
    arm: { [1]: buildArm(1), [-1]: buildArm(-1) } as Record<number, THREE.BufferGeometry>,
    leg: buildLeg(),
    shoe: buildShoe(),
  };
}
