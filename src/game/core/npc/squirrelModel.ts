import * as THREE from "three";
import { ball, join, limbBetween, mix, piece, place, soft, type Paint } from "./geo";

/**
 * 남산골 밤주먹(다람쥐 NPC)의 모양. 모델 파일 없이 기본 도형을 늘이고 겹쳐 만든다.
 *
 * 2026-12-03 캐릭터 리디자인(기획자 지시서, 기준 그림 docs/character-ref/ref_01·02·03, 측정표 docs/CHARACTER_REDESIGN.md 3절):
 * - 약 1.5등신. 가로로 넓은 머리(가로:세로 약 1.3:1), 목이 없고 짧은 팔다리는 끝이 둥글다. 손가락·발가락·수염·이빨 없음.
 * - 눈은 짙은 갈색 세로 타원 + 위쪽 반짝임 하나. 머리 표면에 반 이상 파묻고, 머리 중앙보다 조금 아래.
 * - 얼굴 아래쪽은 크림색, 볼에 복숭아색 동그라미, 이마에 짙은 줄무늬 셋(가운데는 짧고 옅게).
 * - 머리만큼 큰 꼬리가 등 뒤에서 머리 높이까지 올라가 끝이 바깥으로 말린다(안쪽에 한 톤 밝은 결 한 줄).
 * - 시그니처: 끝이 잎처럼 둥근 초록 스카프 + 가슴의 금색 둥근 배지(그 안에 위가 뾰족하고 아래가 넓은 밤, 아래쪽 밝은 띠).
 * - 무광 재질(MeshStandardMaterial roughness 0.92, metalness 0). 털 가닥·노이즈 텍스처 없음. 순수 흰색·검정 없음.
 *
 * 좌표: 몸(body) 기준. 발밑이 원점, 앞이 +z, 위가 +y. 키(귀 포함)는 예전과 같은 약 0.6이고 공간에서 SIZE(1.3)배다.
 * 머리·귀·눈·입·앞발·꼬리처럼 따로 움직이는 부분은 각자의 기준점(아래 상수)에서 만든다. 화면 코드(Squirrel.tsx)의 움직임은 그대로다.
 */

/** 머리 타원체의 반지름(머리 높이 h = 2 × y 반지름 ≈ 0.375). */
const HEAD_R = [0.246, 0.1875, 0.178] as const;

export const SQ = {
  /** 머리의 중심(몸 기준). 머리 묶음이 이 자리를 축으로 돈다(끄덕임, 고개 돌리기). */
  head: [0, 0.374, 0] as const,
  /** 눈 묶음의 높이(머리 기준). 머리 중앙보다 약 0.04h 아래. 눈을 감을 때 이 높이를 축으로 납작해진다. */
  eyeY: -0.014,
  /** 귀의 뿌리(머리 기준, 오른쪽). 왼쪽은 x 를 뒤집는다. */
  ear: [0.13, 0.122, -0.04] as const,
  /** 눈썹의 자리(머리 기준, 오른쪽). 투덜거릴 때만 보인다. */
  brow: [0.084, 0.05, 0.162] as const,
  /** 입의 자리(머리 기준): 코 아래. */
  mouth: [0, -0.06, 0.168] as const,
  /** 앞발의 어깨(몸 기준, 오른쪽). */
  shoulder: [0.112, 0.17, 0.02] as const,
  /** 꼬리의 뿌리(몸 기준)와 첫 마디의 길이. */
  tail: [0, 0.07, -0.112] as const,
  tailBase: 0.2,
  /** 머리 위 표정 표시(신남·투덜·든든)의 자리(몸 기준). 말풍선과 겹치지 않게 오른쪽 위. */
  mark: [0.2, 0.66, 0] as const,
};

/** 시안에서 뽑은 색(기획자 지시서). 게임 조명에서 시안과 비슷하게 보이도록 이 값 그대로 쓰고, 그늘은 조금만 짙게 칠한다. */
const C = {
  body: new THREE.Color("#C57D4E"),
  bodyLight: new THREE.Color("#D29364"),
  bodyShade: new THREE.Color("#A9673E"),
  stripe: new THREE.Color("#AB6F49"),
  tail: new THREE.Color("#B3724A"),
  tailLight: new THREE.Color("#C99066"),
  cream: new THREE.Color("#F8D1A0"),
  peach: new THREE.Color("#F7B486"),
  scarf: new THREE.Color("#768A49"),
  scarfShade: new THREE.Color("#627539"),
  badge: new THREE.Color("#E3AC46"),
  badgeShade: new THREE.Color("#C99536"),
  chestnut: new THREE.Color("#BE7B42"),
  chestnutBand: new THREE.Color("#E8C79A"),
  nose: new THREE.Color("#D77A51"),
  eye: new THREE.Color("#63432F"),
  shine: new THREE.Color("#FFF8EE"),
  brow: new THREE.Color("#7A4A30"),
  mouthIn: new THREE.Color("#A96449"),
  tongue: new THREE.Color("#F19E7A"),
};

const tmp = new THREE.Color();
const SEG: readonly [number, number] = [40, 30];

/** 머리 겉면의 한 점(x, y 는 머리 기준)과 그 점의 바깥 방향(법선). 얼굴에 붙이는 눈·볼·코의 자리를 정한다. */
function onHead(x: number, y: number): { z: number; normal: THREE.Vector3 } {
  const [rx, ry, rz] = HEAD_R;
  const k = Math.max(0.05, 1 - (x / rx) ** 2 - (y / ry) ** 2);
  const z = rz * Math.sqrt(k);
  const normal = new THREE.Vector3(x / rx ** 2, y / ry ** 2, z / rz ** 2).normalize();
  return { z, normal };
}

/** 법선 방향을 +z 로 보던 납작한 조각이 그 방향을 보도록 돌리는 각도(오일러). */
function facing(normal: THREE.Vector3): [number, number, number] {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  const e = new THREE.Euler().setFromQuaternion(q);
  return [e.x, e.y, e.z];
}

/** 머리의 칠: 몸 색, 얼굴 아래쪽 크림색(경계는 눈 밑을 지나 볼 쪽으로 올라간다), 이마의 줄무늬 셋. */
const headPaint: Paint = (p, n, out) => {
  mix(out, C.body, C.bodyLight, Math.max(0, n.y) * 0.25);
  if (n.z < -0.4) out.lerp(C.bodyShade, (-n.z - 0.4) * 0.4);
  // 이마의 줄무늬(ref_02 정면): 양옆 두 줄은 길고 짙게, 가운데 한 줄은 짧고 옅게. 정수리에서 이마로 내려온다.
  for (const [cx, end, strength] of [
    [-0.052, 0.06, 1],
    [0.052, 0.06, 1],
    [0, 0.11, 0.55],
  ] as const) {
    if (n.z < -0.25) continue;
    const width = 0.021 * soft(end, end + 0.04, p.y);
    const d = Math.abs(p.x - cx * (0.6 + 0.4 * soft(0.19, 0.08, p.y)));
    out.lerp(C.stripe, (1 - soft(width * 0.7, width + 0.004, d)) * soft(end - 0.004, end + 0.012, p.y) * strength);
  }
  // 얼굴 아래쪽의 크림색: 가운데는 코 위까지, 눈 밑에서 조금 내려갔다가, 볼 쪽에서 다시 올라간다.
  const ax = Math.abs(p.x);
  const edge = -0.034 + 0.075 * soft(0.09, 0.21, ax) + 0.022 * (1 - soft(0.0, 0.055, ax));
  const front = soft(0.1, 0.5, n.z);
  out.lerp(C.cream, (1 - soft(edge - 0.008, edge + 0.008, p.y)) * front);
};

/** 머리(눈·귀·입·볼은 따로). 머리 기준 좌표. 볼이 옆으로 통통하도록 아래쪽 옆을 조금 부풀린다. */
function buildHead(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, SEG[0], SEG[1]);
  const pos = g.getAttribute("position");
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // 볼 쪽(옆, 가운데보다 조금 아래)을 부풀려 시안의 통통한 볼 윤곽을 낸다.
    const cheek = Math.exp(-((v.y + 0.25) ** 2) / 0.18) * Math.abs(v.x) ** 2;
    v.x *= 1 + 0.06 * cheek;
    v.z *= 1 + 0.02 * cheek;
    pos.setXYZ(i, v.x * HEAD_R[0], v.y * HEAD_R[1], v.z * HEAD_R[2]);
  }
  g.computeVertexNormals();
  return piece(g, headPaint);
}

/** 볼의 복숭아색 동그라미 둘(머리 기준). 투덜거릴 때 이 묶음을 키워 볼이 부푼다. */
function buildCheeks(): THREE.BufferGeometry {
  return join(
    [-1, 1].map((side) => {
      const x = side * 0.158;
      const y = -0.062;
      const { z, normal } = onHead(x, y);
      return piece(new THREE.SphereGeometry(1, 24, 12), C.peach, [
        place([0, 0, 0], [0, 0, 0], [0.042, 0.036, 0.006]),
        place([x + normal.x * 0.004, y + normal.y * 0.004, z + normal.z * 0.004], facing(normal)),
      ]);
    }),
  );
}

/** 코: 작은 둥근 역삼각형(위가 넓고 아래가 좁다). 모서리는 둥글다. */
function buildNose(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 20, 14);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setX(i, x * (0.75 + 0.35 * (y + 1) * 0.5));
  }
  g.computeVertexNormals();
  const { z, normal } = onHead(0, -0.03);
  return piece(g, (_p, nn, out) => mix(out, C.nose, tmp.set("#E59A75"), soft(0.2, 0.9, nn.y) * 0.5), [
    place([0, 0, 0], [0, 0, 0], [0.016, 0.0115, 0.008]),
    place([0, -0.03, z + 0.002], facing(normal)),
  ]);
}

/** 귀 하나(귀 뿌리 기준). 둥근 귀, 안쪽은 복숭아색. 지름 약 0.45h. */
function buildEar(): THREE.BufferGeometry {
  return join([
    ball([0.082, 0.08, 0.036], [0, 0.04, 0], (_p, n, out) => mix(out, C.bodyShade, C.body, soft(-0.6, 0.5, n.z) * 0.7 + 0.3), { segments: [28, 20] }),
    ball([0.052, 0.05, 0.012], [0, 0.036, 0.027], C.peach, { segments: [24, 14] }),
  ]);
}

const EYE_X = 0.093;
const EYE_SIZE = [0.026, 0.034, 0.014] as const;

/** 눈 하나의 자리와 방향(눈 묶음 기준: 눈 높이가 원점). 머리 표면의 법선을 따라 세운다. */
function eyeFrame(side: number, lift = 0): THREE.Matrix4 {
  const { z, normal } = onHead(side * EYE_X, SQ.eyeY);
  // 눈 두께의 반 이상이 머리 속에 묻히도록 겉면보다 조금 안쪽에 둔다.
  return place([side * EYE_X + normal.x * lift, normal.y * lift, z - 0.006 + normal.z * lift], facing(normal));
}

/**
 * 뜬 눈 두 개: 짙은 갈색 세로 타원(세로 0.18h, 가로 0.14h, 간격 0.50h) + 위쪽 흰 반짝임 하나.
 * 흰자·홍채·속눈썹은 없다. 빛을 받지 않는 재질로 그려 밤에도 또렷하다.
 */
function buildEyes(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const frame = eyeFrame(side);
    parts.push(piece(new THREE.SphereGeometry(1, 24, 18), C.eye, [place([0, 0, 0], [0, 0, 0], EYE_SIZE), frame]));
    parts.push(piece(new THREE.SphereGeometry(1, 12, 8), C.shine, [place([0.007, 0.014, 0.012], [0, 0, 0], [0.0085, 0.0085, 0.004]), frame]));
  }
  return join(parts);
}

/** 감은 눈: happy 는 위로 휜 웃는 눈(∩, 신남), 아니면 자는 눈·깜빡임(∪). */
function buildClosedEyes(happy: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const arc = new THREE.TorusGeometry(0.022, 0.0055, 8, 24, Math.PI);
    parts.push(piece(arc, C.eye, [place(happy ? [0, -0.008, 0] : [0, 0.008, 0], [0, 0, happy ? 0 : Math.PI]), eyeFrame(side, 0.008)]));
  }
  return join(parts);
}

/** 눈썹 하나(눈썹 자리 기준). 평소에는 보이지 않고, 투덜거릴 때 안쪽 끝을 내린다. */
function buildBrow(): THREE.BufferGeometry {
  return piece(new THREE.CapsuleGeometry(0.0065, 0.03, 6, 12), C.brow, place([0, 0, 0], [0, 0, Math.PI / 2]));
}

/** 다문 입(ω): 코 아래 작은 곡선 두 개. 입 자리 기준. */
function buildMouthClosed(): THREE.BufferGeometry {
  return join(
    [-1, 1].map((side) =>
      piece(new THREE.TorusGeometry(0.0125, 0.0035, 8, 20, Math.PI), C.eye, place([side * 0.0125, 0.002, 0], [0, 0, Math.PI])),
    ),
  );
}

/**
 * 벌린 입: 머리를 파낸 구멍이 아니라 얼굴 표면에 붙인 납작한 모양(위가 곧고 아래가 둥근 반달). 아래쪽에 혀.
 * 입 자리 기준이며 위쪽 가장자리가 원점이라, 화면 코드가 세로로 늘이면 아래로 벌어진다.
 */
function buildMouthOpen(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.038, 0);
  s.lineTo(0.038, 0);
  s.bezierCurveTo(0.038, -0.042, 0.02, -0.062, 0, -0.062);
  s.bezierCurveTo(-0.02, -0.062, -0.038, -0.042, -0.038, 0);
  const t = new THREE.Shape();
  t.moveTo(-0.023, -0.036);
  t.bezierCurveTo(-0.015, -0.027, 0.015, -0.027, 0.023, -0.036);
  t.bezierCurveTo(0.02, -0.053, 0.01, -0.058, 0, -0.058);
  t.bezierCurveTo(-0.01, -0.058, -0.02, -0.053, -0.023, -0.036);
  const opts = { depth: 0.003, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 2, curveSegments: 16 };
  return join([
    piece(new THREE.ExtrudeGeometry(s, opts), C.mouthIn, place([0, 0, -0.002])),
    piece(new THREE.ExtrudeGeometry(t, opts), C.tongue, place([0, 0, 0.0012])),
  ]);
}

/** 앞발 하나(어깨 기준). 몸 옆에 붙은 짧고 굵은 팔, 끝이 둥글다(손가락 없음). side: 오른쪽 1, 왼쪽 -1. */
function buildArm(side: number): THREE.BufferGeometry {
  return limbBetween([0, 0, 0], [side * 0.022, -0.078, 0.038], 0.027, (_p, n, out) => mix(out, C.body, C.bodyLight, soft(-0.2, 0.8, n.y) * 0.4), { radial: 20 });
}

/** 몸통과 배, 짧은 다리와 둥근 발, 스카프와 배지(함께 움직이므로 한 덩어리). */
function buildTorso(): THREE.BufferGeometry {
  const profile = [
    [0.0, 0.03],
    [0.07, 0.034],
    [0.105, 0.06],
    [0.122, 0.1],
    [0.124, 0.14],
    [0.116, 0.18],
    [0.098, 0.215],
    [0.07, 0.24],
    [0.0, 0.252],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const torsoPaint: Paint = (p, n, out) => {
    mix(out, C.body, C.bodyShade, soft(0.1, -0.8, n.y) * 0.25);
    // 배: 앞쪽 가운데의 크림색 타원.
    const belly = soft(0.25, 0.65, n.z) * (1 - soft(0.05, 0.075, Math.hypot(p.x * 0.95, (p.y - 0.115) * 0.85)));
    out.lerp(C.cream, belly);
  };
  const parts: THREE.BufferGeometry[] = [piece(new THREE.LatheGeometry(profile, 40), torsoPaint, place([0, 0, 0.004], [0, 0, 0], [1, 1, 0.86]))];
  for (const side of [-1, 1]) {
    // 짧은 다리와 둥근 발(발가락 없음). 발바닥이 땅(y=0)에 닿는다.
    parts.push(ball([0.046, 0.032, 0.058], [side * 0.062, 0.032, 0.03], (_p, n, out) => mix(out, C.body, C.bodyShade, soft(0, -0.9, n.y) * 0.4), { segments: [28, 18] }));
  }
  // 스카프: 목둘레의 고리, 양 끝은 잎처럼 둥글게 옆으로 퍼진다.
  const scarfPaint: Paint = (_p, n, out) => mix(out, C.scarfShade, C.scarf, 0.55 + n.y * 0.3 + Math.max(0, n.z) * 0.2);
  parts.push(piece(new THREE.TorusGeometry(0.104, 0.028, 16, 40), scarfPaint, place([0, 0.215, 0.006], [Math.PI / 2 + 0.08, 0, 0], [1, 0.86, 1])));
  for (const side of [-1, 1]) {
    parts.push(ball([0.054, 0.03, 0.014], [side * 0.1, 0.198, 0.088], scarfPaint, { rotation: [0.25, side * 0.55, side * -0.45], segments: [24, 14] }));
  }
  // 배지: 금색 둥근 원판(무광) + 그 안의 밤(위가 뾰족하고 아래가 넓다, 아래쪽 밝은 띠). 도토리 모자 모양이 아니다.
  parts.push(
    piece(new THREE.CylinderGeometry(0.031, 0.031, 0.012, 36), (_p, n, out) => mix(out, C.badgeShade, C.badge, 0.6 + Math.max(0, n.z) * 0.4), [
      place([0, 0, 0], [Math.PI / 2, 0, 0]),
      place([0, 0.2, 0.128], [-0.18, 0, 0]),
    ]),
  );
  const nut = new THREE.LatheGeometry(
    [
      [0, -0.017],
      [0.012, -0.016],
      [0.018, -0.008],
      [0.018, 0.0],
      [0.013, 0.009],
      [0.006, 0.016],
      [0, 0.021],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    20,
  );
  parts.push(
    piece(nut, (p, _n, out) => {
      out.copy(C.chestnut);
      out.lerp(C.chestnutBand, soft(0.191, 0.187, p.y));
    }, [place([0, 0, 0], [0, 0, 0], [0.8, 0.8, 0.36]), place([0, 0.199, 0.136], [-0.18, 0, 0])]),
  );
  return join(parts);
}

/** 날개막(양쪽). 다가올 때 미끄러져 날아오는 동안만 펴진다(예전 움직임 그대로). 등 쪽은 몸 색, 배 쪽은 크림색. */
function buildMembrane(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const s = new THREE.Shape();
    s.moveTo(side * 0.1, 0.2);
    s.quadraticCurveTo(side * 0.19, 0.24, side * 0.27, 0.22);
    s.quadraticCurveTo(side * 0.235, 0.12, side * 0.26, 0.03);
    s.quadraticCurveTo(side * 0.16, 0.02, side * 0.09, 0.05);
    s.lineTo(side * 0.1, 0.2);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 12 });
    parts.push(piece(g, (_p, n, out) => (n.z > 0.5 ? out.copy(C.cream) : out.copy(C.body)), place([0, 0, -0.008])));
  }
  return join(parts);
}

/** 꼬리의 칠: 꼬리 색, 몸 쪽(안쪽)을 보는 면의 가운데에 한 톤 밝은 결 한 줄. */
const tailPaint: Paint = (p, n, out) => {
  mix(out, C.tail, C.bodyShade, soft(0.2, -0.8, n.y) * 0.2);
  const inner = soft(0.15, 0.55, n.z);
  out.lerp(C.tailLight, inner * (1 - soft(0.012, 0.026, Math.abs(p.x))));
};

/** 꼬리 아래 마디: 등 뒤에서 위로 솟는 큰 덩어리. 꼬리 뿌리 기준. */
// 화면 코드가 쉬는 동안 꼬리 뿌리를 −0.1, 위 마디를 −0.45 만큼 뒤로 눕힌다(TAIL_SIT, 깨어 있을 때의 끝 각도).
// 그 자세에서 꼬리가 등에 붙어 거의 세로로 서도록, 모양을 그만큼 앞으로 세워 둔다.
function buildTailBase(): THREE.BufferGeometry {
  return join([ball([0.094, 0.15, 0.078], [0, 0.11, 0.0], tailPaint, { rotation: [0.12, 0, 0], segments: SEG })]);
}

/** 꼬리 위 마디: 머리 높이까지 올라가 끝이 뒤쪽(바깥)으로 말린다. 아래 마디 끝 기준. */
function buildTailTip(): THREE.BufferGeometry {
  return join([
    piece(new THREE.SphereGeometry(1, SEG[0], SEG[1]), tailPaint, [place([0, 0, 0], [0, 0, 0], [0.104, 0.12, 0.09]), place([0, 0.07, 0.035], [0.5, 0, 0])]),
    piece(new THREE.SphereGeometry(1, 32, 24), tailPaint, [place([0, 0, 0], [0, 0, 0], [0.078, 0.066, 0.072]), place([0, 0.17, -0.03], [1.2, 0, 0])]),
  ]);
}

export interface SquirrelGeometries {
  torso: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  cheeks: THREE.BufferGeometry;
  nose: THREE.BufferGeometry;
  ear: THREE.BufferGeometry;
  eyes: THREE.BufferGeometry;
  eyesHappy: THREE.BufferGeometry;
  eyesShut: THREE.BufferGeometry;
  brow: THREE.BufferGeometry;
  mouthClosed: THREE.BufferGeometry;
  mouthOpen: THREE.BufferGeometry;
  armL: THREE.BufferGeometry;
  armR: THREE.BufferGeometry;
  membrane: THREE.BufferGeometry;
  tailBase: THREE.BufferGeometry;
  tailTip: THREE.BufferGeometry;
}

export interface SquirrelMaterials {
  /** 몸: 꼭짓점 색을 쓰는 무광 재질. 야경에서 얼굴이 뭉개지지 않도록 아주 약한 자체 밝기를 더한다. */
  fur: THREE.MeshStandardMaterial;
  /** 눈·입: 몸과 같은 무광 재질. 빛을 받지 않는 재질이면 야경에서 눈이 얼굴보다 밝게 떠 보여(2026-12-03 확인) 몸과 함께 어두워지게 했다. */
  eye: THREE.MeshStandardMaterial;
}

let geometries: SquirrelGeometries | null = null;
let materials: SquirrelMaterials | null = null;

/**
 * 모양은 한 번만 만들어 모든 공간이 함께 쓴다(공간마다 한 마리뿐이고, 공간을 옮겨도 같은 모양이다).
 * 그래서 공간을 떠날 때 정리하지 않는다.
 */
export function squirrelGeometries(): SquirrelGeometries {
  if (!geometries) {
    geometries = {
      torso: buildTorso(),
      head: buildHead(),
      cheeks: buildCheeks(),
      nose: buildNose(),
      ear: buildEar(),
      eyes: buildEyes(),
      eyesHappy: buildClosedEyes(true),
      eyesShut: buildClosedEyes(false),
      brow: buildBrow(),
      mouthClosed: buildMouthClosed(),
      mouthOpen: buildMouthOpen(),
      armL: buildArm(-1),
      armR: buildArm(1),
      membrane: buildMembrane(),
      tailBase: buildTailBase(),
      tailTip: buildTailTip(),
    };
  }
  return geometries;
}

export function squirrelMaterials(): SquirrelMaterials {
  if (!materials) {
    materials = {
      fur: new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.92, metalness: 0, emissive: "#3A2416", emissiveIntensity: 0.18 }),
      eye: new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.92, metalness: 0, emissive: "#3A2416", emissiveIntensity: 0.12 }),
    };
  }
  return materials;
}

/**
 * 머리 위 표정 표시(카메라를 향하는 2D 그림). 신남: 노란 선 셋, 투덜: 분홍 화남 표시, 든든: 노란 별.
 * 글자 없이 도형만 그린다. 한 번만 만들어 함께 쓴다.
 */
export type SquirrelMark = "excited" | "grumpy" | "proud";
let marks: Record<SquirrelMark, THREE.CanvasTexture> | null = null;
export function squirrelMarks(): Record<SquirrelMark, THREE.CanvasTexture> | null {
  if (marks) return marks;
  if (typeof document === "undefined") return null;
  const draw = (paint: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    if (!g) return new THREE.CanvasTexture(c);
    g.lineCap = "round";
    g.lineJoin = "round";
    paint(g);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  marks = {
    excited: draw((g) => {
      g.strokeStyle = "#F2B640";
      g.lineWidth = 14;
      for (const [x1, y1, x2, y2] of [
        [30, 70, 14, 52],
        [62, 50, 60, 22],
        [94, 70, 112, 52],
      ]) {
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.stroke();
      }
    }),
    grumpy: draw((g) => {
      // 만화의 화남 표시: 네 귀퉁이가 바깥으로 휜 짧은 곡선 넷.
      g.strokeStyle = "#E9738A";
      g.lineWidth = 13;
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        g.beginPath();
        g.moveTo(64 + sx * 12, 64 + sy * 40);
        g.quadraticCurveTo(64 + sx * 14, 64 + sy * 14, 64 + sx * 40, 64 + sy * 12);
        g.stroke();
      }
    }),
    proud: draw((g) => {
      g.fillStyle = "#F5C24A";
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 50 : 22;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const x = 64 + Math.cos(a) * r;
        const y = 66 + Math.sin(a) * r;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
      g.strokeStyle = "#F5C24A";
      g.lineWidth = 10;
      g.stroke();
      g.fill();
    }),
  };
  return marks;
}

/** 벤치·돌탑 곁의 간식 부스러기를 한 덩어리로(예전에는 알갱이마다 그리기 호출이 하나씩이었다). */
export function crumbGeometry(crumbs: readonly { x: number; y: number; z: number; size: number }[]): THREE.BufferGeometry | null {
  if (crumbs.length === 0) return null;
  const base = new THREE.Color("#DDB872");
  const dark = new THREE.Color("#B98F52");
  return join(
    crumbs.map((c, i) =>
      piece(new THREE.IcosahedronGeometry(1, 0), mix(tmp, base, dark, (i % 3) * 0.3).clone(), place([c.x, c.y, c.z], [i * 0.7, i * 1.3, 0], [c.size, c.size * 0.6, c.size])),
    ),
  );
}
