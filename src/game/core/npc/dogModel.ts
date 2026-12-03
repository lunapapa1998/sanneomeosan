import * as THREE from "three";
import { ball, join, limbBetween, mix, piece, place, soft, type Paint } from "./geo";

/**
 * 안내견(골든리트리버)의 모양. 모델 파일 없이 기본 도형을 늘이고 겹쳐 만든다.
 *
 * 2026-12-03 캐릭터 리디자인(기획자 지시서, 기준 그림 docs/character-ref/ref_01, 측정표 docs/CHARACTER_REDESIGN.md 4절):
 * - 몸통만큼 큰 둥근 머리, 짧은 주둥이와 큰 짙은 갈색 코, 머리 옆에서 턱 아래까지 늘어지는 귀(끝이 둥근 덩어리 셋).
 * - 가슴 털과 꼬리는 둥근 덩어리를 겹쳐 풍성하게. 짧고 굵은 다리, 발톱·발가락 없음.
 * - 조끼: 초록 등판 + 두꺼운 크림 테두리, 옆면 패치(크림 테두리·초록 바탕·크림 발바닥 무늬), 갈색 가슴 끈과 베이지 사각 버클(무광).
 * - 손잡이(시안에 없음, 지시서로 추가): 조끼 등판에서 솟아 뒤로 기운 단단한 U자. 몸과 조끼를 뚫지 않는다.
 * - 앉은 자세는 만들지 않는다(기획자 결정 2026-12-03). 걷기와 서 있기만, 비율은 시안의 앉은 모습에서 옮긴 가정이다.
 * - 무광 재질. 동반자이므로 장식·글자를 달지 않는다.
 *
 * 좌표: 발밑이 원점, 앞이 +z, 위가 +y. 머리 꼭대기 약 0.88, 등 높이 약 0.63, 몸길이 약 0.9(예전과 같은 틀).
 */

export const DOG = {
  head: [0, 0.68, 0.27] as const,
  ear: [0.15, 0.07, -0.01] as const,
  tail: [0, 0.5, -0.27] as const,
  tailBase: 0.13,
  /** 다리 뿌리: 앞다리 둘, 뒷다리 둘(오른쪽 +x 먼저). 예전 다리 순서(0, 1 앞 / 2, 3 뒤)를 그대로 따른다. */
  legs: [
    [0.098, 0.3, 0.14],
    [-0.098, 0.3, 0.14],
    [0.1, 0.3, -0.2],
    [-0.1, 0.3, -0.2],
  ] as const,
  /** 앞다리·뒷다리의 무릎(아래 마디의 뿌리, 다리 뿌리 기준). */
  frontKnee: [0, -0.14, 0.0] as const,
  rearKnee: [0, -0.14, -0.01] as const,
  /** 쉬는 얼굴의 입(머리 기준). */
  mouth: [0, -0.095, 0.205] as const,
};

/** 시안에서 뽑은 색(기획자 지시서). 몸은 시안의 금빛을 귀(#F6BC78)와 털(#FCCE90) 사이로 맞췄다. */
const C = {
  coat: new THREE.Color("#F9C887"),
  fluff: new THREE.Color("#FCCE90"),
  ear: new THREE.Color("#F6BC78"),
  shade: new THREE.Color("#E3AE6C"),
  nose: new THREE.Color("#63432F"),
  noseLight: new THREE.Color("#7E5A43"),
  eye: new THREE.Color("#63432F"),
  shine: new THREE.Color("#FFF8EE"),
  vest: new THREE.Color("#788765"),
  vestShade: new THREE.Color("#66744F"),
  cream: new THREE.Color("#FADFBF"),
  strap: new THREE.Color("#8F6B51"),
  buckle: new THREE.Color("#D9C3A0"),
  mouthIn: new THREE.Color("#A96449"),
  tongue: new THREE.Color("#F19E7A"),
};

const SEG: readonly [number, number] = [36, 26];

/** 털: 아래쪽과 뒤쪽은 조금 그늘지고, 가슴 앞은 밝은 털빛. */
const coatPaint: Paint = (p, n, out) => {
  mix(out, C.coat, C.shade, soft(0.1, -0.9, n.y) * 0.35);
  out.lerp(C.fluff, soft(0.4, 0.9, n.z) * 0.5);
};
const fluffPaint: Paint = (_p, n, out) => mix(out, C.fluff, C.coat, soft(0.2, -0.8, n.y) * 0.4);

/** 몸통·가슴 털·조끼·가슴 끈·버클·손잡이(함께 움직이므로 한 덩어리). */
function buildBody(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    // 몸통: 둥근 캡슐(앞뒤로 누운). 엉덩이는 둥글게.
    piece(new THREE.CapsuleGeometry(0.168, 0.28, 12, 32), coatPaint, place([0, 0.43, -0.02], [Math.PI / 2, 0, 0], [1, 1, 0.95])),
    ball([0.16, 0.15, 0.13], [0, 0.42, -0.22], coatPaint, { segments: SEG }),
    // 목: 머리와 몸통을 잇는 짧고 굵은 덩어리(목이 보이지 않게).
    ball([0.13, 0.14, 0.12], [0, 0.56, 0.2], coatPaint, { segments: SEG }),
    // 가슴 털: 둥근 덩어리 셋.
    ball(0.088, [0, 0.47, 0.25], fluffPaint, { segments: [28, 20] }),
    ball(0.072, [-0.07, 0.42, 0.22], fluffPaint, { segments: [24, 18] }),
    ball(0.072, [0.07, 0.42, 0.22], fluffPaint, { segments: [24, 18] }),
  ];
  // 조끼 등판: 크림 테두리(아래, 조금 크게) 위에 초록 판을 얹어 테두리가 둘레에 두껍게 보인다.
  parts.push(ball([0.19, 0.07, 0.24], [0, 0.555, -0.03], C.cream, { segments: SEG }));
  parts.push(ball([0.168, 0.07, 0.212], [0, 0.565, -0.03], (_p, n, out) => mix(out, C.vestShade, C.vest, 0.5 + n.y * 0.5), { segments: SEG }));
  // 옆면 패치: 크림 테두리, 초록 바탕, 크림 발바닥 무늬(패드 하나 + 발가락 넷을 한 덩어리로).
  for (const side of [-1, 1]) {
    parts.push(ball([0.012, 0.075, 0.1], [side * 0.168, 0.45, -0.03], C.cream, { segments: [24, 18] }));
    parts.push(ball([0.01, 0.06, 0.083], [side * 0.176, 0.45, -0.03], C.vest, { segments: [24, 18] }));
    const paw = [
      ball([0.006, 0.02, 0.024], [side * 0.184, 0.437, -0.03], C.cream, { segments: [14, 10] }),
      ...[-1.5, -0.5, 0.5, 1.5].map((k) => ball([0.005, 0.009, 0.009], [side * 0.184, 0.466 - Math.abs(k) * 0.004, -0.03 + k * 0.017], C.cream, { segments: [10, 8] })),
    ];
    parts.push(join(paw));
  }
  // 갈색 가슴 끈: 가슴 앞을 두르는 띠. 버클은 오른쪽 옆의 둥근 사각(금속 광택 없음).
  parts.push(piece(new THREE.TorusGeometry(0.168, 0.02, 12, 40), C.strap, place([0, 0.43, 0.13], [0, 0, 0], [1, 1.02, 0.7])));
  parts.push(piece(new THREE.BoxGeometry(0.05, 0.05, 0.03, 2, 2, 2), C.buckle, place([0.165, 0.44, 0.15], [0, 0.6, 0])));
  // 손잡이: 등판 양옆에서 솟아 뒤로 기운 U자. 방문자(개의 오른쪽 뒤) 쪽으로 살짝 기운다. 등판 위에서 시작해 몸을 뚫지 않는다.
  const lean = (x: number, y: number) => x - 0.08 * (y - 0.6);
  const pts = [
    [0.11, 0.6, 0.06],
    [0.1, 0.7, 0.03],
    [0.085, 0.79, -0.02],
    [0.05, 0.84, -0.06],
    [-0.05, 0.84, -0.06],
    [-0.085, 0.79, -0.02],
    [-0.1, 0.7, 0.03],
    [-0.11, 0.6, 0.06],
  ].map(([x, y, z]) => new THREE.Vector3(lean(x, y), y, z));
  parts.push(piece(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.016, 12), C.strap));
  return join(parts);
}

/** 머리(눈·귀·입은 따로). 머리 기준 좌표. 몸통만큼 큰 둥근 머리, 짧은 주둥이, 큰 코. */
function buildHead(): THREE.BufferGeometry {
  return join([
    ball([0.2, 0.185, 0.18], [0, 0, 0], (p, n, out) => {
      mix(out, C.coat, C.shade, soft(0.2, -0.9, n.y) * 0.25);
      out.lerp(C.fluff, soft(0.0, -0.1, p.y) * soft(0.3, 0.8, n.z) * 0.6);
    }, { segments: SEG }),
    // 주둥이: 짧고 둥글게.
    ball([0.1, 0.075, 0.085], [0, -0.06, 0.135], fluffPaint, { segments: [32, 22] }),
    // 큰 짙은 갈색 코.
    ball([0.045, 0.032, 0.03], [0, -0.03, 0.212], (_p, n, out) => mix(out, C.nose, C.noseLight, soft(0.3, 0.95, n.y) * 0.5), { segments: [24, 16] }),
  ]);
}

/** 눈 두 개: 공통 규칙의 짙은 갈색 세로 타원 + 위쪽 반짝임. 머리에 반 이상 파묻는다. */
function buildEyes(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const frame = place([side * 0.085, 0.025, 0.158], [0, side * 0.45, 0]);
    parts.push(piece(new THREE.SphereGeometry(1, 22, 16), C.eye, [place([0, 0, 0], [0, 0, 0], [0.022, 0.03, 0.012]), frame]));
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), C.shine, [place([0.006, 0.012, 0.01], [0, 0, 0], [0.0075, 0.0075, 0.004]), frame]));
  }
  return join(parts);
}

/** 쉬는 얼굴(시안): 위로 휜 감은 눈 둘. */
function buildEyesRest(): THREE.BufferGeometry {
  return join(
    [-1, 1].map((side) =>
      piece(new THREE.TorusGeometry(0.022, 0.0055, 8, 24, Math.PI), C.eye, [place([0, -0.006, 0]), place([side * 0.085, 0.025, 0.164], [0, side * 0.45, 0])]),
    ),
  );
}

/** 쉬는 얼굴의 벌린 입과 혀: 주둥이 아래 얼굴 표면에 붙인 납작한 모양(입 자리 기준). */
function buildMouthRest(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.04, 0);
  s.bezierCurveTo(-0.02, 0.008, 0.02, 0.008, 0.04, 0);
  s.bezierCurveTo(0.036, -0.03, 0.018, -0.042, 0, -0.042);
  s.bezierCurveTo(-0.018, -0.042, -0.036, -0.03, -0.04, 0);
  const t = new THREE.Shape();
  t.moveTo(-0.022, -0.02);
  t.bezierCurveTo(-0.01, -0.012, 0.01, -0.012, 0.022, -0.02);
  t.bezierCurveTo(0.022, -0.05, 0.012, -0.066, 0, -0.066);
  t.bezierCurveTo(-0.012, -0.066, -0.022, -0.05, -0.022, -0.02);
  const opts = { depth: 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2, curveSegments: 16 };
  return join([
    piece(new THREE.ExtrudeGeometry(s, opts), C.mouthIn, place([0, 0, 0], [-0.35, 0, 0])),
    piece(new THREE.ExtrudeGeometry(t, opts), C.tongue, place([0, 0, 0.004], [-0.35, 0, 0])),
  ]);
}

/** 늘어진 귀 하나(귀 뿌리 기준): 끝이 둥근 덩어리 셋, 머리 옆에서 턱 아래까지. */
function buildEar(side: number): THREE.BufferGeometry {
  const paint: Paint = (_p, n, out) => mix(out, C.ear, C.shade, soft(0.2, -0.8, n.x * side) * 0.25);
  return join([
    ball([0.05, 0.075, 0.07], [side * 0.012, -0.02, 0.0], paint, { segments: [28, 20] }),
    ball([0.056, 0.07, 0.072], [side * 0.03, -0.11, 0.01], paint, { segments: [28, 20] }),
    ball([0.054, 0.064, 0.068], [side * 0.036, -0.19, 0.02], paint, { segments: [28, 20] }),
  ]);
}

/** 다리의 위 마디(다리 뿌리 기준). 짧고 굵다. */
function buildUpperLeg(front: boolean): THREE.BufferGeometry {
  const knee = front ? DOG.frontKnee : DOG.rearKnee;
  return join([
    ball([0.088, 0.09, 0.09], [0, -0.02, 0], coatPaint, { segments: [28, 20] }),
    limbBetween([0, -0.02, 0], knee, 0.078, coatPaint, { radiusB: 0.072, radial: 24 }),
  ]);
}

/** 다리의 아래 마디와 둥근 발(무릎 기준). 발톱·발가락 없음. 발바닥이 땅(다리 뿌리 기준 −0.3)에 닿는다. */
function buildLowerLeg(): THREE.BufferGeometry {
  return join([
    limbBetween([0, 0, 0], [0, -0.115, 0.004], 0.072, coatPaint, { radiusB: 0.07, radial: 24 }),
    ball([0.078, 0.046, 0.086], [0, -0.114, 0.018], fluffPaint, { segments: [28, 18] }),
  ]);
}

/** 꼬리의 덩어리(뿌리 기준, +y 로 뻗는다): 둥근 털 덩어리를 겹쳐 풍성하게. */
function buildTail(lumps: readonly (readonly [number, number])[]): THREE.BufferGeometry {
  return join(lumps.map(([y, r]) => ball([r, r * 1.15, r], [0, y, 0], fluffPaint, { segments: [28, 20] })));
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
      frontUpper: buildUpperLeg(true),
      frontLower: buildLowerLeg(),
      rearUpper: buildUpperLeg(false),
      rearLower: buildLowerLeg(),
      tailBase: buildTail([
        [0.02, 0.058],
        [0.1, 0.066],
      ]),
      tailTip: buildTail([[0.05, 0.062]]),
    };
  }
  return geometries;
}

/** 무광 재질(roughness 0.92, metalness 0). 야경에서 뭉개지지 않도록 아주 약한 자체 밝기. 눈도 같은 재질(밤에 눈만 떠 보이지 않게). */
export function dogMaterials(): DogMaterials {
  if (!materials) {
    materials = {
      coat: new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.92, metalness: 0, emissive: "#3A2A16", emissiveIntensity: 0.16 }),
      eye: new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.92, metalness: 0, emissive: "#3A2A16", emissiveIntensity: 0.1 }),
    };
  }
  return materials;
}
