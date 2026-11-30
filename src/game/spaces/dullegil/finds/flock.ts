import * as THREE from "three";
import { lerp, mulberry32, smoothstep } from "@/game/core/math";

/**
 * 18차 디자인 보완: 하늘을 도는 새들(배경). 예전에는 삼각형 날개 두 장이 접혔다 펴질 뿐이었다.
 * 이제는 새 한 마리마다 몸통(앞이 둥글고 뒤로 좁아지는 방추형), 가운데가 파인 부채꼴 꼬리,
 * 두 마디로 꺾이는 날개(안쪽 날개가 오르내리면 바깥 날개가 조금 늦게 따라 휜다)가 있다.
 * 몇 번 날갯짓한 뒤 날개를 살짝 치켜든 채 미끄러지고(활공), 원을 돌 때는 안쪽으로 몸을 기울인다.
 *
 * 모든 새를 꼭짓점을 매 프레임 다시 계산하는 도형 하나로 그린다(그리기 호출 하나, 새 여섯 마리에 꼭짓점 약 350개).
 * 새 기준 좌표: 오른쪽 +x, 위 +y, 앞 +z.
 */

export interface FlockBird {
  cx: number;
  cz: number;
  radius: number;
  height: number;
  speed: number;
  phase: number;
  /** 날갯짓의 빠르기(라디안/초). */
  flap: number;
  /** 날갯짓과 활공을 한 번씩 하는 주기(초)와, 그중 활공하는 비율. */
  cycle: number;
  glide: number;
}

/** 예전과 같은 씨앗·범위로 새들의 길을 정한다(도는 자리와 높이는 그대로). */
export function makeFlock(count: number): FlockBird[] {
  const rng = mulberry32(31);
  // 날갯짓·활공의 박자는 다른 씨앗으로 정한다(예전 씨앗의 순서를 그대로 두어야 새들이 예전과 같은 길을 돈다).
  const beat = mulberry32(131);
  return Array.from({ length: count }, () => ({
    cx: lerp(-40, 40, rng()),
    cz: lerp(-35, 35, rng()),
    radius: lerp(22, 58, rng()),
    height: lerp(16, 30, rng()),
    speed: lerp(0.1, 0.19, rng()) * (rng() < 0.5 ? 1 : -1),
    phase: rng() * Math.PI * 2,
    flap: lerp(7, 10, rng()),
    cycle: lerp(4.5, 7, beat()),
    glide: lerp(0.35, 0.55, beat()),
  }));
}

const SCALE = 1.5;
const SHOULDER = 0.04;
const ELBOW = 0.28;

type P = readonly [number, number, number];
// 몸통(방추형): 부리 쪽 끝, 꼬리 뿌리, 위·아래·왼쪽·오른쪽.
const N: P = [0, 0.012, 0.3];
const T: P = [0, 0, -0.15];
const U: P = [0, 0.052, 0.05];
const D: P = [0, -0.045, 0.03];
const L: P = [-0.052, 0, 0.05];
const R: P = [0.052, 0, 0.05];
const BODY: P[][] = [
  [N, U, R],
  [N, R, D],
  [N, D, L],
  [N, L, U],
  [T, R, U],
  [T, D, R],
  [T, L, D],
  [T, U, L],
];
// 꼬리: 뿌리는 좁고 끝은 넓으며 가운데가 파였다.
const TAIL: P[][] = [
  [
    [-0.024, 0, -0.12],
    [0.024, 0, -0.12],
    [0, 0, -0.27],
  ],
  [
    [-0.024, 0, -0.12],
    [0, 0, -0.27],
    [-0.085, 0, -0.32],
  ],
  [
    [0.024, 0, -0.12],
    [0.085, 0, -0.32],
    [0, 0, -0.27],
  ],
];
// 날개 한쪽(오른쪽 기준, x 는 어깨에서의 거리). [거리, 앞뒤] 와 바깥 날개인지.
const WING: { u: number; z: number; outer: boolean }[][] = [
  [
    { u: 0, z: 0.1, outer: false },
    { u: 0.29, z: 0.09, outer: false },
    { u: 0.27, z: -0.11, outer: false },
  ],
  [
    { u: 0, z: 0.1, outer: false },
    { u: 0.27, z: -0.11, outer: false },
    { u: 0, z: -0.06, outer: false },
  ],
  [
    { u: 0.29, z: 0.09, outer: false },
    { u: 0.68, z: -0.1, outer: true },
    { u: 0.48, z: -0.17, outer: true },
  ],
  [
    { u: 0.29, z: 0.09, outer: false },
    { u: 0.48, z: -0.17, outer: true },
    { u: 0.27, z: -0.11, outer: false },
  ],
];

const TRIS = BODY.length + TAIL.length + WING.length * 2;
const VERTS = TRIS * 3;

const C_BODY = new THREE.Color("#4C5853");
const C_WING = new THREE.Color("#56625C");
const C_TIP = new THREE.Color("#3F4945");

/** 새들의 도형: 자리는 매 프레임 채우고, 색은 처음 한 번만 칠한다(몸통·안쪽 날개·짙은 날개 끝). */
export function createFlockGeometry(count: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(count * VERTS * 3), 3);
  position.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute("position", position);
  const colors = new Float32Array(count * VERTS * 3);
  for (let b = 0; b < count; b++) {
    let v = b * VERTS;
    const put = (c: THREE.Color) => {
      colors.set([c.r, c.g, c.b], v * 3);
      v++;
    };
    for (let i = 0; i < (BODY.length + TAIL.length) * 3; i++) put(C_BODY);
    for (let side = 0; side < 2; side++) for (const tri of WING) for (const p of tri) put(p.outer && p.u > 0.6 ? C_TIP : p.outer ? C_WING.clone().lerp(C_TIP, 0.5) : C_WING);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

const local = new THREE.Vector3();

/** 시각 t 의 새들의 꼭짓점을 채운다. */
export function updateFlock(geometry: THREE.BufferGeometry, birds: readonly FlockBird[], t: number): void {
  const position = geometry.getAttribute("position") as THREE.BufferAttribute;
  const arr = position.array as Float32Array;
  for (let b = 0; b < birds.length; b++) {
    const bird = birds[b];
    const a = bird.phase + t * bird.speed;
    const px = bird.cx + Math.sin(a) * bird.radius;
    const py = bird.height + Math.sin(t * 0.4 + bird.phase) * 1.6;
    const pz = bird.cz + Math.cos(a) * bird.radius;
    const yaw = a + (bird.speed > 0 ? Math.PI / 2 : -Math.PI / 2);
    // 원의 안쪽으로 몸을 기울인다(돌아가는 방향에 따라 왼쪽 또는 오른쪽).
    const roll = bird.speed > 0 ? -0.28 : 0.28;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);

    // 날갯짓과 활공: 주기의 앞부분은 날갯짓, 뒷부분은 날개를 살짝 치켜든 채 미끄러진다(부드럽게 이어진다).
    const k = (((t + bird.phase * 3) % bird.cycle) + bird.cycle) % bird.cycle / bird.cycle;
    const glide = smoothstep(1 - bird.glide - 0.08, 1 - bird.glide + 0.04, k) * (1 - smoothstep(0.94, 1, k));
    const phi = t * bird.flap + bird.phase;
    const inner = lerp(0.1 + Math.sin(phi) * 0.62, 0.14, glide);
    const outer = lerp(Math.sin(phi - 0.9) * 0.5 - 0.05, -0.06, glide);
    const bob = (1 - glide) * -Math.sin(phi) * 0.035;
    const ci = Math.cos(inner);
    const si = Math.sin(inner);
    const co = Math.cos(inner + outer);
    const so = Math.sin(inner + outer);

    let v = b * VERTS * 3;
    const emit = (x: number, y: number, z: number) => {
      // 기울이기(앞축) → 돌기(위축) → 키우기 → 자리.
      const x1 = x * cr - y * sr;
      const y1 = x * sr + y * cr;
      arr[v++] = px + (x1 * cy + z * sy) * SCALE;
      arr[v++] = py + (y1 + bob) * SCALE;
      arr[v++] = pz + (-x1 * sy + z * cy) * SCALE;
    };
    for (const tri of BODY) for (const p of tri) emit(p[0], p[1], p[2]);
    for (const tri of TAIL) for (const p of tri) emit(p[0], p[1], p[2]);
    for (const side of [1, -1]) {
      for (const tri of WING) {
        for (const p of tri) {
          // 안쪽 날개는 어깨를 축으로, 바깥 날개는 팔꿈치를 축으로 한 번 더 꺾인다.
          if (!p.outer) local.set(SHOULDER + p.u * ci, p.u * si, p.z);
          else local.set(SHOULDER + ELBOW * ci + (p.u - ELBOW) * co, ELBOW * si + (p.u - ELBOW) * so, p.z);
          emit(local.x * side, local.y, local.z);
        }
      }
    }
  }
  position.needsUpdate = true;
}
