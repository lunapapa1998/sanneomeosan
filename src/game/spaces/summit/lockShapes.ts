import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * 18차 보완(실제 조형 개선): 사랑의 자물쇠의 모양.
 * 예전에는 상자 하나에 반고리 하나였다. 이제 모서리를 깎은 몸통, 몸통에 꽂힌 U자 고리, 열쇠 구멍 판이 있는 자물쇠이고,
 * 하트 모양 몸통이 섞여 있다. 모델 파일 없이 점을 찍어 빚는다.
 *
 * 약속: 기준점(0,0,0)은 고리의 맨 위(걸리는 곳)이고, 앞면은 광장 쪽(-z)을 본다.
 * 돌려주는 도형은 꼭짓점을 나눠 갖지 않고 position·normal·color 를 갖는다(color 는 밝기의 배율).
 */

export const SHACKLE_Y = -0.046;
export const SHACKLE_R = 0.036;
export const SHACKLE_TUBE = 0.0095;
export const BODY_TOP = SHACKLE_Y - 0.012;
export const BODY_H = 0.105;
export const BODY_W = 0.125;
export const BODY_D = 0.045;
/** 자물쇠가 걸리는 줄은 고리의 안쪽 맨 위에 닿는다. 줄의 높이에서 기준점까지의 거리. */
export const HOOK = SHACKLE_TUBE * 2 + 0.002;
/** 열쇠 구멍이 놓이는 높이(두 몸통 모두 이 높이에 면이 있다). */
const KEY_Y = BODY_TOP - BODY_H * 0.56;

type P2 = readonly [number, number];

/** 스스로 빛나는 재질(내 자물쇠·공개 자물쇠)에 쓰는 면의 밝기. 앞면은 고른 색 그대로, 깎인 윗모서리는 반짝이고 아랫면은 그늘진다. */
export function vivid(normal: THREE.Vector3): number {
  return THREE.MathUtils.clamp(0.78 + 0.24 * Math.max(0, -normal.z) + (normal.y > 0 ? 0.3 : 0.2) * normal.y - 0.08 * Math.max(0, normal.z), 0.55, 1.16);
}

/** 장면의 빛을 받는 재질(장식 자물쇠)에 쓰는 면의 밝기. 빛이 따로 계산되므로 차이를 작게 둔다. */
export function soft(normal: THREE.Vector3): number {
  return 0.94 + 0.1 * Math.max(0, normal.y) + 0.04 * Math.max(0, -normal.z);
}

/** 삼각형 목록으로 도형을 만들고, 면의 방향으로 밝기를 칠한다. */
function finish(list: number[], shade: (normal: THREE.Vector3) => number, tint: THREE.ColorRepresentation = "#ffffff"): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(list, 3));
  return shadeFaces(g, shade, tint);
}

/** 면마다(삼각형마다) 하나의 밝기를 칠한다. 각진 면이 또렷하게 나뉜다. */
export function shadeFaces(source: THREE.BufferGeometry, shade: (normal: THREE.Vector3) => number, tint: THREE.ColorRepresentation = "#ffffff"): THREE.BufferGeometry {
  const g = source.index ? source.toNonIndexed() : source;
  g.deleteAttribute("uv");
  g.computeVertexNormals();
  const pos = g.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  const color = new THREE.Color(tint);
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    n.subVectors(b, a).cross(c.sub(a)).normalize();
    const k = shade(n);
    for (let q = 0; q < 3; q++) colors.set([color.r * k, color.g * k, color.b * k], (i + q) * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

/**
 * 윤곽(앞에서 본 모양, 시계 반대 방향)을 두께 depth 로 세운 몸통. 앞 가장자리를 bevel 만큼 깎는다.
 * dome 을 주면 앞면 가운데가 그만큼 볼록하다(하트의 통통한 앞면). 뒷면은 평평하다.
 */
function slab(outline: readonly P2[], center: P2, depth: number, bevel: number, dome: number, shade: (normal: THREE.Vector3) => number): THREE.BufferGeometry {
  const front = -depth / 2;
  const back = depth / 2;
  const list: number[] = [];
  const n = outline.length;
  // 앞면은 윤곽을 조금 줄인 모양이고, 그 둘레가 비스듬히 깎인 모서리가 된다.
  const inner = outline.map(([x, y]) => {
    const dx = x - center[0];
    const dy = y - center[1];
    const d = Math.hypot(dx, dy) || 1;
    return [x - (dx / d) * bevel * 1.3, y - (dy / d) * bevel * 1.3] as P2;
  });
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ax, ay] = outline[i];
    const [bx, by] = outline[j];
    const [ix, iy] = inner[i];
    const [jx, jy] = inner[j];
    // 앞면(-z 를 본다): 앞에서 보면 시계 방향.
    list.push(center[0], center[1], front - dome, jx, jy, front, ix, iy, front);
    // 깎인 모서리.
    list.push(ix, iy, front, jx, jy, front, ax, ay, front + bevel, jx, jy, front, bx, by, front + bevel, ax, ay, front + bevel);
    // 옆면.
    list.push(ax, ay, front + bevel, bx, by, front + bevel, ax, ay, back, bx, by, front + bevel, bx, by, back, ax, ay, back);
    // 뒷면.
    list.push(center[0], center[1], back, ax, ay, back, bx, by, back);
  }
  return finish(list, shade);
}

/** 네모난 자물쇠 몸통: 네 귀를 깎고 앞 가장자리를 비스듬히 다듬었다. */
export function padlockBody(shade: (normal: THREE.Vector3) => number): THREE.BufferGeometry {
  const w = BODY_W / 2;
  const top = BODY_TOP;
  const bottom = BODY_TOP - BODY_H;
  const c = 0.017;
  // 아래쪽 귀를 조금 더 크게 깎아 둥근 자물쇠의 인상을 낸다.
  const d = 0.026;
  const outline: P2[] = [
    [-w + c, top],
    [-w, top - c],
    [-w, bottom + d],
    [-w + d, bottom],
    [w - d, bottom],
    [w, bottom + d],
    [w, top - c],
    [w - c, top],
  ];
  return slab(outline, [0, (top + bottom) / 2], BODY_D, 0.009, 0, shade);
}

/** 하트 모양 몸통. 두 봉우리가 고리의 두 다리 바로 아래에 온다. points 가 클수록 윤곽이 부드럽다. */
export function heartBody(shade: (normal: THREE.Vector3) => number, points = 16): THREE.BufferGeometry {
  const scale = 0.0046;
  // 하트의 가장 높은 곳(봉우리, 약 11.9)이 몸통 위쪽보다 살짝 올라와 고리의 다리를 받는다.
  const lift = BODY_TOP + 0.006 - 11.9 * scale;
  const outline: P2[] = [];
  for (let i = 0; i < points; i++) {
    // 앞에서 보아 시계 반대 방향이 되게 거꾸로 돈다.
    const t = -((i + 0.5) / points) * Math.PI * 2;
    outline.push([
      16 * Math.pow(Math.sin(t), 3) * scale,
      (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * scale + lift,
    ]);
  }
  return slab(outline, [0, lift - 1.5 * scale], BODY_D * 0.94, 0.008, 0.008, shade);
}

/**
 * U자 고리: 반원과 몸통에 꽂히는 두 다리. radial 은 굵기를 이루는 면의 수(많이 거는 장식은 3, 가까이 보는 것은 5).
 */
export function shackle(shade: (normal: THREE.Vector3) => number, radial = 5, arc = 7, tint: THREE.ColorRepresentation = "#ffffff"): THREE.BufferGeometry {
  const bend = new THREE.TorusGeometry(SHACKLE_R, SHACKLE_TUBE, radial, arc, Math.PI);
  bend.translate(0, SHACKLE_Y, 0);
  const parts = [shadeFaces(bend, shade, tint)];
  const length = SHACKLE_Y - BODY_TOP + 0.01;
  for (const side of [-1, 1]) {
    const leg = new THREE.CylinderGeometry(SHACKLE_TUBE, SHACKLE_TUBE, length, radial, 1, true);
    leg.translate(SHACKLE_R * side, SHACKLE_Y - length / 2, 0);
    parts.push(shadeFaces(leg, shade, tint));
  }
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

/** 열쇠 구멍: 밝은 둥근 판 위에 어두운 구멍과 홈. 내 자물쇠의 표시다. */
export function keyPlate(plateTint: THREE.ColorRepresentation, holeTint: THREE.ColorRepresentation): THREE.BufferGeometry {
  const z = -BODY_D / 2 - 0.009;
  const plate = new THREE.CylinderGeometry(0.023, 0.026, 0.006, 8);
  plate.rotateX(Math.PI / 2);
  plate.translate(0, KEY_Y, z + 0.003);
  const hole = new THREE.CylinderGeometry(0.0085, 0.0085, 0.004, 6);
  hole.rotateX(Math.PI / 2);
  hole.translate(0, KEY_Y + 0.006, z - 0.001);
  const slot = new THREE.BoxGeometry(0.007, 0.02, 0.004);
  slot.translate(0, KEY_Y - 0.007, z - 0.001);
  const flat = () => 1;
  const parts = [shadeFaces(plate, (n) => 0.86 + 0.14 * Math.max(0, -n.z), plateTint), shadeFaces(hole, flat, holeTint), shadeFaces(slot, flat, holeTint)];
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

/** 여러 도형을 하나로 잇고 원래 것은 정리한다(모두 shadeFaces 를 거친 도형이어야 한다). */
export function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

/** 글자에서 고른 숫자(0..1)를 얻는다. 같은 자물쇠는 언제나 같은 모양으로 걸린다. */
export function hashOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}
