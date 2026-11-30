import * as THREE from "three";
import { ball, join, limbBetween, mix, piece, place, soft, type Paint } from "./geo";

/**
 * 18차 디자인 보완: 안내견의 모양. 모델 파일 없이 기본 도형을 깎고 붙여 만든다.
 *
 * 안내견은 이동을 함께하는 동반자다. 꾸미기나 수집의 대상이 아니므로 장식을 달지 않는다.
 * 일하는 개의 차림만 갖춘다: 가슴줄과 몸통줄로 된 하네스, 방문자의 손 쪽으로 뒤로 기운 단단한 손잡이(가죽 손잡이).
 * 하네스는 차분한 짙은 초록, 손잡이 고리는 아이보리. 글자나 표지는 넣지 않는다.
 * 체형은 안내견으로 흔한 리트리버를 참고했다: 깊은 가슴, 곧은 등, 늘어진 귀, 굵은 꼬리. 특정 개를 본뜨지 않는다.
 *
 * 좌표: 발밑이 원점, 앞이 +z, 위가 +y. 예전 모델과 같은 크기(등 높이 약 0.65, 몸길이 약 1)다.
 */

export const DOG = {
  head: [0, 0.765, 0.44] as const,
  ear: [0.084, 0.07, -0.01] as const,
  tail: [0, 0.575, -0.385] as const,
  tailBase: 0.17,
  /** 다리 뿌리: 앞다리 둘, 뒷다리 둘(오른쪽 +x 먼저). 예전 다리 순서(0, 1 앞 / 2, 3 뒤)를 그대로 따른다. */
  legs: [
    [0.085, 0.44, 0.2],
    [-0.085, 0.44, 0.2],
    [0.085, 0.46, -0.27],
    [-0.085, 0.46, -0.27],
  ] as const,
  /** 앞다리·뒷다리의 무릎(아래 마디의 뿌리, 다리 뿌리 기준). */
  frontKnee: [0, -0.2, -0.01] as const,
  rearKnee: [0, -0.2, -0.06] as const,
};

const C = {
  coat: new THREE.Color("#D9BE8E"),
  coatLight: new THREE.Color("#EBDCB9"),
  coatDark: new THREE.Color("#BE9D6C"),
  nose: new THREE.Color("#2E2622"),
  noseShine: new THREE.Color("#6A5A52"),
  eye: new THREE.Color("#2A1D17"),
  eyeRim: new THREE.Color("#5A3E2E"),
  shine: new THREE.Color("#FFFFFF"),
  harness: new THREE.Color("#345443"),
  harnessDark: new THREE.Color("#243B2F"),
  grip: new THREE.Color("#4A3A2E"),
  ivory: new THREE.Color("#F4F0E7"),
};

/** 털: 등은 조금 진하고, 배와 가슴 앞은 밝다. */
const coatPaint: Paint = (p, n, out) => {
  mix(out, C.coat, C.coatDark, soft(0.4, 0.95, n.y) * 0.45);
  out.lerp(C.coatLight, soft(-0.2, -0.8, n.y) * 0.7);
  out.lerp(C.coatLight, soft(0.45, 0.9, n.z) * soft(0.6, 0.45, p.y) * 0.6);
};

const harnessPaint: Paint = (_p, n, out) => mix(out, C.harnessDark, C.harness, 0.5 + n.y * 0.35 + Math.abs(n.x) * 0.15);

/** 손잡이를 방문자 쪽(-x, 방문자는 개의 오른쪽 뒤에서 걷는다)으로 살짝 기울인다. */
const lean = (x: number, y: number) => x - 0.11 * (y - 0.56);

function buildBody(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    // 몸통(곧은 등), 깊은 가슴, 둥근 엉덩이, 목.
    piece(new THREE.CapsuleGeometry(0.148, 0.36, 8, 20), coatPaint, place([0, 0.5, -0.03], [Math.PI / 2, 0, 0], [0.94, 1, 1.03])),
    ball([0.155, 0.18, 0.15], [0, 0.48, 0.19], coatPaint, { segments: [20, 14] }),
    ball([0.142, 0.145, 0.14], [0, 0.515, -0.25], coatPaint, { segments: [18, 12] }),
    limbBetween([0, 0.55, 0.25], [0, 0.73, 0.41], 0.098, coatPaint, { radiusB: 0.084, radial: 16 }),
  ];
  // 하네스: 몸통줄(앞다리 바로 뒤), 가슴줄(목 아래를 비스듬히 감음), 등의 받침.
  parts.push(piece(new THREE.TorusGeometry(1, 0.14, 8, 36), harnessPaint, place([0, 0.5, 0.06], [0, 0, 0], [0.152, 0.168, 0.17])));
  parts.push(piece(new THREE.TorusGeometry(1, 0.14, 8, 36), harnessPaint, place([0, 0.545, 0.245], [-0.695, 0, 0], [0.142, 0.158, 0.17])));
  parts.push(
    piece(new THREE.CylinderGeometry(0.163, 0.163, 0.2, 16, 1, false, Math.PI - 0.72, 1.44), harnessPaint, place([0, 0.5, 0.1], [Math.PI / 2, 0, 0], [0.98, 1, 1.02])),
  );
  // 손잡이: 몸통줄 양옆에서 솟아 뒤로 기운 U자 막대. 위의 가로대에 가죽 손잡이를 감았다.
  const pts = [
    [0.148, 0.56, 0.07],
    [0.13, 0.7, 0.025],
    [0.1, 0.84, -0.06],
    [0.05, 0.925, -0.12],
    [-0.05, 0.925, -0.12],
    [-0.1, 0.84, -0.06],
    [-0.13, 0.7, 0.025],
    [-0.148, 0.56, 0.07],
  ].map(([x, y, z]) => new THREE.Vector3(lean(x, y), y, z));
  parts.push(piece(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 56, 0.011, 7), C.harnessDark));
  parts.push(
    piece(new THREE.CapsuleGeometry(0.019, 0.07, 4, 10), (_p, n, out) => mix(out, C.grip, C.ivory, Math.max(0, n.y) * 0.12), place([lean(0, 0.93), 0.93, -0.12], [0, 0, Math.PI / 2])),
  );
  // 손잡이가 하네스에 걸리는 아이보리 고리(차분한 밝은 점 하나씩).
  for (const side of [-1, 1]) {
    parts.push(piece(new THREE.TorusGeometry(0.02, 0.0055, 6, 14), C.ivory, place([lean(side * 0.15, 0.56), 0.56, 0.068], [0, Math.PI / 2, 0])));
  }
  return join(parts);
}

/** 머리(눈·귀는 따로). 머리 기준 좌표. */
function buildHead(): THREE.BufferGeometry {
  const face: Paint = (p, n, out) => {
    mix(out, C.coat, C.coatDark, soft(0.5, 1, n.y) * 0.3 * soft(0.08, -0.02, p.z));
    out.lerp(C.coatLight, soft(0.06, 0.16, p.z) * 0.65);
  };
  return join([
    ball([0.108, 0.1, 0.122], [0, 0.02, 0], face, { segments: [22, 16] }),
    // 이마의 도톰한 눈썹뼈.
    ball(0.034, [-0.045, 0.062, 0.072], face, { segments: [10, 8] }),
    ball(0.034, [0.045, 0.062, 0.072], face, { segments: [10, 8] }),
    // 주둥이: 굵고 뭉툭하게. 윗입술이 양옆으로 살짝 늘어진다.
    limbBetween([0, -0.018, 0.06], [0, -0.034, 0.17], 0.058, face, { radiusB: 0.05, radial: 16 }),
    ball([0.034, 0.03, 0.05], [-0.03, -0.058, 0.16], C.coatLight, { segments: [10, 8] }),
    ball([0.034, 0.03, 0.05], [0.03, -0.058, 0.16], C.coatLight, { segments: [10, 8] }),
    ball([0.038, 0.022, 0.05], [0, -0.078, 0.128], C.coatLight, { segments: [10, 8] }),
    ball([0.031, 0.023, 0.022], [0, -0.02, 0.222], (_p, n, out) => mix(out, C.nose, C.noseShine, soft(0.4, 0.95, n.y) * 0.8), { segments: [12, 8] }),
  ]);
}

/** 눈 두 개: 순한 갈색 눈과 작은 반짝임(빛을 받지 않는 재질). */
function buildEyes(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const frame = place([side * 0.056, 0.036, 0.094], [0, side * 0.55, 0]);
    parts.push(piece(new THREE.SphereGeometry(1, 14, 10), (p, _n, out) => mix(out, C.eye, C.eyeRim, soft(0.03, 0.018, p.y) * 0.7), [place([0, 0, 0], [0, 0, 0], [0.0185, 0.019, 0.011]), frame]));
    parts.push(piece(new THREE.SphereGeometry(1, 8, 6), C.shine, [place([-0.006, 0.007, 0.0098], [0, 0, 0], [0.0052, 0.0052, 0.0025]), frame]));
  }
  return join(parts);
}

/** 늘어진 귀 하나(귀 뿌리 기준). 뿌리 쪽이 두툼하고 끝이 둥글다. */
function buildEar(side: number): THREE.BufferGeometry {
  const paint: Paint = (_p, n, out) => mix(out, C.coatDark, C.coat, soft(-0.5, 0.6, n.x * side) * 0.4);
  return join([ball([0.024, 0.078, 0.056], [side * 0.008, -0.06, 0.012], paint, { rotation: [0.1, 0, side * 0.12], segments: [12, 12] })]);
}

/** 다리의 위 마디(앞다리면 front). 다리 뿌리 기준. */
function buildUpperLeg(front: boolean): THREE.BufferGeometry {
  const knee = front ? DOG.frontKnee : DOG.rearKnee;
  return join(
    front
      ? [ball([0.058, 0.09, 0.07], [0, -0.03, 0], coatPaint, { segments: [14, 10] }), limbBetween([0, -0.03, 0], knee, 0.05, coatPaint, { radiusB: 0.042, radial: 12 })]
      : [ball([0.066, 0.11, 0.095], [0, -0.05, -0.01], coatPaint, { segments: [14, 10] }), limbBetween([0, -0.04, 0], knee, 0.054, coatPaint, { radiusB: 0.042, radial: 12 })],
  );
}

/** 다리의 아래 마디와 발(무릎 기준). 발은 둥글고 납작하며 발가락 자리가 살짝 도톰하다. */
function buildLowerLeg(front: boolean): THREE.BufferGeometry {
  const end: [number, number, number] = front ? [0, -0.19, 0] : [0, -0.205, 0.05];
  const paw: [number, number, number] = front ? [0, -0.212, 0.018] : [0, -0.232, 0.068];
  const pawPaint: Paint = (_p, n, out) => mix(out, C.coat, C.coatLight, Math.max(0, n.y) * 0.5);
  const parts = [
    limbBetween([0, 0, 0], end, front ? 0.047 : 0.045, coatPaint, { radiusB: 0.039, radial: 12 }),
    ball([0.052, 0.03, 0.064], paw, pawPaint, { segments: [14, 8] }),
  ];
  for (let k = -1; k <= 1; k++) parts.push(ball(0.018, [paw[0] + k * 0.021, paw[1] - 0.004, paw[2] + 0.045 - Math.abs(k) * 0.009], pawPaint, { segments: [8, 6] }));
  return join(parts);
}

/** 꼬리 한 마디(뿌리 기준, +y 로 뻗는다). 굵고 끝으로 갈수록 가늘다. */
function buildTail(length: number, r0: number, r1: number): THREE.BufferGeometry {
  const paint: Paint = (_p, n, out) => mix(out, C.coatDark, C.coatLight, soft(-0.6, 0.8, n.z) * 0.7);
  return limbBetween([0, 0, 0], [0, length, 0], r0, paint, { radiusB: r1, radial: 12 });
}

export interface DogGeometries {
  body: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  eyes: THREE.BufferGeometry;
  earL: THREE.BufferGeometry;
  earR: THREE.BufferGeometry;
  frontUpper: THREE.BufferGeometry;
  frontLower: THREE.BufferGeometry;
  rearUpper: THREE.BufferGeometry;
  rearLower: THREE.BufferGeometry;
  tailBase: THREE.BufferGeometry;
  tailTip: THREE.BufferGeometry;
}

let geometries: DogGeometries | null = null;
let materials: { coat: THREE.MeshLambertMaterial; eye: THREE.MeshBasicMaterial } | null = null;

/** 모양은 한 번만 만들어 함께 쓴다(동반자는 하나뿐이다). 공간을 떠날 때 정리하지 않는다. */
export function dogGeometries(): DogGeometries {
  if (!geometries) {
    geometries = {
      body: buildBody(),
      head: buildHead(),
      eyes: buildEyes(),
      earL: buildEar(-1),
      earR: buildEar(1),
      frontUpper: buildUpperLeg(true),
      frontLower: buildLowerLeg(true),
      rearUpper: buildUpperLeg(false),
      rearLower: buildLowerLeg(false),
      tailBase: buildTail(DOG.tailBase, 0.052, 0.038),
      tailTip: buildTail(0.15, 0.038, 0.016),
    };
  }
  return geometries;
}

export function dogMaterials(): { coat: THREE.MeshLambertMaterial; eye: THREE.MeshBasicMaterial } {
  if (!materials) {
    materials = {
      coat: new THREE.MeshLambertMaterial({ color: "#ffffff", vertexColors: true }),
      eye: new THREE.MeshBasicMaterial({ color: "#ffffff", vertexColors: true }),
    };
  }
  return materials;
}
