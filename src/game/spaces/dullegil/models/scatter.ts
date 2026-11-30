import * as THREE from "three";
import { mulberry32 } from "@/game/core/math";
import { fuse, grassTuft, lump, paint } from "@/game/core/shapes";

/**
 * 18차 디자인 보완(실제 조형 개선): 숲 바닥의 덤불·바위·풀·들꽃의 모양.
 * 예전에는 정이십면체 하나(덤불), 정십이면체 하나(바위), 원뿔 네 개(풀), 공중에 뜬 팔면체 하나(꽃)였다.
 * 이제 덤불은 덩어리 여러 개가 겹친 포기, 바위는 윗면에 이끼가 앉은 울퉁불퉁한 돌, 풀은 바깥으로 휘는 잎 여러 장,
 * 들꽃은 줄기와 잎, 다섯 장의 꽃잎과 꽃술이 있는 한 송이다.
 * color 는 "밝기와 색조의 배율"이다. 인스턴스 색(덤불의 초록, 바위의 잿빛, 꽃잎 색)에 곱해진다.
 */

type Rgb = readonly [number, number, number];

function recolor(geometry: THREE.BufferGeometry, tone: (p: THREE.Vector3, n: THREE.Vector3) => Rgb): THREE.BufferGeometry {
  const pos = geometry.getAttribute("position");
  const nor = geometry.getAttribute("normal");
  const col = geometry.getAttribute("color") as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i);
    const [r, g, b] = tone(p, n);
    col.setXYZ(i, col.getX(i) * r, col.getY(i) * g, col.getZ(i) * b);
  }
  return geometry;
}

/** 덤불의 잎 뭉치 배치: [x, y, z, 반지름, 납작함]. 바닥(y=0)에 앉아 있고 크기 1 기준이다. */
const BUSHES: readonly (readonly (readonly [number, number, number, number, number])[])[] = [
  // 둥근 포기: 큰 덩어리 하나에 작은 덩어리 셋이 기대어 있다.
  [
    [0, 0.42, 0, 0.62, 0.82],
    [0.5, 0.3, 0.18, 0.42, 0.8],
    [-0.42, 0.28, -0.2, 0.4, 0.8],
    [0.05, 0.26, -0.5, 0.36, 0.8],
  ],
  // 낮고 넓게 퍼진 포기.
  [
    [0.2, 0.34, 0.05, 0.52, 0.7],
    [-0.4, 0.28, 0.2, 0.46, 0.72],
    [0.6, 0.22, -0.25, 0.36, 0.75],
    [-0.15, 0.24, -0.45, 0.38, 0.72],
    [-0.75, 0.18, -0.2, 0.28, 0.8],
  ],
];

/** 덤불 한 포기. 큰 덩어리만 80면, 작은 덩어리는 20면으로 빚어 삼각형을 아낀다. */
export function bushGeometry(variant: number): THREE.BufferGeometry {
  const lobes = BUSHES[variant % BUSHES.length];
  const rng = mulberry32(700 + variant * 13);
  const parts = lobes.map(([x, y, z, r, flatten], i) => {
    const g = lump(800 + variant * 17 + i * 5, { detail: i === 0 ? 1 : 0, jitter: 0.22, squash: [1, flatten, 1], shade: [0.62, 1.12] });
    g.rotateY(rng() * Math.PI * 2);
    g.scale(r, r, r);
    g.translate(x, y, z);
    // 겹친 덩어리마다 색조를 조금 달리한다(연두 쪽, 청록 쪽).
    const tone: Rgb = i % 3 === 1 ? [1.07, 1.06, 0.9] : i % 3 === 2 ? [0.94, 0.98, 1.02] : [1, 1, 1];
    return recolor(g, () => tone);
  });
  return fuse(parts);
}

/** 바위: 납작하고 울퉁불퉁한 돌. 위를 본 면에는 이끼가 앉아 초록빛이 돈다. */
export function rockGeometry(): THREE.BufferGeometry {
  const g = lump(911, { detail: 1, jitter: 0.26, squash: [1, 0.6, 0.86], shade: [0.7, 1.08] });
  return recolor(g, (p, n) => {
    const moss = THREE.MathUtils.smoothstep(n.y, 0.45, 0.85) * THREE.MathUtils.smoothstep(p.y, 0.05, 0.4);
    // 이끼: 붉은빛과 푸른빛을 덜어 내 잿빛 위에 초록이 돈다.
    return [1 - moss * 0.3, 1 + moss * 0.02, 1 - moss * 0.42];
  });
}

/** 풀 한 포기: 뿌리에서 바깥으로 휘어지는 잎 여섯 장(양면으로 그린다). */
export function grassGeometry(): THREE.BufferGeometry {
  return grassTuft(31, 6);
}

/**
 * 들꽃 한 송이: 꽃잎(petals, 인스턴스 색을 받는다)과, 꽃술·줄기·잎(stem, 색을 굽는다).
 * 꽃잎은 다섯 장의 납작한 마름모가 살짝 위로 벌어진 모양이다. 아주 작아서 면을 적게 쓴다(한 송이 22면).
 */
export function flowerGeometry(): { petals: THREE.BufferGeometry; stem: THREE.BufferGeometry } {
  const height = 0.24;
  const petals: number[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    // 꽃잎 하나: 안쪽 끝, 양옆, 바깥 끝의 네 점(마름모). 바깥 끝은 살짝 들린다.
    const at = (r: number, side: number, lift: number) => [c * r - s * side, height + lift, s * r + c * side];
    const inner = at(0.01, 0, 0.004);
    const left = at(0.054, -0.034, 0.014);
    const right = at(0.054, 0.034, 0.014);
    const outer = at(0.096, 0, 0.03);
    petals.push(...inner, ...right, ...left, ...left, ...right, ...outer);
  }
  const petalGeo = new THREE.BufferGeometry();
  petalGeo.setAttribute("position", new THREE.Float32BufferAttribute(petals, 3));
  const petalsPainted = paint(petalGeo, (p) => 0.86 + (p.y - height) * 6);

  // 꽃술: 작은 네모뿔(노란색), 줄기: 세모 기둥(초록), 잎: 줄기 중간의 납작한 마름모.
  const heart = new THREE.ConeGeometry(0.022, 0.026, 4, 1);
  heart.translate(0, height + 0.016, 0);
  const stalk = new THREE.CylinderGeometry(0.006, 0.009, height, 3, 1, true);
  stalk.translate(0, height / 2, 0);
  const leaf = new THREE.BufferGeometry();
  leaf.setAttribute("position", new THREE.Float32BufferAttribute([0, 0.08, 0, 0.035, 0.1, 0.012, 0.075, 0.13, 0, 0, 0.08, 0, 0.075, 0.13, 0, 0.035, 0.1, -0.012], 3));
  const stem = fuse([paint(heart, (_p, n) => 0.95 + n.y * 0.1, "#F2C75C"), paint(stalk, () => 1, "#5E8F4E"), paint(leaf, () => 1.05, "#6FA15A")]);
  return { petals: petalsPainted, stem };
}
