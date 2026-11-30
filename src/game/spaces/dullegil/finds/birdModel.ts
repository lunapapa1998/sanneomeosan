import * as THREE from "three";
import { join, part, place, rod, soft, type Painter } from "./geo";

/**
 * 18차 디자인 보완: 울타리 기둥 위의 작은 새. 모델 파일 없이 기본 도형을 빚어 만든다.
 *
 * 디자인(특정 새의 종이나 다른 게임의 캐릭터를 본뜨지 않은 산넘어산의 자체 디자인):
 * - 공처럼 둥근 몸, 크림색 배와 살구색 가슴, 따뜻한 밤색 등. 남산골 밤주먹(밤색 털·크림색 배)과 같은 색의 집안이다.
 * - 크고 둥근 머리, 짙은 정수리, 볼에 여행자와 같은 분홍빛 볼터치, 까맣고 반짝이는 눈(반짝임 두 점), 작은 호박색 부리.
 * - 접은 날개에는 옅은 날개띠와 깃의 결, 끝이 짙은 칼깃. 살짝 치켜든 부채꼴 꼬리. 기둥을 움켜쥔 가는 다리와 발가락.
 *
 * 좌표: 발밑(기둥 윗면에 닿는 곳)이 원점, 앞이 +z, 위가 +y. 따로 움직이는 부분(머리, 두 날개, 꼬리)은 각자의 축(BIRD)에서 만든다.
 * 크기는 예전 모델과 같은 틀이고, 공간에서는 BIRD.scale 배로 키운다.
 */

export const BIRD = {
  /** 공간에서 키우는 배율. 예전 모델(몸길이 약 20cm)은 여행자 곁에서 점처럼 보여 조금 키웠다. 여전히 "작은 새"의 크기다. */
  scale: 1.45,
  /** 몸의 중심과 기울기(앞이 들린 앉은 자세). */
  body: [0, 0.084, -0.004] as const,
  tilt: -0.32,
  /** 목: 머리 묶음이 이 자리를 축으로 돈다(갸웃, 두리번, 깃 고르기). */
  neck: [0, 0.13, 0.038] as const,
  /** 어깨(오른쪽). 왼쪽은 x 를 뒤집는다. 날개가 이 자리를 축으로 들린다. */
  shoulder: [0.052, 0.112, 0.024] as const,
  /** 꼬리 뿌리. 꼬리가 이 자리를 축으로 까딱인다. 기본 각도는 살짝 치켜든 쪽. */
  tail: [0, 0.07, -0.076] as const,
  tailAngle: 0.3,
};

const C = {
  back: new THREE.Color("#8C6B52"),
  backDark: new THREE.Color("#73563F"),
  flank: new THREE.Color("#A8835F"),
  cream: new THREE.Color("#F5ECDA"),
  peach: new THREE.Color("#EDC39C"),
  cap: new THREE.Color("#6B4E3B"),
  face: new THREE.Color("#F6EFE2"),
  blush: new THREE.Color("#F0A49A"),
  beak: new THREE.Color("#E6A84E"),
  beakTip: new THREE.Color("#B5772F"),
  wing: new THREE.Color("#735844"),
  wingBar: new THREE.Color("#EEDFC2"),
  wingEdge: new THREE.Color("#A2805F"),
  wingTip: new THREE.Color("#4C3A2E"),
  tail: new THREE.Color("#6A513F"),
  tailTip: new THREE.Color("#47362B"),
  leg: new THREE.Color("#C39070"),
  toe: new THREE.Color("#A77857"),
  eye: new THREE.Color("#16110E"),
  eyeRim: new THREE.Color("#3E2C22"),
  shine: new THREE.Color("#FFFFFF"),
};

const mixInto = (out: THREE.Color, a: THREE.Color, b: THREE.Color, t: number) => out.copy(a).lerp(b, THREE.MathUtils.clamp(t, 0, 1));

/** 몸의 깃: 등은 밤색, 배는 크림색, 가슴에 살구빛이 번지고, 등줄기는 조금 짙다(단위 공의 좌표로 칠한다). */
const bodyPaint: Painter = (p, _n, out) => {
  mixInto(out, C.back, C.flank, (0.4 - p.y) * 0.6);
  out.lerp(C.backDark, soft(0.55, 0.95, p.y) * 0.6);
  const belly = soft(-0.35, 0.3, p.z) * (1 - soft(0.05, 0.5, p.y));
  out.lerp(C.cream, belly);
  out.lerp(C.cream, soft(-0.45, -0.85, p.y) * 0.85);
  out.lerp(C.peach, soft(0.45, 0.92, p.z) * (1 - soft(0.35, 0.75, p.y)) * soft(-0.55, -0.1, p.y) * 0.75);
};

/** 머리: 짙은 정수리, 밝은 얼굴과 목, 볼터치(눈 아래 양옆). */
const headPaint: Painter = (p, _n, out) => {
  mixInto(out, C.back, C.cap, soft(0.15, 0.6, p.y - p.z * 0.35));
  const face = soft(-0.2, 0.45, p.z) * (1 - soft(-0.05, 0.38, p.y));
  out.lerp(C.face, face);
  out.lerp(C.face, soft(-0.3, -0.75, p.y));
  for (const side of [-1, 1]) {
    const d = Math.hypot(p.x - side * 0.66, p.y + 0.22, p.z - 0.66);
    out.lerp(C.blush, (1 - soft(0.16, 0.36, d)) * 0.75);
  }
};

/**
 * 접은 날개: 짙은 밤색 바탕에 앞쪽(어깨깃)은 조금 밝고, 그 경계에 가는 크림색 날개띠 한 줄,
 * 뒤로 갈수록 깃의 결(가는 밝은 테 두 줄)과 짙은 칼깃 끝. 날개는 길이 방향으로 고리를 촘촘히 나눠 줄무늬가 번지지 않는다.
 */
const wingPaint: Painter = (p, _n, out) => {
  out.copy(C.wing);
  out.lerp(C.wingEdge, soft(0.22, 0.4, p.z) * 0.7);
  out.lerp(C.wingBar, (1 - soft(0.03, 0.075, Math.abs(p.z - 0.14))) * 0.9);
  for (const z of [-0.2, -0.44]) out.lerp(C.wingEdge, (1 - soft(0.015, 0.05, Math.abs(p.z - z))) * 0.6);
  out.lerp(C.wingTip, soft(-0.55, -0.8, p.z));
};

const tailPaint: Painter = (p, _n, out) => mixInto(out, C.tail, C.tailTip, soft(-0.04, -0.075, p.y));

export interface BirdGeometries {
  body: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  eyes: THREE.BufferGeometry;
  /** 오른쪽 날개. 왼쪽은 x 를 뒤집어 쓴다(scale.x = -1). */
  wing: THREE.BufferGeometry;
  tail: THREE.BufferGeometry;
}

function buildBody(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(part(new THREE.SphereGeometry(1, 24, 16), bodyPaint, place(BIRD.body, [BIRD.tilt, 0, 0], [0.074, 0.07, 0.092])));
  // 가슴의 솜털: 앞가슴을 조금 더 볼록하게(둥근 몸이 공 하나보다 새처럼 보인다).
  parts.push(part(new THREE.SphereGeometry(1, 18, 12), bodyPaint, place([0, 0.088, 0.04], [BIRD.tilt - 0.2, 0, 0], [0.058, 0.06, 0.05])));
  // 다리: 배 밑으로 짧게 나와 기둥을 움켜쥔다. 앞발가락 셋과 뒷발가락 하나.
  for (const side of [-1, 1]) {
    const ankle: [number, number, number] = [side * 0.024, 0.008, 0.012];
    parts.push(rod([side * 0.021, 0.04, 0.004], ankle, 0.0058, 0.0044, C.leg, 6));
    for (const spread of [-0.014, 0, 0.014]) {
      parts.push(rod(ankle, [ankle[0] + side * spread, 0.003, ankle[2] + 0.028 - Math.abs(spread) * 0.4], 0.0042, 0.0028, C.toe, 5));
    }
    parts.push(rod(ankle, [ankle[0], 0.003, ankle[2] - 0.022], 0.004, 0.0028, C.toe, 5));
    // 발목의 작은 마디(발가락이 모이는 곳).
    parts.push(part(new THREE.SphereGeometry(1, 8, 6), C.leg, place(ankle, [0, 0, 0], 0.0062)));
  }
  return join(parts);
}

/** 머리(목 기준): 둥근 머리, 볼의 솜털, 부리. 눈은 따로(빛을 받지 않는 재질). */
function buildHead(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(part(new THREE.SphereGeometry(1, 22, 16), headPaint, place([0, 0.03, 0.012], [0, 0, 0], [0.061, 0.057, 0.059])));
  // 목덜미의 깃: 머리와 몸 사이를 메워, 머리를 돌려도 목이 끊겨 보이지 않는다.
  parts.push(part(new THREE.SphereGeometry(1, 16, 12), (p, n, out) => headPaint(p, n, out), place([0, -0.004, -0.004], [0, 0, 0], [0.047, 0.042, 0.046])));
  // 부리: 위아래 두 조각. 끝으로 갈수록 짙다.
  const beakPaint: Painter = (p, _n, out) => mixInto(out, C.beak, C.beakTip, soft(0.0, 0.5, p.y));
  // 원뿔의 끝(+y)을 앞(+z)으로 눕히고 조금 아래로 숙인다(x 축으로 90도보다 조금 더 돌린다).
  parts.push(part(new THREE.ConeGeometry(1, 1, 10, 2), beakPaint, place([0, 0.022, 0.078], [Math.PI / 2 + 0.1, 0, 0], [0.0125, 0.034, 0.0095])));
  parts.push(part(new THREE.ConeGeometry(1, 1, 8, 1), beakPaint, place([0, 0.013, 0.074], [Math.PI / 2 + 0.28, 0, 0], [0.0085, 0.024, 0.006])));
  return join(parts);
}

/** 두 눈(목 기준): 머리 양옆에서 조금 앞쪽을 본다. 까만 눈, 아래쪽이 살짝 밤색으로 번지고, 위쪽에 큰 반짝임, 아래에 작은 반짝임. */
function buildEyes(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const center = new THREE.Vector3(0, 0.03, 0.012);
  for (const side of [-1, 1]) {
    const d = new THREE.Vector3(side * 0.74, 0.2, 0.64).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d);
    // 머리 겉면(이 방향으로 약 0.06)보다 조금 안쪽: 눈의 앞쪽 절반쯤이 머리 밖으로 동그랗게 나온다.
    const at = center.clone().addScaledVector(d, 0.0555);
    const frame = new THREE.Matrix4().compose(at, q, new THREE.Vector3(1, 1, 1));
    parts.push(part(new THREE.SphereGeometry(1, 14, 10), (p, _n, out) => mixInto(out, C.eye, C.eyeRim, soft(-0.2, -0.9, p.y) * 0.8), [place([0, 0, 0], [0, 0, 0], [0.0128, 0.0148, 0.0085]), frame]));
    // 반짝임: 두 눈이 같은 쪽(앞 위)에서 빛을 받는다.
    const up = new THREE.Vector3(0, 1, 0);
    const fwd = new THREE.Vector3(0, 0, 1);
    const shineAt = (dy: number, dz: number, r: number) => {
      const local = new THREE.Vector3(0, 0, 0.0075).addScaledVector(up.clone().applyQuaternion(q.clone().invert()), dy).addScaledVector(fwd.clone().applyQuaternion(q.clone().invert()), dz);
      return part(new THREE.SphereGeometry(1, 8, 6), C.shine, [place([local.x, local.y, local.z], [0, 0, 0], [r, r, r * 0.5]), frame]);
    };
    parts.push(shineAt(0.0055, 0.0045, 0.0042));
    parts.push(shineAt(-0.005, -0.002, 0.0019));
  }
  return join(parts);
}

/** 접은 날개(어깨 기준, 오른쪽): 뒤로 갈수록 가늘어지는 물방울 꼴. 끝은 꼬리 뿌리 위로 모인다. */
function buildWing(): THREE.BufferGeometry {
  // 공의 극을 앞뒤(z)로 눕혀, 고리가 날개의 길이 방향으로 촘촘히 놓이게 한다(날개띠와 깃의 결을 또렷하게 칠하려고).
  const g = new THREE.SphereGeometry(1, 12, 24).rotateX(Math.PI / 2);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    // 뒤쪽(-z)은 좁고 납작하게: 칼깃이 모여 뾰족한 끝을 만든다.
    const k = z < 0 ? 1 + z * 0.62 : 1 - z * z * 0.12;
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, z);
  }
  return part(g, wingPaint, place([0.01, -0.02, -0.046], [BIRD.tilt + 0.1, 0.16, 0.12], [0.02, 0.046, 0.088]));
}

/** 부채꼴 꼬리(꼬리 뿌리 기준): 뿌리는 좁고 끝은 넓으며 가운데가 살짝 파였다. 얇은 판에 모서리를 깎았다. */
function buildTail(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.018, 0.008);
  shape.lineTo(0.018, 0.008);
  shape.lineTo(0.036, -0.07);
  shape.lineTo(0.017, -0.077);
  shape.lineTo(0, -0.069);
  shape.lineTo(-0.017, -0.077);
  shape.lineTo(-0.036, -0.07);
  shape.closePath();
  // 옆에서 보면 막대처럼 보이지 않게 두께를 준다(깃이 겹친 두툼한 부채꼴).
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.009, bevelEnabled: true, bevelThickness: 0.0035, bevelSize: 0.003, bevelSegments: 2, steps: 1 });
  // 모양의 y(꼬리의 길이 방향)를 뒤쪽(-z)으로 눕힌다. 칠하기는 눕히기 전의 좌표(p.y 가 길이 방향)로 한다.
  return part(g, tailPaint, place([0, 0.008, 0], [Math.PI / 2, 0, 0]), false);
}

let geometries: BirdGeometries | null = null;

/** 새의 도형(한 번 만들어 두고 다시 쓴다. 숲길에 새는 한 마리뿐이다). */
export function birdGeometries(): BirdGeometries {
  if (!geometries) geometries = { body: buildBody(), head: buildHead(), eyes: buildEyes(), wing: buildWing(), tail: buildTail() };
  return geometries;
}

export interface BirdMaterials {
  feather: THREE.MeshLambertMaterial;
  eye: THREE.MeshBasicMaterial;
}

let materials: BirdMaterials | null = null;

/** 깃은 남산골 밤주먹의 털과 같은 매끈한 재질(꼭짓점의 색), 눈은 빛을 받지 않아 언제나 또렷한 재질. */
export function birdMaterials(): BirdMaterials {
  if (!materials) {
    materials = {
      feather: new THREE.MeshLambertMaterial({ color: "#ffffff", vertexColors: true }),
      eye: new THREE.MeshBasicMaterial({ color: "#ffffff", vertexColors: true }),
    };
  }
  return materials;
}
