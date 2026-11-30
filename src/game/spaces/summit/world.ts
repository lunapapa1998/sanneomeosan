import { fbm2, lerp, mulberry32, smoothstep } from "@/game/core/math";
import type { Anchor, CameraShot, CircleCollider, Interactable, SpaceRuntime, XZ } from "@/game/core/types";
import { SUMMIT_TEXT as T } from "./content";

/**
 * 남산 정상 광장의 배치를 계산한다. 숫자만으로 만들기 때문에 외부 에셋이 없다.
 * 방위: 북쪽 = -z, 남쪽 = +z, 동쪽 = +x.
 * 광장은 평평하고(y = 0), 남쪽 끝에 난간이 있으며 그 너머 아래로 도시가 펼쳐진다.
 * 타워는 광장 서쪽 언덕에 서 있다. 카메라가 벽을 피하지 못하므로 키 큰 것은 걷는 범위에서 멀리 둔다.
 */

const DEG = Math.PI / 180;

/** 포장된 바닥의 범위. */
export const FLOOR = { minX: -17, maxX: 17, minZ: -13.4, maxZ: 11.6 };
/** 걸을 수 있는 범위. 화단과 난간 안쪽이다. */
export const WALK = { minX: -14.6, maxX: 14.6, minZ: -10.6, maxZ: 10.4 };
export const RAIL_Z = 11.2;
export const RAIL_TOP = 1.15;
export const POST_GAP = 1.7;
/** 도시가 깔린 높이. 광장에서 내려다보이도록 충분히 낮춘다. */
export const CITY_Y = -46;
/** 달이 뜬 방향(남동쪽 하늘). 하늘의 달, 달빛, 미리 칠한 음영이 모두 이 값을 쓴다. */
export const MOON_DIR: [number, number, number] = [0.4, 0.44, 0.8];

/**
 * 실제 서울 야경 사진(원경)의 자리. 기획자가 남산에서 직접 찍은 한 장이며 360도 사진이 아니다.
 * 난간 너머 먼 곳에 평평하게 세우고(비율 그대로), 광장에서 볼 때 좌우 SPAN 만큼을 차지한다.
 * horizon 은 사진 아래에서 지평선까지의 비율이고, 그 높이를 눈높이에 맞춘다.
 */
export const PHOTO = (() => {
  const span = DEG * 92;
  const distance = 620;
  const width = 2 * distance * Math.tan(span / 2);
  const height = (width * 865) / 1536;
  const horizon = 0.543;
  const eye = 3.3;
  return { src: "/photos/summit-night.webp", x: -5, z: distance, span, width, height, bottom: eye - horizon * height };
})();

/** 광장에서 본 방향이 사진이 차지하는 범위 안인지. 그 안에는 그려 둔 밤 풍경을 놓지 않는다. */
export function inPhoto(x: number, z: number, margin = 0): boolean {
  return z > 0 && Math.abs(Math.atan2(x - PHOTO.x, z)) < PHOTO.span / 2 + margin;
}

export const TOWER = { x: -50, y: 0.8, z: 4, scale: 0.9 };
export const PAVILION = { x: -26.5, y: 0.25, z: -12.5 };
/** 하트 모양 자물쇠 틀. 난간 줄 위에 서 있다. */
export const HEART = { x: 3.4, cy: 1.675, scale: 0.075 };
export const BINOCULARS = { x: -11.05, z: 10.62 };
export const BENCH_SEAT = 0.46;
/** 난간에 거는 공개 자물쇠의 최대 수. 그보다 많으면 가장 최근 것만 건다. */
export const PUBLIC_LOCK_MAX = 36;

export interface Pose {
  x: number;
  y: number;
  z: number;
  heading: number;
}

export interface TreeSpec extends Pose {
  /** 0 소나무(잎이 높이 달림), 1 침엽수, 2 둥근 활엽수 */
  type: 0 | 1 | 2;
  scale: number;
  tint: number;
}

export interface ShrubSpec {
  x: number;
  y: number;
  z: number;
  scale: number;
  tint: number;
  spin: number;
}

export interface LampSpec {
  x: number;
  z: number;
  /** 등이 광장 쪽을 보도록 돌린 각도. */
  heading: number;
  /** 실제 조명을 켜는 가로등. 나머지는 등만 빛난다(조명 수를 아끼기 위함). */
  lit: boolean;
}

export interface PlanterSpec {
  x: number;
  z: number;
  w: number;
  d: number;
}

/** 하트 틀 안에서 자물쇠가 걸리는 자리. 고리 맨 위가 기준점이다. */
export interface LockSlot {
  x: number;
  y: number;
  tilt: number;
}

/** 난간에 걸린 장식 자물쇠. 이름도 글도 없는 풍경이다. */
export interface DecoLock {
  x: number;
  y: number;
  tilt: number;
  yaw: number;
  scale: number;
  tone: number;
  shade: number;
}

export interface WireSpec {
  x: number;
  y: number;
  length: number;
}

export interface SummitWorld {
  runtime: SpaceRuntime;
  trees: TreeSpec[];
  shrubs: ShrubSpec[];
  planters: PlanterSpec[];
  lamps: LampSpec[];
  benches: Pose[];
  /** 난간 기둥의 x 위치(남쪽 난간). */
  railPosts: number[];
  /** 난간 살의 x 위치. */
  railBars: number[];
  /** 난간 손잡이 구간 [시작 x, 끝 x]. 하트 틀 자리는 비운다. */
  railSpans: [number, number][];
  /** 하트 윤곽선(세계 좌표 x, y). */
  heartOutline: [number, number][];
  heartWires: WireSpec[];
  lockSlots: LockSlot[];
  decoLocks: DecoLock[];
  /** 공개 자물쇠(우리가 남긴 마음)가 걸리는 자리. 하트 바로 옆 난간에서 시작해 바깥으로 채운다. */
  publicSlots: LockSlot[];
}

/** 바닥 밖으로 얼마나 나갔는지(바닥 안이면 0). */
function outsideFloor(x: number, z: number): number {
  const dx = Math.max(FLOOR.minX - x, 0, x - FLOOR.maxX);
  const dz = Math.max(FLOOR.minZ - z, 0, z - FLOOR.maxZ);
  return Math.hypot(dx, dz);
}

/**
 * 광장 바깥 산비탈의 높이.
 * 남쪽은 가파르게 떨어져 도시가 잘 보이고, 동서로는 능선이 길게 이어진다.
 */
export function groundAt(x: number, z: number): number {
  const d = outsideFloor(x, z);
  if (d <= 0) return 0;
  const angle = Math.atan2(x, z);
  const south = Math.max(0, Math.cos(angle));
  const ridge = Math.sin(angle) * Math.sin(angle);
  const reach = 118 * (1 - 0.32 * south + 0.5 * ridge);
  const t = smoothstep(1.2, reach, d);
  let y = (CITY_Y - 5) * Math.pow(t, 1.15);
  y += fbm2(x * 0.05, z * 0.05, 13, 3) * 3.2 * smoothstep(3, 28, d);
  // 난간 바로 아래는 축대처럼 뚝 떨어진다. 완만하면 비탈이 산자락의 도시 불빛을 가린다.
  const drop = Math.max(0, z - FLOOR.maxZ) / d;
  y -= 9 * drop * smoothstep(0.3, 8, d);
  // 타워와 팔각정이 서는 자리는 평평하게 돋운다.
  const tower = 1 - smoothstep(8, 26, Math.hypot(x - TOWER.x, z - TOWER.z));
  y = lerp(y, TOWER.y, tower);
  const pavilion = 1 - smoothstep(4.5, 12, Math.hypot(x - PAVILION.x, z - PAVILION.z));
  y = lerp(y, PAVILION.y, pavilion);
  return y;
}

/** 바닥 가운데에서 주어진 방향으로 바닥 가장자리까지의 거리. 비탈 배치를 둥글게 두르기 위한 값. */
export const FLOOR_CENTER = { x: (FLOOR.minX + FLOOR.maxX) / 2, z: (FLOOR.minZ + FLOOR.maxZ) / 2 };
export function floorRadius(dirX: number, dirZ: number): number {
  const hx = (FLOOR.maxX - FLOOR.minX) / 2;
  const hz = (FLOOR.maxZ - FLOOR.minZ) / 2;
  return Math.min(hx / Math.max(1e-4, Math.abs(dirX)), hz / Math.max(1e-4, Math.abs(dirZ)));
}

// ---------- 하트 틀 ----------

const HEART_POINTS = 72;

function heartLocal(): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < HEART_POINTS; i++) {
    const t = (i / HEART_POINTS) * Math.PI * 2;
    out.push([
      16 * Math.pow(Math.sin(t), 3) * HEART.scale,
      (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * HEART.scale,
    ]);
  }
  return out;
}

function insidePolygon(poly: [number, number][], x: number, y: number, shrink: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0] * shrink;
    const yi = poly[i][1] * shrink;
    const xj = poly[j][0] * shrink;
    const yj = poly[j][1] * shrink;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** 높이 y에서 하트 안쪽을 가로지르는 구간들. 위쪽 두 봉우리에서는 구간이 둘로 나뉜다. */
function heartSpans(poly: [number, number][], y: number): [number, number][] {
  const hits: number[] = [];
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y) hits.push(xi + ((xj - xi) * (y - yi)) / (yj - yi));
  }
  hits.sort((a, b) => a - b);
  const spans: [number, number][] = [];
  for (let i = 0; i + 1 < hits.length; i += 2) spans.push([hits[i], hits[i + 1]]);
  return spans;
}

function buildHeart(rng: () => number) {
  const poly = heartLocal();
  const top = 11.9 * HEART.scale;
  const tip = -17 * HEART.scale;
  const DX = 0.165;
  const DY = 0.2;
  const slots: LockSlot[] = [];
  const wires: WireSpec[] = [];
  let row = 0;
  for (let y = top - 0.12; y > tip + 0.2; y -= DY, row++) {
    const offset = row % 2 ? DX / 2 : 0;
    let used = false;
    for (let x = -1.3 + offset; x <= 1.3; x += DX) {
      // 자물쇠 몸통의 네 귀퉁이가 모두 틀 안에 들어오는 자리만 쓴다.
      const fits =
        insidePolygon(poly, x - 0.085, y + 0.01, 0.95) &&
        insidePolygon(poly, x + 0.085, y + 0.01, 0.95) &&
        insidePolygon(poly, x - 0.085, y - 0.2, 0.95) &&
        insidePolygon(poly, x + 0.085, y - 0.2, 0.95) &&
        insidePolygon(poly, x, y - 0.1, 0.95);
      if (!fits) continue;
      used = true;
      slots.push({ x, y, tilt: (rng() - 0.5) * 0.22 });
    }
    if (!used) continue;
    for (const [a, b] of heartSpans(poly, y)) {
      if (b - a > 0.2) wires.push({ x: HEART.x + (a + b) / 2, y: HEART.cy + y, length: b - a });
    }
  }
  // 처음 남긴 자물쇠가 하트 한가운데(살짝 위)에 걸리고, 점점 바깥으로 채워지게 한다.
  // 활동 화면에서 작성 창에 가려지지 않는 쪽이 위쪽이기 때문이다.
  const focusY = 0.3;
  slots.sort((p, q) => Math.hypot(p.x, (p.y - focusY) * 1.15) - Math.hypot(q.x, (q.y - focusY) * 1.15));
  return {
    outline: poly.map(([x, y]) => [HEART.x + x, HEART.cy + y] as [number, number]),
    wires,
    slots: slots.map((s) => ({ x: HEART.x + s.x, y: HEART.cy + s.y, tilt: s.tilt })),
  };
}

/** 활동 구도를 세계 좌표로 정하고, 기준점 기준 좌표로 바꾼다(FollowCamera가 쓰는 [오른쪽, 위, 앞]). */
function shotFromWorld(
  anchor: Anchor,
  camera: [number, number, number],
  look: [number, number, number],
  rest: Omit<CameraShot, "offset" | "look">,
): CameraShot {
  const sin = Math.sin(anchor.heading);
  const cos = Math.cos(anchor.heading);
  const local = (p: [number, number, number]): [number, number, number] => {
    const dx = p[0] - anchor.x;
    const dz = p[2] - anchor.z;
    return [cos * dx - sin * dz, p[1] - anchor.y, sin * dx + cos * dz];
  };
  return { offset: local(camera), look: local(look), ...rest };
}

export function createSummitWorld(): SummitWorld {
  const rng = mulberry32(20261201);

  // ---------- 난간 ----------
  const railPosts: number[] = [];
  const heartLeft = HEART.x - POST_GAP;
  const heartRight = HEART.x + POST_GAP;
  for (let x = FLOOR.minX; x <= FLOOR.maxX + 0.01; x += POST_GAP) {
    // 하트 틀이 들어갈 자리의 기둥 하나는 뺀다.
    if (Math.abs(x - HEART.x) < 0.1) continue;
    railPosts.push(x);
  }
  const railBars: number[] = [];
  const BAR_GAP = POST_GAP / 8;
  for (let x = FLOOR.minX + BAR_GAP; x < FLOOR.maxX - 0.01; x += BAR_GAP) {
    if (x > heartLeft - 0.02 && x < heartRight + 0.02) continue;
    const nearPost = Math.abs((x - FLOOR.minX) / POST_GAP - Math.round((x - FLOOR.minX) / POST_GAP)) < 0.02;
    if (!nearPost) railBars.push(x);
  }
  const railSpans: [number, number][] = [
    [FLOOR.minX, heartLeft],
    [heartRight, FLOOR.maxX],
  ];

  // ---------- 하트 틀과 자물쇠 자리 ----------
  const heart = buildHeart(rng);
  // 17차(지시 12-4): 내 자물쇠의 자리를 하트 양옆 난간까지 넓힌다. 하트가 먼저 차고, 그다음 공개 자물쇠 자리 바깥의
  // 난간 살에 위아래 두 줄로 건다(정해 둔 자리만 쓴다. 자리끼리 겹치지 않고, 위 가로대보다 낮아 서울 쪽을 가리지 않는다).
  // 이 구간의 바랜 장식 자물쇠는 걸지 않는다(내 자물쇠와 겹치지 않게).
  const OWN_RAIL = { right: [heartRight + 3.45, heartRight + 5.4] as [number, number], left: [heartLeft - 3.75, heartLeft - 1.95] as [number, number] };
  const ownRailBar = (x: number) => (x >= OWN_RAIL.right[0] && x <= OWN_RAIL.right[1]) || (x >= OWN_RAIL.left[0] && x <= OWN_RAIL.left[1]);
  const ownRailSlots: LockSlot[] = railBars
    .filter(ownRailBar)
    .flatMap((x, i) => [
      { x, y: i % 2 ? 0.9 : 0.84, tilt: (((i * 37) % 11) / 11 - 0.5) * 0.2 },
      { x, y: i % 2 ? 0.58 : 0.52, tilt: (((i * 53) % 13) / 13 - 0.5) * 0.2 },
    ])
    // 하트에서 가까운 자리부터.
    .sort((p, q) => Math.abs(p.x - HEART.x) - Math.abs(q.x - HEART.x) || q.y - p.y);

  // 장식 자물쇠: 하트 동쪽 난간에 가장 많고, 멀어질수록 드물다.
  // 야경을 보는 자리와 망원경 앞 난간은 풍경을 가리지 않도록 비워 둔다.
  const decoLocks: DecoLock[] = [];
  const hang = (from: number, to: number, count: number, bias: number) => {
    for (let i = 0; i < count; i++) {
      const along = Math.pow(rng(), bias);
      const target = lerp(from, to, along);
      // 가장 가까운 난간 살에 건다.
      let bar = railBars[0];
      for (const b of railBars) if (Math.abs(b - target) < Math.abs(bar - target)) bar = b;
      // 17차: 내 자물쇠를 거는 난간 구간은 비워 둔다(rng 는 그대로 써서 다른 장식의 자리는 예전과 같다).
      if (ownRailBar(bar)) {
        for (let k = 0; k < 7; k++) rng();
        continue;
      }
      decoLocks.push({
        x: bar + (rng() - 0.5) * 0.05,
        y: lerp(0.34, 1.0, Math.pow(rng(), 0.8)),
        tilt: (rng() - 0.5) * 0.5,
        yaw: (rng() - 0.5) * 0.7,
        scale: lerp(0.78, 1.02, rng()),
        tone: rng(),
        shade: lerp(0.5, 0.85, rng()),
      });
    }
  };
  // 공개 자물쇠 자리: 하트 양옆의 난간 살마다 위아래 두 줄. 하트에서 가까운 자리부터 쓴다.
  // 휴대전화에서도 가볍도록 자리 수(PUBLIC_LOCK_MAX)만큼만 만든다.
  const publicSlots: LockSlot[] = railBars
    .filter((x) => (x > heartRight + 0.1 && x < heartRight + 3.3) || (x < heartLeft - 0.1 && x > heartLeft - 1.8))
    .flatMap((x, i) => [
      { x, y: i % 2 ? 0.98 : 0.9, tilt: (rng() - 0.5) * 0.2 },
      { x, y: i % 2 ? 0.62 : 0.54, tilt: (rng() - 0.5) * 0.2 },
    ])
    .sort((p, q) => Math.abs(p.x - HEART.x) - Math.abs(q.x - HEART.x) || q.y - p.y)
    .slice(0, PUBLIC_LOCK_MAX);

  hang(heartRight + 0.15, FLOOR.maxX - 0.2, 230, 1.5);
  hang(heartLeft - 0.15, -1.3, 44, 1.3);
  hang(FLOOR.minX + 0.2, -13, 46, 1);

  // ---------- 화단, 가로등, 벤치 ----------
  const planters: PlanterSpec[] = [
    { x: -16.15, z: -1.25, w: 1.7, d: 24.2 },
    { x: 16.15, z: -1.25, w: 1.7, d: 24.2 },
    { x: 0, z: -12.4, w: 30.6, d: 1.9 },
  ];
  const lamps: LampSpec[] = [
    { x: -9.5, z: -12.3, heading: 0, lit: true },
    { x: 0.5, z: -12.3, heading: 0, lit: true },
    { x: 10.5, z: -12.3, heading: 0, lit: true },
    { x: -16.1, z: 2.6, heading: Math.PI / 2, lit: false },
    { x: 16.1, z: 3.2, heading: -Math.PI / 2, lit: false },
  ];
  const benches: Pose[] = [
    { x: -8.6, y: 0, z: 4.4, heading: 0 },
    { x: 9.4, y: 0, z: 4.8, heading: 0 },
  ];

  const shrubs: ShrubSpec[] = [];
  for (const p of planters) {
    const count = Math.round((p.w * p.d) / 1.15);
    for (let i = 0; i < count; i++) {
      const x = p.x + (rng() - 0.5) * (p.w - 0.5);
      const z = p.z + (rng() - 0.5) * (p.d - 0.5);
      // 가로등 발치는 비운다.
      if (lamps.some((l) => Math.hypot(l.x - x, l.z - z) < 0.55)) continue;
      // 도착했을 때 카메라가 서는 북동쪽 모서리는 덤불 없이 낮은 화단만 두어 첫 화면을 가리지 않는다.
      if (x > 12.5 && z < 0.5) continue;
      shrubs.push({ x, y: 0.5, z, scale: lerp(0.36, 0.62, rng()), tint: rng(), spin: rng() * 6.28 });
    }
  }

  // ---------- 비탈의 나무 ----------
  const trees: TreeSpec[] = [];
  for (let attempt = 0; attempt < 2400 && trees.length < 430; attempt++) {
    const angle = rng() * Math.PI * 2;
    const dirX = Math.sin(angle);
    const dirZ = Math.cos(angle);
    const d = 3.2 + Math.pow(rng(), 1.35) * 100;
    const r = floorRadius(dirX, dirZ) + d;
    const x = FLOOR_CENTER.x + dirX * r;
    const z = FLOOR_CENTER.z + dirZ * r;
    const kind = rng();
    const size = rng();
    const tint = rng();
    const y = groundAt(x, z);
    if (y < CITY_Y + 7) continue;
    if (Math.hypot(x - TOWER.x, z - TOWER.z) < 9.5) continue;
    if (Math.hypot(x - PAVILION.x, z - PAVILION.z) < 7) continue;
    const out = outsideFloor(x, z);
    const south = z > FLOOR.maxZ - 2 && Math.abs(x) < 46;
    // 난간 앞(남쪽) 비탈은 야경을 가리지 않도록 가까운 곳을 비우고, 그 아래도 키 작은 나무만 둔다.
    if (south && out < 13) continue;
    const far = out > 30;
    let type: 0 | 1 | 2;
    let scale: number;
    if (south && out < 34) {
      type = kind < 0.6 ? 1 : 2;
      scale = lerp(0.7, 1.0, size);
    } else if (!far && out < 15 && kind < 0.6) {
      // 광장 가까이에는 잎이 높이 달린 소나무를 세워, 카메라가 그 아래로 지나가게 한다.
      type = 0;
      scale = lerp(1.15, 1.6, size);
    } else {
      type = kind < 0.62 ? 1 : 2;
      // 먼 비탈은 큰 나무 몇 그루로 숲의 윤곽만 만든다(그리는 수를 줄이기 위함).
      scale = far ? lerp(1.5, 2.5, size) : lerp(0.95, 1.5, size);
    }
    const gap = far ? 6.5 : type === 0 ? 3.6 : 2.9;
    let crowded = false;
    for (let i = 0; i < trees.length; i++) {
      if (Math.abs(trees[i].x - x) < gap && Math.abs(trees[i].z - z) < gap) {
        crowded = true;
        break;
      }
    }
    if (crowded) continue;
    trees.push({ x, y, z, heading: rng() * Math.PI * 2, type, scale, tint });
  }

  // ---------- 충돌 ----------
  const colliders: CircleCollider[] = [];
  for (const b of benches) {
    colliders.push({ x: b.x - 0.5, z: b.z, r: 0.5 });
    colliders.push({ x: b.x + 0.5, z: b.z, r: 0.5 });
  }
  colliders.push({ x: BINOCULARS.x, z: BINOCULARS.z, r: 0.32 });

  // ---------- 상호작용 ----------
  const viewAnchor: Anchor = { x: -5.5, y: 0, z: 10.25, heading: 0 };
  // 하트의 서쪽에 비스듬히 서서, 화면에서는 하트 오른쪽에 뒷모습이 보인다.
  const lockAnchor: Anchor = { x: 2.0, y: 0, z: 10.1, heading: Math.atan2(HEART.x - 2.0, RAIL_Z - 10.1) };
  const benchSeat = (b: Pose) => ({
    x: b.x + Math.sin(b.heading) * 0.08,
    y: b.y + BENCH_SEAT,
    z: b.z + Math.cos(b.heading) * 0.08,
    heading: b.heading,
  });

  const interactables: Interactable[] = [
    {
      id: "night-view",
      kind: "activity",
      activity: "night-view",
      label: T.view.label,
      exitLabel: T.view.exit,
      // 아래 메뉴의 "야경 감상"으로 멀리서 열었다면, "돌아가기"를 누를 때 누르기 전의 자리로 돌아간다(12차 정정본 v3의 11-6 C).
      returnAfter: true,
      pose: "stand",
      x: viewAnchor.x,
      z: 9.5,
      radius: 2.4,
      anchor: viewAnchor,
      // 난간 위로 실제 서울의 밤(사진)이 넓게 들어오도록 조금 높은 곳에서 지평선 조금 아래를 본다.
      // 좌우로는 사진에 담긴 범위 안에서만 둘러볼 수 있다(화면이 좁은 휴대전화에서 더 많이 돌아간다).
      shot: shotFromWorld(viewAnchor, [-4.9, 3.3, 5.5], [-5, -2.6, 60], {
        fov: 46,
        viewSpan: PHOTO.span - 0.24,
        pitchRange: 0.17,
      }),
    },
    {
      id: "lock-fence",
      kind: "activity",
      activity: "lock-fence",
      label: T.locks.label,
      exitLabel: T.locks.exit,
      pose: "stand",
      x: HEART.x,
      z: 9.3,
      radius: 2.7,
      anchor: lockAnchor,
      // 왼쪽 아래의 작성 창을 피해 하트가 화면 가운데 위쪽에 오도록 살짝 내려다본다.
      // 세로 화면에서도 하트가 잘리지 않도록 멀찍이서 좁은 화각으로 본다.
      shot: shotFromWorld(lockAnchor, [HEART.x + 0.9, 1.65, RAIL_Z - 7.5], [HEART.x + 0.3, 0.46, RAIL_Z], {
        fov: 38,
        yawRange: 0.55,
        pitchRange: 0.3,
      }),
    },
    {
      id: "discover-beyond",
      kind: "action",
      action: "discover-beyond",
      label: T.beyond.label,
      x: BINOCULARS.x,
      z: 9.9,
      radius: 1.8,
    },
    {
      id: "bench-west",
      kind: "seat",
      label: T.bench.label,
      exitLabel: T.bench.exit,
      restingLine: T.bench.restingLine,
      x: benches[0].x,
      z: benches[0].z,
      radius: 2,
      seat: benchSeat(benches[0]),
    },
    {
      id: "bench-east",
      kind: "seat",
      label: T.bench.label,
      exitLabel: T.bench.exit,
      restingLine: T.bench.restingLine,
      x: benches[1].x,
      z: benches[1].z,
      radius: 2,
      seat: benchSeat(benches[1]),
    },
  ];

  function constrain(x: number, z: number, out: XZ): XZ {
    out.x = x < WALK.minX ? WALK.minX : x > WALK.maxX ? WALK.maxX : x;
    out.z = z < WALK.minZ ? WALK.minZ : z > WALK.maxZ ? WALK.maxZ : z;
    return out;
  }

  // 도착하면 왼쪽에 난간과 하트, 오른쪽에 타워가 함께 보이도록 서남서쪽을 향해 선다.
  const spawn = { x: 13, z: -6, heading: -1.08 };

  const runtime: SpaceRuntime = {
    // 17차(지시 12-1): 날다람쥐(남산골 밤주먹)는 광장의 팔각정 쪽 모퉁이에 앉아 있다. 예전 자리(정자 마루)는 걸어서 닿지 않아
    // 멀리서도 "이야기하기"가 떴다. 이제 걸어서 곁에 가야(약 2.6m 안) "말 걸기"가 뜬다. 먼저 날아오지 않는다(처음 한 번의 튜토리얼만).
    squirrel: {
      x: WALK.minX + 1.4,
      z: WALK.minZ + 1.6,
      heading: Math.atan2(1, 0.8),
      rest: "sit",
    },
    // 광장은 평평하다. 카메라도 이 높이를 기준으로 바닥 아래로 내려가지 않는다.
    heightAt: () => 0,
    constrain,
    colliders,
    interactables,
    spawn,
    anchors: {
      view: { x: viewAnchor.x, z: 8.9, heading: 0 },
      locks: { x: HEART.x, z: 8.6, heading: 0 },
      beyond: { x: BINOCULARS.x, z: 9.3, heading: 0 },
      bench: { x: benches[0].x, z: benches[0].z - 1.4, heading: 0 },
      tower: { x: -12, z: 0, heading: -Math.PI / 2 },
    },
  };

  return {
    runtime,
    trees,
    shrubs,
    planters,
    lamps,
    benches,
    railPosts,
    railBars,
    railSpans,
    heartOutline: heart.outline,
    heartWires: heart.wires,
    lockSlots: [...heart.slots, ...ownRailSlots],
    decoLocks,
    publicSlots,
  };
}
