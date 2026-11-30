import * as THREE from "three";
import { ball, join, limbBetween, mix, piece, place, soft, type Paint } from "./geo";

/**
 * 18차 디자인 보완: 남산골 밤주먹(날다람쥐)의 모양. 모델 파일 없이 기본 도형을 깎고 붙여 만든다.
 *
 * 디자인의 뼈대(특정 캐릭터를 본뜨지 않은 산넘어산의 자체 디자인):
 * - 크고 둥근 머리, 볼의 솜털, 까맣고 촉촉한 큰 눈과 눈의 반짝임, 작은 코, 안쪽이 분홍인 둥근 귀.
 * - 크림색 배, 앞발은 늘 작은 주먹(밤주먹). 날 때만 앞뒤 다리 사이의 날개막이 펴진다.
 * - 납작하고 넓은 꼬리: 털 뭉치를 겹겹이 엮어 두 마디로 나눴다(마디마다 따로 흔들린다).
 * - 남산의 수호자를 나타내는 단 하나의 소품: 산넘어산 초록(#345443)의 작은 목수건과, 그 매듭에 단 밤 모양 배지.
 *   "밤주먹"의 밤(栗)을 배지로 옮겼다. 글자나 로고는 넣지 않는다.
 *
 * 좌표: 몸(body) 기준. 발밑이 원점, 앞이 +z, 위가 +y. 크기는 예전 모델과 같은 틀(키 약 0.6, 공간에서 SIZE 배)이다.
 * 머리·귀·눈·입·앞발·꼬리처럼 따로 움직이는 부분은 각자의 기준점(아래 상수)에서 만든다.
 */

export const SQ = {
  /** 머리의 중심(몸 기준). 머리 묶음이 이 자리를 축으로 돈다(끄덕임, 고개 돌리기). */
  head: [0, 0.435, 0.03] as const,
  /** 눈 묶음의 높이(머리 기준). 눈을 감을 때 이 높이를 축으로 납작해진다. */
  eyeY: 0.006,
  /** 귀의 뿌리(머리 기준, 오른쪽). 왼쪽은 x 를 뒤집는다. */
  ear: [0.09, 0.112, -0.025] as const,
  /** 눈썹의 자리(머리 기준, 오른쪽). */
  brow: [0.064, 0.064, 0.12] as const,
  /** 입의 자리(머리 기준). */
  mouth: [0, -0.072, 0.142] as const,
  /** 앞발의 어깨(몸 기준, 오른쪽). */
  shoulder: [0.084, 0.292, 0.048] as const,
  /** 꼬리의 뿌리(몸 기준)와 첫 마디의 길이. */
  tail: [0, 0.085, -0.095] as const,
  tailBase: 0.19,
};

const C = {
  fur: new THREE.Color("#8E6A4C"),
  furLight: new THREE.Color("#B48E6B"),
  furDark: new THREE.Color("#5F4535"),
  cream: new THREE.Color("#F4EAD5"),
  cheek: new THREE.Color("#F8EFDE"),
  pink: new THREE.Color("#E3A395"),
  nose: new THREE.Color("#6A3D35"),
  noseShine: new THREE.Color("#A86C5F"),
  eye: new THREE.Color("#15110F"),
  eyeRim: new THREE.Color("#433026"),
  shine: new THREE.Color("#FFFFFF"),
  mouth: new THREE.Color("#3D231F"),
  tongue: new THREE.Color("#C96F66"),
  paw: new THREE.Color("#AD896A"),
  pawLight: new THREE.Color("#C9A88A"),
  scarf: new THREE.Color("#345443"),
  scarfDark: new THREE.Color("#243B2F"),
  chestnut: new THREE.Color("#7A4426"),
  chestnutShine: new THREE.Color("#B4794A"),
  chestnutCap: new THREE.Color("#E8D5A9"),
  membraneBelly: new THREE.Color("#E9DCC4"),
};

const tmp = new THREE.Color();
/** 목수건을 한쪽으로 돌려 맨 각도(라디안). 매듭과 밤 배지가 가슴 가운데에서 살짝 비켜 있다. */
const SCARF_TURN = 0.38;

/** 몸통의 털: 아래로 갈수록 밝고, 등줄기는 진하며, 앞쪽 가운데에 크림색 배가 부드럽게 번진다. */
const torsoPaint: Paint = (p, n, out) => {
  mix(out, C.fur, C.furLight, (1 - p.y / 0.35) * 0.4);
  if (n.z < -0.4) out.lerp(C.furDark, (-n.z - 0.4) * 0.55);
  const belly = soft(0.2, 0.62, n.z) * soft(0.04, 0.1, p.y) * (1 - soft(0.27, 0.33, p.y));
  out.lerp(C.cream, belly);
};

/** 머리의 털: 위는 조금 밝고, 눈가는 진하게(큰 눈이 더 커 보이도록), 얼굴 아래 앞쪽은 볼과 같은 크림색. */
const headPaint: Paint = (p, n, out) => {
  mix(out, C.fur, C.furLight, Math.max(0, n.y) * 0.25);
  for (const side of [-1, 1]) {
    const d = Math.hypot(p.x - side * 0.066, p.y - SQ.eyeY, (p.z - 0.128) * 0.8);
    out.lerp(C.furDark, (1 - soft(0.046, 0.07, d)) * 0.75);
  }
  const face = soft(0.1, 0.55, n.z) * soft(0.0, -0.06, p.y);
  out.lerp(C.cheek, face);
  if (n.z < -0.5) out.lerp(C.furDark, (-n.z - 0.5) * 0.35);
};

const furSoft: Paint = (p, n, out) => {
  mix(out, C.fur, C.furLight, (1 - n.y) * 0.25);
};

/** 머리(눈·귀·입은 따로). 머리 기준 좌표. */
function buildHead(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(ball([0.1605, 0.1425, 0.1455], [0, 0, 0], headPaint, { segments: [30, 22] }));
  // 볼의 솜털: 얼굴 양옆으로 볼록하게. 볼 끝에 작은 털 뭉치를 아래·바깥으로 뻗어 둥근 얼굴에 솜털 윤곽을 준다.
  for (const side of [-1, 1]) {
    parts.push(ball([0.058, 0.048, 0.045], [side * 0.088, -0.052, 0.075], C.cheek, { segments: [14, 10] }));
    for (const [x, y, z, turn, r, h] of [
      [0.142, -0.056, 0.045, 1.85, 0.02, 0.042],
      [0.148, -0.034, 0.03, 1.45, 0.016, 0.036],
    ] as const) {
      parts.push(piece(new THREE.ConeGeometry(r, h, 6), C.cheek, place([side * x, y, z], [0, 0, -side * turn])));
    }
  }
  // 주둥이와 코. 코는 위쪽을 밝게 칠해 촉촉해 보이게 한다.
  parts.push(ball([0.0744, 0.0508, 0.0484], [0, -0.048, 0.1], C.cheek, { segments: [18, 12] }));
  parts.push(
    ball([0.023, 0.0162, 0.0145], [0, -0.022, 0.148], (_p, n, out) => mix(out, C.nose, C.noseShine, soft(0.3, 0.9, n.y)), { segments: [12, 8] }),
  );
  // 정수리의 작은 털 세 가닥(장난스러운 고인물의 삐침 머리).
  for (const [x, tilt, lean, h] of [
    [0, -0.4, 0, 0.05],
    [-0.022, -0.55, 0.35, 0.04],
    [0.022, -0.55, -0.35, 0.04],
  ] as const) {
    parts.push(piece(new THREE.ConeGeometry(0.016, h, 6), C.fur, place([x, 0.138, -0.004], [tilt, 0, lean])));
  }
  return join(parts);
}

/** 수염: 주둥이 양옆으로 세 가닥씩. 선 하나로 그린다(그리기 호출 하나). */
function buildWhiskers(): THREE.BufferGeometry {
  const pts: number[] = [];
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      pts.push(side * 0.055, -0.05 - k * 0.006, 0.128, side * (0.16 - k * 0.012), -0.028 - k * 0.022, 0.15 - k * 0.012);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  return g;
}

/** 귀 하나(귀 뿌리 기준). 겉은 털, 안쪽은 분홍. */
function buildEar(): THREE.BufferGeometry {
  return join([
    ball([0.039, 0.054, 0.017], [0, 0.042, 0], (_p, n, out) => mix(out, C.furDark, C.fur, soft(-0.6, 0.6, n.z)), { segments: [14, 10] }),
    ball([0.026, 0.038, 0.008], [0, 0.04, 0.011], C.pink, { segments: [12, 8] }),
  ]);
}

const EYE_TURN = 0.42;
const EYE_X = 0.066;
const EYE_Z = 0.126;

function eyeFrame(side: number, z = EYE_Z): THREE.Matrix4 {
  return place([side * EYE_X, 0, z], [0, side * EYE_TURN, 0]);
}

/**
 * 뜬 눈 두 개(눈 묶음 기준: 눈 높이가 원점). 빛을 받지 않는 재질로 그려 언제나 까맣고 또렷하다.
 * 아래쪽은 살짝 밤색으로 번지고, 왼쪽 위에 큰 반짝임, 오른쪽 아래에 작은 반짝임이 있다(두 눈이 같은 쪽에서 빛을 받는다).
 */
function buildEyes(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const frame = eyeFrame(side);
    parts.push(
      piece(new THREE.SphereGeometry(1, 18, 14), (p, _n, out) => mix(out, C.eye, C.eyeRim, soft(-0.005, -0.04, p.y) * 0.85), [
        place([0, 0, 0], [0, 0, 0], [0.0396, 0.0462, 0.022]),
        frame,
      ]),
    );
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), C.shine, [place([-0.012, 0.017, 0.0195], [0, 0, 0], [0.0115, 0.0115, 0.005]), frame]));
    parts.push(piece(new THREE.SphereGeometry(1, 8, 6), C.shine, [place([0.0135, -0.014, 0.0185], [0, 0, 0], [0.0058, 0.0058, 0.003]), frame]));
  }
  return join(parts);
}

/** 감은 눈: happy 는 웃는 눈(∩), 아니면 자는 눈·깜빡임(∪). */
function buildClosedEyes(happy: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const arc = new THREE.TorusGeometry(0.029, 0.0062, 6, 18, Math.PI);
    parts.push(piece(arc, C.eye, [place(happy ? [0, -0.011, 0] : [0, 0.011, 0], [0, 0, happy ? 0 : Math.PI]), eyeFrame(side, 0.134)]));
  }
  return join(parts);
}

/** 눈썹 하나(눈썹 자리 기준). 평소에는 보이지 않고, 숲을 지키는 이야기를 할 때 안쪽 끝을 내려 단호해진다. */
function buildBrow(): THREE.BufferGeometry {
  return piece(new THREE.CapsuleGeometry(0.0085, 0.03, 4, 8), C.furDark, place([0, 0, 0], [0, 0, Math.PI / 2]));
}

/** 입(입 자리 기준). 위아래로 늘이면 벌어진다. 아래쪽은 혀의 분홍. */
function buildMouth(): THREE.BufferGeometry {
  return ball([0.021, 0.018, 0.008], [0, 0, 0], (p, _n, out) => mix(out, C.mouth, C.tongue, soft(-0.002, -0.012, p.y)), { segments: [14, 10] });
}

/** 앞발 하나(어깨 기준). 쉴 때는 가슴 앞에 모은 작은 주먹이다. side: 오른쪽 1, 왼쪽 -1. */
function buildArm(side: number): THREE.BufferGeometry {
  const d = new THREE.Vector3(-side * 0.3, -0.7, 0.62).normalize();
  const elbow = d.clone().multiplyScalar(0.07);
  const fist = d.clone().multiplyScalar(0.105);
  const parts = [
    limbBetween([0, 0, 0], [elbow.x, elbow.y, elbow.z], 0.025, furSoft, { radial: 10 }),
    // 주먹: 동그란 손에 손가락 마디 셋과 엄지 하나를 얹어 "쥔 손"으로 읽히게 한다.
    ball([0.034, 0.031, 0.032], [fist.x, fist.y, fist.z], (_p, n, out) => mix(out, C.paw, C.pawLight, soft(0, 0.8, n.y) * 0.5), { segments: [14, 10] }),
  ];
  for (let k = -1; k <= 1; k++) {
    parts.push(ball(0.0105, [fist.x + k * 0.0135, fist.y + 0.016 - Math.abs(k) * 0.003, fist.z + 0.02], C.pawLight, { segments: [8, 6] }));
  }
  parts.push(ball([0.012, 0.01, 0.014], [fist.x - side * 0.024, fist.y + 0.004, fist.z + 0.014], C.pawLight, { segments: [8, 6] }));
  return join(parts);
}

/** 몸통, 뒷다리, 발, 목수건과 밤 배지(함께 움직이므로 한 덩어리). */
function buildTorso(): THREE.BufferGeometry {
  const profile = [
    [0.0, 0.035],
    [0.07, 0.04],
    [0.11, 0.07],
    [0.128, 0.115],
    [0.13, 0.16],
    [0.122, 0.2],
    [0.105, 0.245],
    [0.085, 0.285],
    [0.062, 0.32],
    [0.035, 0.345],
    [0.0, 0.352],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const parts: THREE.BufferGeometry[] = [piece(new THREE.LatheGeometry(profile, 26), torsoPaint, place([0, 0, 0.004], [0, 0, 0], [1, 1, 0.9]))];
  for (const side of [-1, 1]) {
    // 통통한 허벅지와 큰 뒷발. 발끝에는 작은 발가락 셋.
    parts.push(ball([0.058, 0.072, 0.074], [side * 0.083, 0.083, -0.01], (p, n, out) => mix(out, C.fur, C.furLight, soft(0.2, -0.8, n.y) * 0.6), { segments: [14, 10] }));
    parts.push(ball([0.034, 0.019, 0.066], [side * 0.074, 0.017, 0.058], C.furLight, { rotation: [0, side * 0.18, 0], segments: [14, 8] }));
    for (let k = -1; k <= 1; k++) {
      parts.push(ball(0.0125, [side * 0.074 + k * 0.016 + side * 0.02, 0.013, 0.118 - Math.abs(k) * 0.006], C.pawLight, { segments: [8, 6] }));
    }
  }
  // 목수건: 목둘레의 고리와 가슴 앞에 늘어진 세모 자락. 장난스러운 고인물답게 한쪽으로 살짝 돌려 맸다(SCARF_TURN).
  // 위는 밝고 아래·안쪽은 그늘진다.
  const scarfPaint: Paint = (_p, n, out) => mix(out, C.scarfDark, C.scarf, 0.45 + n.y * 0.35 + Math.max(0, n.z) * 0.25);
  const turn = place([0, 0, 0], [0, SCARF_TURN, 0]);
  parts.push(piece(new THREE.TorusGeometry(0.08, 0.025, 10, 28), scarfPaint, [place([0, 0.305, 0.008], [Math.PI / 2 + 0.14, 0, 0], [1.06, 0.95, 1]), turn]));
  const flap = new THREE.Shape();
  flap.moveTo(-0.066, 0);
  flap.lineTo(0.066, 0);
  flap.quadraticCurveTo(0.032, -0.048, 0.007, -0.08);
  flap.quadraticCurveTo(0, -0.088, -0.007, -0.08);
  flap.quadraticCurveTo(-0.032, -0.048, -0.066, 0);
  const flapGeo = new THREE.ExtrudeGeometry(flap, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 6 });
  parts.push(piece(flapGeo, scarfPaint, [place([0, 0.312, 0.07], [-0.4, 0, 0]), turn]));
  // 밤 배지: 매듭 자리에 단 작은 밤 한 톨. 아래는 밝은 밤 밑동, 위는 윤기 나는 껍질, 끝은 살짝 뾰족하다.
  const chestnut = new THREE.LatheGeometry(
    [
      [0, -0.026],
      [0.017, -0.023],
      [0.027, -0.012],
      [0.029, 0.0],
      [0.025, 0.012],
      [0.015, 0.023],
      [0.005, 0.03],
      [0, 0.034],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    16,
  );
  parts.push(
    piece(
      chestnut,
      (p, n, out) => {
        mix(out, C.chestnut, C.chestnutShine, soft(0.2, 0.9, n.y * 0.6 - n.x * 0.5) * 0.9);
        // 배지는 y 0.3 에 달려 있다: 그보다 1cm 남짓 아래부터가 밝은 밑동이다.
        out.lerp(C.chestnutCap, soft(0.293, 0.284, p.y) * 0.95);
      },
      [place([0, 0.3, 0.1], [-0.3, 0, 0], [1.1, 1.1, 0.66]), turn],
    ),
  );
  return join(parts);
}

/** 날개막(양쪽). 앞발 끝에서 뒷발목까지 이어진 부드러운 막. 배 쪽은 크림색, 등 쪽은 털빛, 가장자리는 진한 띠. */
function buildMembrane(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const s = new THREE.Shape();
    s.moveTo(side * 0.07, 0.31);
    s.quadraticCurveTo(side * 0.17, 0.36, side * 0.29, 0.36);
    s.quadraticCurveTo(side * 0.235, 0.2, side * 0.275, 0.035);
    s.quadraticCurveTo(side * 0.16, 0.02, side * 0.07, 0.06);
    s.lineTo(side * 0.07, 0.31);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 10 });
    parts.push(
      piece(
        g,
        (p, n, out) => {
          if (n.z > 0.5) out.copy(C.membraneBelly);
          else if (n.z < -0.5) out.copy(C.fur);
          else out.copy(C.furDark);
          // 가장자리 가까이는 진한 띠(날다람쥐의 옆구리 줄무늬), 몸 쪽은 털빛으로 이어진다.
          const rim = soft(0.22, 0.28, Math.abs(p.x)) + soft(0.335, 0.36, p.y) * 0.6 + soft(0.055, 0.035, p.y) * 0.6;
          out.lerp(C.furDark, Math.min(0.8, rim * 0.7));
          out.lerp(C.fur, soft(0.11, 0.075, Math.abs(p.x)));
        },
        place([0, 0, -0.008]),
      ),
    );
  }
  return join(parts);
}

/**
 * 꼬리털 한 마디. 날다람쥐의 꼬리는 깃털처럼 납작하고 넓다: 매끈한 방추형을 납작하게 눌러 몸을 만들고,
 * 양쪽 가장자리에 위로 비스듬히 뻗은 작은 털 뭉치(술)를 촘촘히 겹쳐 보송한 윤곽을 낸다.
 * profile: [반지름, 높이] 목록(아래에서 위로). 마디끼리는 둥근 끝이 겹쳐 이음매가 보이지 않는다.
 */
function buildTailSegment(profile: readonly (readonly [number, number])[], fringe: readonly (readonly [number, number])[]): THREE.BufferGeometry {
  const z = -0.045;
  const flat = 0.34;
  const top = profile[profile.length - 1][1];
  const paint: Paint = (p, n, out) => {
    // 가장자리로 갈수록 밝은 털끝, 가운데는 진한 줄기. 몸 쪽을 보는 면(배 쪽)은 조금 밝고, 바깥 면은 조금 진하다.
    const edge = soft(0.015, 0.1, Math.abs(p.x));
    mix(out, C.furDark, C.fur, 0.45 + edge * 0.55);
    out.lerp(C.furLight, soft(0.06, 0.12, Math.abs(p.x)) * 0.7);
    if (n.z > 0.3) out.lerp(C.cream, (n.z - 0.3) * 0.3);
    else if (n.z < -0.3) out.lerp(C.furDark, (-n.z - 0.3) * 0.18);
    out.lerp(C.furLight, soft(top * 0.7, top, p.y) * 0.25);
  };
  const lathe = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    20,
  );
  const parts = [piece(lathe, paint, place([0, 0, z], [0, 0, 0], [1, 1, flat]))];
  // 가장자리의 털 술: [높이, 바깥쪽 거리]. 아래에서 위로 갈수록 위를 향해 눕는다.
  fringe.forEach(([y, x], k) => {
    for (const side of [-1, 1]) {
      parts.push(
        ball([0.034, 0.016, 0.018], [side * x, y, z - 0.002], paint, {
          rotation: [0, 0, side * (0.75 + k * 0.05)],
          segments: [10, 6],
        }),
      );
    }
  });
  return join(parts);
}

export interface SquirrelGeometries {
  torso: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  whiskers: THREE.BufferGeometry;
  ear: THREE.BufferGeometry;
  eyes: THREE.BufferGeometry;
  eyesHappy: THREE.BufferGeometry;
  eyesShut: THREE.BufferGeometry;
  brow: THREE.BufferGeometry;
  mouth: THREE.BufferGeometry;
  armL: THREE.BufferGeometry;
  armR: THREE.BufferGeometry;
  membrane: THREE.BufferGeometry;
  tailBase: THREE.BufferGeometry;
  tailTip: THREE.BufferGeometry;
}

export interface SquirrelMaterials {
  /** 털: 꼭짓점 색을 쓰는 빛 받는 재질(부드러운 명암). */
  fur: THREE.MeshLambertMaterial;
  /** 눈: 빛을 받지 않아 언제나 까맣고 반짝임이 또렷하다. */
  eye: THREE.MeshBasicMaterial;
  whisker: THREE.LineBasicMaterial;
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
      whiskers: buildWhiskers(),
      ear: buildEar(),
      eyes: buildEyes(),
      eyesHappy: buildClosedEyes(true),
      eyesShut: buildClosedEyes(false),
      brow: buildBrow(),
      mouth: buildMouth(),
      armL: buildArm(-1),
      armR: buildArm(1),
      membrane: buildMembrane(),
      tailBase: buildTailSegment(
        [
          [0, -0.012],
          [0.035, 0.0],
          [0.066, 0.05],
          [0.094, 0.11],
          [0.11, 0.17],
          [0.102, 0.205],
          [0.06, 0.228],
          [0, 0.235],
        ],
        [
          [0.06, 0.072],
          [0.1, 0.094],
          [0.14, 0.108],
          [0.18, 0.114],
        ],
      ),
      tailTip: buildTailSegment(
        [
          [0, -0.04],
          [0.072, -0.025],
          [0.108, 0.02],
          [0.112, 0.07],
          [0.096, 0.12],
          [0.062, 0.16],
          [0.025, 0.185],
          [0, 0.192],
        ],
        [
          [0.03, 0.112],
          [0.075, 0.112],
          [0.12, 0.096],
          [0.155, 0.066],
        ],
      ),
    };
  }
  return geometries;
}

export function squirrelMaterials(): SquirrelMaterials {
  if (!materials) {
    materials = {
      fur: new THREE.MeshLambertMaterial({ color: "#ffffff", vertexColors: true }),
      eye: new THREE.MeshBasicMaterial({ color: "#ffffff", vertexColors: true }),
      whisker: new THREE.LineBasicMaterial({ color: "#3A2E28", transparent: true, opacity: 0.55 }),
    };
  }
  return materials;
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
