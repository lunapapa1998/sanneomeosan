import * as THREE from "three";
import { join, part, place, soft, type Painter } from "./geo";

/**
 * 울타리 기둥 위의 작은 새. 모델 파일 없이 기본 도형으로 만든다.
 *
 * 2026-12-03 캐릭터 리디자인(기획자 지시서 "숲길의 작은 새", 시안 없음, docs/CHARACTER_REDESIGN.md):
 * - 공 모양 몸 하나(머리와 몸이 한 덩어리) + 작은 원뿔 부리 + 납작한 타원 날개 2개 + 짧은 꼬리.
 * - 눈은 공통 규칙(짙은 갈색 세로 타원 + 위쪽 반짝임, 몸에 반 이상 파묻고 몸 가운데 높이).
 * - 몸 #9AC0D8, 부리 #E3AC46(지시서). 배는 몸색을 밝게, 날개·꼬리는 몸색을 조금 짙게, 볼에 복숭아색(공통 팔레트).
 * - 밤주먹·안내견과 같은 매끈하고 통통한 인형 느낌(기획자 2차 결정): 작은 공을 겹쳐 붙이지 않고, 다리·발가락 대신 작은 둥근 발.
 * - 무광 재질.
 *
 * 좌표: 발밑(기둥 윗면에 닿는 곳)이 원점, 앞이 +z, 위가 +y. 따로 움직이는 부분(얼굴, 두 날개, 꼬리)은 각자의 축(BIRD)에서 만든다.
 * 얼굴(눈·부리·볼)은 몸 공의 가운데를 축으로 돌아, 고개를 갸웃하거나 두리번거리면 얼굴이 공 위를 따라 움직인다.
 */

/** 몸 공의 반지름(가로, 세로, 앞뒤). */
const BALL = [0.078, 0.074, 0.08] as const;

export const BIRD = {
  /** 공간에서 키우는 배율(예전과 같다). */
  scale: 1.45,
  /** 몸 공의 가운데. 작은 발 위에 얹힌다. */
  body: [0, 0.082, 0] as const,
  tilt: 0,
  /** 얼굴의 축: 몸 공의 가운데(갸웃, 두리번, 깃 고르기에서 얼굴이 공 위를 따라 돈다). */
  neck: [0, 0.082, 0] as const,
  /** 어깨(오른쪽). 왼쪽은 x 를 뒤집는다. 날개가 이 자리를 축으로 들린다. */
  shoulder: [0.068, 0.09, 0.0] as const,
  /** 꼬리 뿌리(몸 공의 뒤 위쪽). 꼬리가 이 자리를 축으로 까딱인다. 기본 각도는 살짝 치켜든 쪽. */
  tail: [0, 0.098, -0.066] as const,
  tailAngle: 0.3,
};

const C = {
  body: new THREE.Color("#9AC0D8"),
  belly: new THREE.Color("#D4E7F2"),
  shade: new THREE.Color("#86AEC8"),
  wing: new THREE.Color("#82A9C6"),
  beak: new THREE.Color("#E3AC46"),
  feet: new THREE.Color("#E3AC46"),
  cheek: new THREE.Color("#F7B486"),
  eye: new THREE.Color("#63432F"),
  shine: new THREE.Color("#FFF8EE"),
};

const mixInto = (out: THREE.Color, a: THREE.Color, b: THREE.Color, t: number) => out.copy(a).lerp(b, THREE.MathUtils.clamp(t, 0, 1));

/** 몸 공 겉면의 한 점(공 가운데 기준)과 바깥 방향. 얼굴을 붙일 자리를 정한다. */
function onBall(dir: THREE.Vector3): { at: THREE.Vector3; normal: THREE.Vector3 } {
  const d = dir.clone().normalize();
  const k = 1 / Math.sqrt((d.x / BALL[0]) ** 2 + (d.y / BALL[1]) ** 2 + (d.z / BALL[2]) ** 2);
  const at = d.clone().multiplyScalar(k);
  const normal = new THREE.Vector3(at.x / BALL[0] ** 2, at.y / BALL[1] ** 2, at.z / BALL[2] ** 2).normalize();
  return { at, normal };
}
function facing(normal: THREE.Vector3): [number, number, number] {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  const e = new THREE.Euler().setFromQuaternion(q);
  return [e.x, e.y, e.z];
}

/** 몸: 하늘색 공. 배(앞 아래)는 밝게, 아랫면은 조금 그늘지게(단위 공의 좌표로 칠한다). */
const bodyPaint: Painter = (p, _n, out) => {
  mixInto(out, C.body, C.shade, soft(-0.2, -0.9, p.y) * 0.35);
  out.lerp(C.belly, soft(0.1, 0.7, p.z) * (1 - soft(-0.15, 0.35, p.y)) * 0.85);
};

export interface BirdGeometries {
  body: THREE.BufferGeometry;
  /** 얼굴(부리와 볼). 얼굴의 축(몸 공의 가운데) 기준. */
  head: THREE.BufferGeometry;
  eyes: THREE.BufferGeometry;
  /** 오른쪽 날개. 왼쪽은 x 를 뒤집어 쓴다(scale.x = -1). */
  wing: THREE.BufferGeometry;
  tail: THREE.BufferGeometry;
}

/** 몸 공과 작은 둥근 발 둘(발가락 없음). */
function buildBody(): THREE.BufferGeometry {
  const parts = [part(new THREE.SphereGeometry(1, 48, 36), bodyPaint, place(BIRD.body, [0, 0, 0], BALL))];
  for (const side of [-1, 1]) parts.push(part(new THREE.SphereGeometry(1, 20, 14), C.feet, place([side * 0.026, 0.006, 0.014], [0, 0, 0], [0.013, 0.0065, 0.017])));
  return join(parts);
}

const EYE_DIR = (side: number) => new THREE.Vector3(side * 0.44, 0, 0.9);

/** 얼굴: 작은 원뿔 부리(눈 사이 조금 아래)와 볼의 복숭아색 동그라미. */
function buildHead(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const b = onBall(new THREE.Vector3(0, -0.16, 1));
  // 원뿔의 끝(+y)을 바깥 방향으로 세운 뒤, 뿌리가 몸에 조금 묻히게 둔다.
  const beak = new THREE.ConeGeometry(0.0115, 0.022, 24, 1);
  beak.translate(0, 0.011, 0);
  const qBeak = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.normal);
  const eBeak = new THREE.Euler().setFromQuaternion(qBeak);
  parts.push(part(beak, (p, _n, out) => mixInto(out, C.beak, new THREE.Color("#C98F34"), soft(0.012, 0.022, p.y) * 0.6), place([b.at.x - b.normal.x * 0.004, b.at.y - b.normal.y * 0.004, b.at.z - b.normal.z * 0.004], [eBeak.x, eBeak.y, eBeak.z])));
  for (const side of [-1, 1]) {
    const c = onBall(new THREE.Vector3(side * 0.66, -0.2, 0.72));
    parts.push(part(new THREE.SphereGeometry(1, 20, 12), C.cheek, [place([0, 0, 0], [0, 0, 0], [0.012, 0.009, 0.002]), place([c.at.x + c.normal.x * 0.0008, c.at.y, c.at.z + c.normal.z * 0.0008], facing(c.normal))]));
  }
  return join(parts);
}

/** 두 눈(얼굴의 축 기준): 짙은 갈색 세로 타원 + 위쪽 반짝임. 몸 공 가운데 높이, 반 이상 파묻는다. */
function buildEyes(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const { at, normal } = onBall(EYE_DIR(side));
    const frame = place([at.x - normal.x * 0.002, at.y, at.z - normal.z * 0.002], facing(normal));
    parts.push(part(new THREE.SphereGeometry(1, 24, 18), C.eye, [place([0, 0, 0], [0, 0, 0], [0.0095, 0.0125, 0.0055]), frame]));
    parts.push(part(new THREE.SphereGeometry(1, 12, 8), C.shine, [place([0.0028, 0.0052, 0.0046], [0, 0, 0], [0.0034, 0.0034, 0.0018]), frame]));
  }
  return join(parts);
}

/** 접은 날개(어깨 기준, 오른쪽): 납작한 타원. 몸 옆에 붙어(정면에서 귀처럼 튀어나오지 않게) 뒤쪽 끝이 조금 내려간다. */
function buildWing(): THREE.BufferGeometry {
  return part(
    new THREE.SphereGeometry(1, 32, 24),
    (_p, n, out) => mixInto(out, C.wing, C.shade, soft(0.2, -0.8, n.y) * 0.3),
    place([-0.001, -0.018, -0.014], [0.25, 0.16, 0.05], [0.011, 0.032, 0.048]),
  );
}

/** 짧은 꼬리(꼬리 뿌리 기준): 뒤 위로 뻗은 둥글고 납작한 타원. 몸과 같은 색이라 뒤에서 봐도 구멍처럼 어둡게 보이지 않는다. */
function buildTail(): THREE.BufferGeometry {
  return part(new THREE.SphereGeometry(1, 28, 18), (_p, _n, out) => mixInto(out, C.body, C.wing, 0.3), place([0, 0.004, -0.024], [-0.15, 0, 0], [0.018, 0.0075, 0.03]));
}

let geometries: BirdGeometries | null = null;

/** 새의 도형(한 번 만들어 두고 다시 쓴다. 숲길에 새는 한 마리뿐이다). */
export function birdGeometries(): BirdGeometries {
  if (!geometries) geometries = { body: buildBody(), head: buildHead(), eyes: buildEyes(), wing: buildWing(), tail: buildTail() };
  return geometries;
}

export interface BirdMaterials {
  feather: THREE.MeshStandardMaterial;
  eye: THREE.MeshStandardMaterial;
}

let materials: BirdMaterials | null = null;

/** 무광 재질(roughness 0.92, metalness 0). 눈도 같은 재질(그늘에서 눈만 밝게 떠 보이지 않게). */
export function birdMaterials(): BirdMaterials {
  if (!materials) {
    materials = {
      feather: new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.92, metalness: 0, emissive: "#16222A", emissiveIntensity: 0.14 }),
      eye: new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.92, metalness: 0, emissive: "#16222A", emissiveIntensity: 0.08 }),
    };
  }
  return materials;
}
