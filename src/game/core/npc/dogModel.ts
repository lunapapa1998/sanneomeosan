import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { join, limbBetween, mix, piece, place, soft } from "./geo";

/**
 * 안내견(골든리트리버)의 모양. 모델 파일 없이 기본 도형으로 만든다.
 *
 * 2026-12-03 2차 리디자인(기획자: "징그럽다, 울룩불룩한 효과를 없애고 통통하고 도드라지지 않게 귀엽게, 동물의 숲 참고"):
 * 특정 캐릭터를 본뜨지 않고, 인형처럼 매끈하고 통통한 덩어리라는 느낌만 가져왔다.
 * - 작은 공을 겹쳐 붙이던 부분(귀의 덩어리 셋, 가슴 털 셋, 꼬리 덩어리, 다리 관절의 공, 발가락)을 모두 없앴다.
 *   몸은 강낭콩 같은 매끈한 덩어리 하나, 머리는 둥근 덩어리 하나에 주둥이를 살짝 부풀린 것(따로 붙인 공이 아니다),
 *   귀는 매끈한 물방울 하나, 다리는 짧고 둥근 막대, 꼬리는 끝이 둥근 막대 하나.
 * - 코는 작게, 눈은 공통 규칙(짙은 갈색 세로 타원 + 반짝임), 입은 작은 ω.
 * - 조끼는 몸을 따라 감싼 한 겹(초록 등판, 크림 테두리와 옆면 패치는 칠한 무늬), 발바닥 무늬만 얇은 판.
 *   갈색 가슴 끈은 몸에 칠한 띠, 베이지 버클은 납작한 둥근 사각, 손잡이는 등판에서 솟아 뒤로 기운 U자(몸을 뚫지 않음).
 * - 앉은 자세는 없다(기획자 결정). 무광 재질.
 *
 * 좌표: 발밑이 원점, 앞이 +z, 위가 +y. 머리 꼭대기 약 0.8, 등 높이 약 0.56.
 */

export const DOG = {
  head: [0, 0.6, 0.2] as const,
  ear: [0.19, 0.045, -0.01] as const,
  tail: [0, 0.4, -0.3] as const,
  tailBase: 0.1,
  /** 다리 뿌리: 앞다리 둘, 뒷다리 둘(오른쪽 +x 먼저). 예전 다리 순서(0, 1 앞 / 2, 3 뒤)를 그대로 따른다. */
  legs: [
    [0.098, 0.225, 0.12],
    [-0.098, 0.225, 0.12],
    [0.098, 0.225, -0.16],
    [-0.098, 0.225, -0.16],
  ] as const,
  /** 앞다리·뒷다리의 무릎(아래 마디의 뿌리, 다리 뿌리 기준). */
  frontKnee: [0, -0.1, 0] as const,
  rearKnee: [0, -0.1, 0] as const,
  /** 쉬는 얼굴의 입(머리 기준). */
  mouth: [0, -0.085, 0.208] as const,
};

/** 색(기획자 지시서의 시안 추출값). 몸은 금빛, 주둥이·배는 밝은 털빛, 귀는 한 톤 짙게. */
const C = {
  coat: new THREE.Color("#F7C688"),
  light: new THREE.Color("#FCDDB0"),
  ear: new THREE.Color("#F0B36F"),
  shade: new THREE.Color("#E9B676"),
  nose: new THREE.Color("#63432F"),
  eye: new THREE.Color("#63432F"),
  shine: new THREE.Color("#FFF8EE"),
  vest: new THREE.Color("#788765"),
  cream: new THREE.Color("#FADFBF"),
  strap: new THREE.Color("#8F6B51"),
  buckle: new THREE.Color("#D9C3A0"),
  mouthIn: new THREE.Color("#A96449"),
  tongue: new THREE.Color("#F19E7A"),
};

const tmp = new THREE.Color();

/** 몸통의 옆선(강낭콩): 앞뒤로 누운 둥근 덩어리. 가슴 쪽이 조금 크다. 반환: [반지름, 앞뒤 위치] 목록(뒤 끝 → 앞 끝). */
const TORSO = { y: 0.33, z: -0.02, half: 0.12, rear: 0.17, front: 0.182, squash: 0.95 };
function torsoProfile(): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  const { half, rear, front } = TORSO;
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * (Math.PI / 2);
    pts.push(new THREE.Vector2(rear * Math.sin(a), -half - rear * Math.cos(a)));
  }
  for (let i = 1; i < 60; i++) {
    const t = i / 60;
    pts.push(new THREE.Vector2(THREE.MathUtils.lerp(rear, front, t), THREE.MathUtils.lerp(-half, half, t)));
  }
  for (let i = 0; i <= 28; i++) {
    const a = Math.PI / 2 + (i / 28) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0, front * Math.sin(a)), half - front * Math.cos(a)));
  }
  return pts;
}

/** 몸통 모양을 만든다. radial 은 몸 축에서 바깥으로 늘이는 배율(꼭짓점마다 다르게 줄 수 있다). */
function torsoShape(radial: (p: THREE.Vector3) => number): THREE.BufferGeometry {
  const g = mergeVertices(new THREE.LatheGeometry(torsoProfile(), 160).deleteAttribute("uv").deleteAttribute("normal"), 1e-6);
  // 회전체의 축(y)을 앞뒤(z)로 눕힌다.
  g.rotateX(Math.PI / 2);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  const world = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    world.set(p.x, p.y * TORSO.squash + TORSO.y, p.z + TORSO.z);
    const k = radial(world);
    pos.setXYZ(i, p.x * k, p.y * TORSO.squash * k + TORSO.y, p.z + TORSO.z);
  }
  g.computeVertexNormals();
  return g;
}

/** 조끼가 덮는 곳(0~1): 등과 옆구리. 앞가슴과 엉덩이 끝, 배는 덮지 않는다. */
function vestCover(p: THREE.Vector3): number {
  return soft(0.25, 0.28, p.y) * (1 - soft(0.06, 0.09, p.z)) * soft(-0.26, -0.23, p.z);
}

/** 몸통: 매끈한 금빛 덩어리. 배와 앞가슴은 밝고, 앞가슴에 갈색 가슴 끈을 칠한다(띠를 따로 붙이지 않아 도드라지지 않는다). */
function buildTorso(): THREE.BufferGeometry {
  const g = torsoShape(() => 1);
  return piece(g, (p, n, out) => {
    mix(out, C.coat, C.shade, soft(0.0, -0.9, n.y) * 0.3);
    out.lerp(C.light, soft(-0.3, -0.9, n.y) * 0.6 + soft(0.55, 0.95, n.z) * soft(0.42, 0.27, p.y) * 0.5);
    // 가슴 끈: 앞다리 바로 앞을 두르는 띠(z 0.125~0.155).
    out.lerp(C.strap, soft(0.118, 0.126, p.z) * (1 - soft(0.152, 0.16, p.z)));
  });
}

/** 조끼: 몸통을 따라 감싼 한 겹. 덮지 않는 곳은 몸 속으로 넣는다. 크림 테두리와 옆면 패치는 칠한 무늬다. */
function buildVest(): THREE.BufferGeometry {
  const g = torsoShape((p) => THREE.MathUtils.lerp(0.95, 1.045, vestCover(p)));
  return piece(g, (p, n, out) => {
    // 테두리 안쪽(초록)인지: 덮는 곳보다 조금 안쪽.
    const inner = soft(0.285, 0.31, p.y) * (1 - soft(0.03, 0.055, p.z)) * soft(-0.215, -0.19, p.z);
    mix(out, C.cream, C.vest, inner);
    // 옆면 패치: 크림 테두리의 둥근 판, 안은 초록(발바닥 무늬는 따로 얇은 판).
    if (Math.abs(n.x) > 0.35) {
      const d = Math.hypot(p.y - 0.37, p.z + 0.075);
      out.lerp(C.cream, (1 - soft(0.052, 0.058, d)) * soft(0.04, 0.046, d));
    }
    out.multiplyScalar(0.9 + Math.max(0, n.y) * 0.1);
  });
}

/** 옆면 패치의 크림 발바닥 무늬(패드 하나 + 발가락 넷): 몸에 붙은 얇은 판이라 도드라지지 않는다. */
function buildPawPrints(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absellipse(0, -0.006, 0.017, 0.014, 0, Math.PI * 2, false, 0);
  const toes = [
    [-0.021, 0.014],
    [-0.008, 0.022],
    [0.008, 0.022],
    [0.021, 0.014],
  ].map(([x, y]) => {
    const t = new THREE.Shape();
    t.absellipse(x, y, 0.0065, 0.0075, 0, Math.PI * 2, false, 0);
    return t;
  });
  const opts = { depth: 0.0015, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 2, curveSegments: 20 };
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    // 옆구리의 겉면(조끼 바깥면) 위, 패치 가운데에 세운다.
    const at = new THREE.Vector3(side, 0, 0);
    const y = 0.37;
    const z = -0.075;
    const r = Math.sqrt(Math.max(0, 1 - ((y - TORSO.y) / (TORSO.rear * 1.045 * TORSO.squash)) ** 2));
    const x = side * THREE.MathUtils.lerp(TORSO.rear, TORSO.front, (z + TORSO.half - TORSO.z) / (2 * TORSO.half)) * 1.045 * r;
    at.set(x + side * 0.002, y, z);
    // 옆구리가 위로 갈수록 안으로 굽으므로, 판을 겉면의 방향(옆 + 조금 위)에 맞춰 눕힌다.
    const tilt = Math.asin(THREE.MathUtils.clamp((y - TORSO.y) / (TORSO.rear * 1.045), -1, 1));
    const normal = new THREE.Vector3(side * Math.cos(tilt), Math.sin(tilt), 0);
    for (const s of [shape, ...toes]) {
      parts.push(piece(new THREE.ExtrudeGeometry(s, opts), C.cream, place([at.x, at.y, at.z], facing(normal))));
    }
  }
  return join(parts);
}

/** 버클과 손잡이. 버클은 오른쪽 가슴 끈 위의 납작한 둥근 사각, 손잡이는 조끼 등판에서 솟아 뒤로 기운 U자. */
function buildGear(): THREE.BufferGeometry {
  const rr = new THREE.Shape();
  const w = 0.019;
  const r = 0.007;
  rr.moveTo(-w + r, -w);
  rr.lineTo(w - r, -w);
  rr.quadraticCurveTo(w, -w, w, -w + r);
  rr.lineTo(w, w - r);
  rr.quadraticCurveTo(w, w, w - r, w);
  rr.lineTo(-w + r, w);
  rr.quadraticCurveTo(-w, w, -w, w - r);
  rr.lineTo(-w, -w + r);
  rr.quadraticCurveTo(-w, -w, -w + r, -w);
  const buckle = new THREE.ExtrudeGeometry(rr, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 3, curveSegments: 6 });
  const parts = [piece(buckle, C.buckle, place([0.176, 0.35, 0.137], [0, Math.PI / 2 - 0.25, 0]))];
  // 손잡이: 방문자(개의 오른쪽 뒤) 쪽으로 살짝 기운다.
  const lean = (x: number, y: number) => x - 0.08 * (y - 0.52);
  const pts = [
    [0.1, 0.47, 0.03],
    [0.098, 0.57, 0.0],
    [0.085, 0.66, -0.05],
    [0.05, 0.71, -0.09],
    [-0.05, 0.71, -0.09],
    [-0.085, 0.66, -0.05],
    [-0.098, 0.57, 0.0],
    [-0.1, 0.47, 0.03],
  ].map(([x, y, z]) => new THREE.Vector3(lean(x, y), y, z));
  parts.push(piece(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.017, 14), C.strap));
  return join(parts);
}

function buildBody(): THREE.BufferGeometry {
  return join([buildTorso(), buildVest(), buildPawPrints(), buildGear()]);
}

/** 머리의 겉면: 둥근 덩어리 + 앞아래쪽을 살짝 부풀린 짧은 주둥이(따로 붙인 공이 아니라 한 덩어리). */
const HEAD_R = [0.205, 0.19, 0.185] as const;
function headSurface(d: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
  const muzzle = Math.exp(-(((d.y + 0.33) / 0.24) ** 2) - (d.x / 0.38) ** 2) * Math.max(0, d.z) ** 2;
  const k = 1 + 0.2 * muzzle;
  return out.set(d.x * HEAD_R[0] * k, d.y * HEAD_R[1] * k, d.z * HEAD_R[2] * (1 + 0.32 * muzzle));
}
/** 머리 겉면의 한 점과 바깥 방향(눈·코·입을 붙일 자리). */
function onHeadSurface(dir: THREE.Vector3): { at: THREE.Vector3; normal: THREE.Vector3 } {
  const d = dir.clone().normalize();
  const at = headSurface(d);
  const e = 0.01;
  const ax = new THREE.Vector3(1, 0, 0).cross(d).normalize();
  if (ax.lengthSq() < 1e-6) ax.set(0, 1, 0);
  const bx = d.clone().cross(ax).normalize();
  const a = headSurface(d.clone().addScaledVector(ax, e).normalize()).sub(at);
  const b = headSurface(d.clone().addScaledVector(bx, e).normalize()).sub(at);
  const normal = a.cross(b).normalize();
  if (normal.dot(d) < 0) normal.negate();
  return { at, normal };
}
function facing(normal: THREE.Vector3): [number, number, number] {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  const e = new THREE.Euler().setFromQuaternion(q);
  return [e.x, e.y, e.z];
}

const NOSE_DIR = new THREE.Vector3(0, -0.2, 1);
const MOUTH_DIR = new THREE.Vector3(0, -0.42, 1);

/** 머리(눈·귀는 따로). 머리 기준 좌표. 주둥이는 밝은 털빛, 작은 둥근 코, 작은 ω 입. */
function buildHead(): THREE.BufferGeometry {
  const g = mergeVertices(new THREE.SphereGeometry(1, 72, 54).deleteAttribute("uv").deleteAttribute("normal"), 1e-6);
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  const d = new THREE.Vector3();
  const out = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).normalize();
    headSurface(d, out);
    pos.setXYZ(i, out.x, out.y, out.z);
  }
  g.computeVertexNormals();
  const head = piece(g, (p, n, out2) => {
    mix(out2, C.coat, C.shade, soft(0.1, -0.9, n.y) * 0.25);
    // 주둥이와 턱 아래는 밝은 털빛(경계는 부드럽게).
    const muzzle = (1 - soft(0.0, 0.04, p.y + 0.035 - Math.abs(p.x) * 0.25)) * soft(0.05, 0.12, p.z);
    out2.lerp(C.light, muzzle * 0.85);
  });
  // 코: 작은 둥근 역삼각형. 주둥이 끝에 반쯤 묻는다.
  const nose = new THREE.SphereGeometry(1, 28, 20);
  const np = nose.getAttribute("position");
  for (let i = 0; i < np.count; i++) np.setX(i, np.getX(i) * (0.78 + 0.32 * (np.getY(i) + 1) * 0.5));
  nose.computeVertexNormals();
  const n = onHeadSurface(NOSE_DIR);
  const nosePiece = piece(nose, (_p, nn, o) => mix(o, C.nose, tmp.set("#8A654E"), soft(0.3, 0.95, nn.y) * 0.4), [
    place([0, 0, 0], [0, 0, 0], [0.03, 0.021, 0.016]),
    place([n.at.x, n.at.y, n.at.z - 0.004], facing(n.normal)),
  ]);
  // 입: 코 아래 작은 ω(가는 곡선 둘).
  const m = onHeadSurface(MOUTH_DIR);
  const mouth = [-1, 1].map((side) =>
    piece(new THREE.TorusGeometry(0.013, 0.0032, 8, 20, Math.PI), C.eye, [place([side * 0.013, 0.003, 0], [0, 0, Math.PI]), place([m.at.x, m.at.y, m.at.z + 0.001], facing(m.normal))]),
  );
  return join([head, nosePiece, ...mouth]);
}

/** 눈의 자리: 공통 규칙대로 머리 중앙 높이. */
const EYE_DIR = (side: number) => new THREE.Vector3(side * 0.4, 0, 0.91);

/** 눈 두 개: 짙은 갈색 세로 타원 + 위쪽 반짝임. 머리에 반 이상 파묻는다. 머리 기준. */
function buildEyes(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const { at, normal } = onHeadSurface(EYE_DIR(side));
    const frame = place([at.x - normal.x * 0.004, at.y - normal.y * 0.004, at.z - normal.z * 0.004], facing(normal));
    parts.push(piece(new THREE.SphereGeometry(1, 24, 18), C.eye, [place([0, 0, 0], [0, 0, 0], [0.021, 0.029, 0.012]), frame]));
    parts.push(piece(new THREE.SphereGeometry(1, 12, 8), C.shine, [place([0.006, 0.012, 0.01], [0, 0, 0], [0.0072, 0.0072, 0.004]), frame]));
  }
  return join(parts);
}

/** 쉬는 얼굴(시안): 위로 휜 감은 눈 둘(머리 기준). */
function buildEyesRest(): THREE.BufferGeometry {
  return join(
    [-1, 1].map((side) => {
      const { at, normal } = onHeadSurface(EYE_DIR(side));
      return piece(new THREE.TorusGeometry(0.019, 0.005, 8, 24, Math.PI), C.eye, [place([0, -0.006, 0]), place([at.x + normal.x * 0.002, at.y, at.z + normal.z * 0.002], facing(normal))]);
    }),
  );
}

/** 쉬는 얼굴의 벌린 입과 작은 혀: 주둥이 아래 표면에 붙인 납작한 모양(입 자리 기준). */
function buildMouthRest(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.028, 0);
  s.bezierCurveTo(-0.014, 0.006, 0.014, 0.006, 0.028, 0);
  s.bezierCurveTo(0.026, -0.022, 0.013, -0.032, 0, -0.032);
  s.bezierCurveTo(-0.013, -0.032, -0.026, -0.022, -0.028, 0);
  const t = new THREE.Shape();
  t.moveTo(-0.015, -0.016);
  t.bezierCurveTo(-0.007, -0.01, 0.007, -0.01, 0.015, -0.016);
  t.bezierCurveTo(0.015, -0.036, 0.008, -0.044, 0, -0.044);
  t.bezierCurveTo(-0.008, -0.044, -0.015, -0.036, -0.015, -0.016);
  const opts = { depth: 0.003, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 2, curveSegments: 16 };
  return join([
    piece(new THREE.ExtrudeGeometry(s, opts), C.mouthIn, place([0, 0, 0], [-0.45, 0, 0])),
    piece(new THREE.ExtrudeGeometry(t, opts), C.tongue, place([0, 0, 0.003], [-0.45, 0, 0])),
  ]);
}

/** 늘어진 귀 하나(귀 뿌리 기준): 매끈한 물방울 하나. 위는 좁고 아래로 갈수록 둥글게 넓어지며 턱 아래까지 내려온다. */
function buildEar(side: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 40, 30);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const wide = 0.7 + 0.42 * soft(0.9, -0.5, y);
    pos.setXYZ(i, pos.getX(i) * 0.042, y * 0.125, pos.getZ(i) * 0.078 * wide);
  }
  g.computeVertexNormals();
  return piece(g, (_p, n, out) => mix(out, C.ear, C.shade, soft(0.2, -0.8, n.x * side) * 0.2), place([side * 0.008, -0.105, 0.006], [0.08, 0, side * 0.1]));
}

/** 다리의 위 마디(다리 뿌리 기준): 짧고 둥근 막대(위쪽은 몸 속에 묻힌다). */
function buildUpperLeg(): THREE.BufferGeometry {
  return limbBetween([0, 0.02, 0], [0, -0.1, 0], 0.074, (_p, n, out) => mix(out, C.coat, C.shade, soft(0, -0.9, n.y) * 0.2), { radial: 32 });
}

/** 다리의 아래 마디(무릎 기준): 같은 굵기의 둥근 막대, 끝이 둥근 발(발톱·발가락 없음). 발바닥이 땅에 닿는다. */
function buildLowerLeg(): THREE.BufferGeometry {
  return limbBetween([0, 0, 0], [0, -0.051, 0.006], 0.074, (_p, n, out) => mix(out, C.coat, C.light, soft(0.1, -0.9, n.y) * 0.45), { radial: 32 });
}

/** 꼬리(뿌리 기준, +y 로 뻗는다): 끝이 둥근 매끈한 막대. 아래 마디와 위 마디가 같은 굵기로 이어져 이음매가 보이지 않는다. */
function buildTail(length: number, r0: number, r1: number): THREE.BufferGeometry {
  return limbBetween([0, 0, 0], [0, length, 0], r0, (_p, n, out) => mix(out, C.coat, C.light, soft(-0.2, 0.8, n.z) * 0.35), { radiusB: r1, radial: 28 });
}

export interface DogGeometries {
  body: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  eyes: THREE.BufferGeometry;
  eyesRest: THREE.BufferGeometry;
  mouthRest: THREE.BufferGeometry;
  earL: THREE.BufferGeometry;
  earR: THREE.BufferGeometry;
  frontUpper: THREE.BufferGeometry;
  frontLower: THREE.BufferGeometry;
  rearUpper: THREE.BufferGeometry;
  rearLower: THREE.BufferGeometry;
  tailBase: THREE.BufferGeometry;
  tailTip: THREE.BufferGeometry;
}

type DogMaterials = { coat: THREE.MeshStandardMaterial; eye: THREE.MeshStandardMaterial };
let geometries: DogGeometries | null = null;
let materials: DogMaterials | null = null;

/** 모양은 한 번만 만들어 함께 쓴다(동반자는 하나뿐이다). 공간을 떠날 때 정리하지 않는다. */
export function dogGeometries(): DogGeometries {
  if (!geometries) {
    geometries = {
      body: buildBody(),
      head: buildHead(),
      eyes: buildEyes(),
      eyesRest: buildEyesRest(),
      mouthRest: buildMouthRest(),
      earL: buildEar(-1),
      earR: buildEar(1),
      frontUpper: buildUpperLeg(),
      frontLower: buildLowerLeg(),
      rearUpper: buildUpperLeg(),
      rearLower: buildLowerLeg(),
      tailBase: buildTail(DOG.tailBase, 0.046, 0.04),
      tailTip: buildTail(0.08, 0.04, 0.028),
    };
  }
  return geometries;
}

/** 무광 재질(roughness 0.92, metalness 0). 야경에서 뭉개지지 않도록 아주 약한 자체 밝기. 눈도 같은 재질. */
export function dogMaterials(): DogMaterials {
  if (!materials) {
    materials = {
      coat: new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.92, metalness: 0, emissive: "#3A2A16", emissiveIntensity: 0.16 }),
      eye: new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.92, metalness: 0, emissive: "#3A2A16", emissiveIntensity: 0.1 }),
    };
  }
  return materials;
}
