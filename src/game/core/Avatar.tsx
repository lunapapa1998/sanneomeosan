"use client";

import { useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { DEFAULT_HEART, type EyeStage, type HatId } from "@/lib/traveler";
import { lerp } from "./math";
import type { FloorPose } from "./types";
import { avatarMaterial } from "./avatar/build";
import { bodyParts, HEAD_Y, SHOE_DROP, SHOE_HALF_WIDTH, SHOE_HEEL_Z, SHOE_TOE_Z, TORSO_X } from "./avatar/body";
import { Cane, type CaneColors } from "./avatar/Cane";
import { Blush, Eyes, Mouth } from "./avatar/face";
import { Hat } from "./avatar/hats";
import { Pencil, PropItem } from "./avatar/props";
import { ShirtPrint } from "./avatar/print";

export type { CaneColors };

/**
 * 작은 여행자(LITTLE TRAVELER). 산넘어산의 모든 방문객이 쓰는 하나의 모델이다.
 * 하얗고 둥근 머리와 몸, 짧고 통통한 팔다리, 반팔 티셔츠와 반바지. 코·입·머리카락은 없다.
 * 모델은 하나뿐이고 티셔츠 색과 글자, 하트 색, 눈 모양, 머리 장식만 바뀐다(다른 여행자를 그릴 때도 같은 모델을 쓴다).
 * 눈 모양은 서울에 대한 호기심을 뜻하며 시각 능력과는 무관하다.
 * 앞쪽은 +z 방향.
 *
 * 18차: 모양은 avatar/ 폴더로 나눠 다시 빚었다(몸 body.ts, 얼굴 face.tsx, 머리 장식 hats.tsx, 소품 props.tsx, 흰지팡이 Cane.tsx,
 * 티셔츠 글자 print.tsx). 키·엉덩이 높이·머리의 자리와 크기, 앉고 눕고 바닥에 앉는 자세의 각도는 예전과 같다.
 * 이 파일에는 움직임만 남겼다: 발뒤꿈치부터 딛는 걸음, 반대로 흔드는 팔, 달릴 때의 기울기와 튐,
 * 서 있을 때의 숨·무게 옮기기·두리번거림, 앉은 발의 까딱임, 읽기·쓰기·찍기의 손 모양.
 */

export interface AvatarMotion {
  /** 걸음 주기(라디안, 계속 증가). */
  phase: number;
  /** 0 = 서 있음, 1 = 걷는 중. */
  moving: number;
  /** 0 = 서 있음, 1 = 앉음. */
  sit: number;
  /** 0 = 서 있음, 1 = 누움. */
  lie: number;
  /** 누울 때 등이 세워진 각도. 다리는 이만큼 접혀 수평으로 놓인다. */
  recline: number;
  /** 0 = 서 있음, 1 = 바닥에 앉음(명상 자세, 16차). */
  floor?: number;
  /** 바닥에 앉는 자세. floor 가 0보다 클 때만 쓴다. */
  floorPose?: FloorPose;
  /** 지금 손에 든 행동 소품. 없으면 빈손. */
  prop?: HandProp | null;
  /**
   * 18h: 서 있는 자리의 땅 기울기(몸 기준, 1m 갈 때 오르는 높이). slopeX 는 몸의 +x(왼쪽) 쪽, slopeZ 는 앞(+z) 쪽.
   * 비탈에서 발바닥을 땅에 맞춰 눕히고, 오르막 쪽 발이 땅에 잠기지 않게 한다. 없으면 평평한 땅으로 본다(다른 여행자, 미리보기).
   */
  slopeX?: number;
  slopeZ?: number;
}

/** 손에 드는 행동 소품. 수집품이 아니라 누구나 처음부터 쓰는 것이다. */
export type HandProp = "book" | "camera" | "postcard" | "pencil";

/** 엉덩이 높이. 앉을 때 좌판에 맞추는 기준. */
export const AVATAR_HIP = 0.36;
/** 침대의자는 엉덩이가 발에서 0.7 떨어진 몸에 맞춰 만들었다. 누울 때 그만큼 몸을 올려 엉덩이를 같은 자리에 둔다. */
const LIE_SHIFT = 0.7 - AVATAR_HIP;
/** 누웠을 때 다리가 수평보다 아래로 처지는 각도. */
const LIE_LEG_DROOP = 0.17;
/** 바닥에 앉을 때 몸을 내리는 높이: 엉덩이가 땅에 닿을 만큼(다리 두께는 남긴다). */
const FLOOR_DROP = AVATAR_HIP - 0.13;
/**
 * 바닥 명상 자세의 관절 각도(라디안, 16차). 무릎과 팔꿈치가 없는 몸이라 다리와 팔 한 마디의 방향으로 자세를 그린다.
 * legX: 다리를 앞으로 드는 각(-π/2 이 수평), legZ: 다리를 안쪽으로 모으는 각(왼다리 기준, 오른다리는 반대),
 * armX: 팔을 앞(-)·뒤(+)로, armZ: 팔을 바깥으로 벌리는 각(왼팔 기준), lean: 몸을 앞(+)·뒤(-)로, head: 고개(+ 숙임, - 듦).
 */
const FLOOR_SHAPE: Record<FloorPose, { legX: number; legZ: number; legFwd: number; armX: number; armZ: number; lean: number; head: number }> = {
  // 편하게 앉기: 두 다리를 앞으로 나란히 쭉(벌리지 않는다), 팔은 몸 뒤의 바닥을 짚고, 상체를 살짝 뒤로.
  // 17차: 정면 3/4 구도에서 팔이 뒤를 짚는 것이 보이도록 팔을 더 뒤로, 상체를 조금 더 젖힘.
  relax: { legX: -1.5, legZ: 0, legFwd: 0.05, armX: 0.95, armZ: 0.38, lean: -0.3, head: -0.02 },
  // 가부좌: 무릎을 양옆으로 내고 발을 앞에 모은 실루엣. 손은 무릎 위에, 상체는 편하게 세운다.
  // 17차: 무릎을 양옆으로 더 벌려 무릎 감싸 안기와 구분되게.
  lotus: { legX: -1.48, legZ: 0.72, legFwd: 0.1, armX: -0.5, armZ: 0.28, lean: 0, head: 0.03 },
  // 무릎 감싸 안기: 다리를 앞으로 비스듬히 세우고 두 팔을 앞으로 모아 감싼다. 등을 웅크리지 않고 고개는 살짝 든다.
  hug: { legX: -1.95, legZ: -0.05, legFwd: 0.17, armX: -1.28, armZ: -0.3, lean: -0.04, head: -0.12 },
};

const SIT_LEG = -1.42;
/** 다리의 발목 자리(다리 기준). 운동화는 여기를 축으로 앞뒤로 젖혀진다. */
const ANKLE_Y = -0.26;

/**
 * 18차: 소품을 들 때 두 팔의 각도(왼팔 기준 [앞뒤 x, 벌림 z]. 오른팔은 z 의 부호가 반대).
 * 짧은 팔과 둥근 배 때문에 손이 몸 앞으로 멀리 나가지 못한다. 손이 소품의 아래 모서리나 옆을 잡도록 각도와 소품의 자리를 함께 맞췄다.
 */
const HOLD: Record<HandProp, { left: [number, number]; right: [number, number] }> = {
  book: { left: [-0.93, -0.22], right: [-0.93, -0.22] },
  camera: { left: [-1.41, -0.47], right: [-1.41, -0.47] },
  postcard: { left: [-0.99, -0.36], right: [-0.99, -0.36] },
  // 필기: 왼손은 공책의 왼쪽을 누르고, 오른손은 조금 더 안쪽으로 들어와 연필을 쥔다.
  pencil: { left: [-0.87, -0.32], right: [-1.0, -0.41] },
};

/** 소품이 몸 앞에 놓이는 자리와 기울기(몸 기준). 속지·그림·화면은 여행자 쪽(-z)을 본다. */
const PROP_SEAT: Record<"book" | "camera" | "postcard" | "notebook", { position: [number, number, number]; rotation: [number, number, number] }> = {
  book: { position: [0, 0.66, 0.42], rotation: [0.95, 0, 0] },
  camera: { position: [0, 0.78, 0.395], rotation: [-0.04, 0, 0] },
  postcard: { position: [0, 0.68, 0.44], rotation: [0.9, 0, 0] },
  notebook: { position: [0, 0.62, 0.47], rotation: [1.2, 0, 0] },
};

let skinCache: THREE.MeshLambertMaterial | null = null;
const clothCache = new Map<string, THREE.MeshLambertMaterial>();
/** 몸(살갗·반바지·운동화)은 색을 꼭짓점에 구워 두어 모든 여행자가 재질 하나를 나눠 쓴다. 운동화는 반바지 색 계열이다(18h, avatar/body.ts). */
function skinMaterial(): THREE.MeshLambertMaterial {
  if (!skinCache) skinCache = avatarMaterial("#ffffff");
  return skinCache;
}
let hairCache: THREE.MeshLambertMaterial | null = null;
/** 머리카락(2026-12-03 리디자인): 머리를 감싼 껍질이라 아래 가장자리에서 안쪽 면이 보일 수 있어 양면으로 그린다. */
function hairMaterial(): THREE.MeshLambertMaterial {
  if (!hairCache) hairCache = avatarMaterial("#ffffff", { side: THREE.DoubleSide });
  return hairCache;
}
/** 티셔츠(몸통·소매·깃)는 고른 색 하나에 접힌 곳의 그늘만 꼭짓점에 굽는다. 색마다 재질을 하나씩 나눠 쓴다. */
function clothMaterial(color: string): THREE.MeshLambertMaterial {
  let m = clothCache.get(color);
  if (!m) {
    m = avatarMaterial(color);
    clothCache.set(color, m);
  }
  return m;
}

const smooth = THREE.MathUtils.smoothstep;

/** 데크 가장자리처럼 높이가 뚝 끊기는 곳에서 발이 곤두서지 않게, 따르는 기울기는 이만큼까지만. */
function clampSlope(v: number): number {
  return Math.max(-0.45, Math.min(0.45, v));
}

/** 운동화 밑창에서 땅에 닿는지 살피는 점(발 기준): 뒤꿈치, 앞코, 볼의 양옆. */
const SOLE_POINTS: readonly (readonly [number, number])[] = [
  [0, SHOE_HEEL_Z],
  [0, SHOE_TOE_Z],
  [SHOE_HALF_WIDTH * 0.9, 0.045],
  [-SHOE_HALF_WIDTH * 0.9, 0.045],
];
const _ankle = new THREE.Vector3();
const _sole = new THREE.Vector3();

/**
 * 18h(지시 7: 신발이 흙에 잠김): 서 있거나 걷는 발을 땅 위에 놓는다. 몸의 원점(두 발 사이)이 땅 높이이고,
 * 땅은 그 점을 지나는 기울어진 평면(gx, gz)으로 본다.
 * 1) 발목 아래의 땅 높이만큼 다리를 올리거나 내린다(비탈에서 오르막 쪽 발은 올라가고 내리막 쪽 발은 내려가 땅을 딛는다).
 * 2) 그래도 밑창의 어느 점이 땅보다 낮으면 그만큼 다리를 들어 올린다. 걸음에서 뒤로 차는 발의 앞코가
 *    땅을 2~4cm 파고들던 것(무릎 없는 다리를 통째로 돌리기 때문)도 여기서 막는다. 떠 있는 발(앞으로 내딛는 중)은 끌어내리지 않는다.
 * upright 가 0에 가까우면(앉거나 눕는 중) 거의 손대지 않는다.
 */
function groundFoot(leg: THREE.Object3D, foot: THREE.Object3D, gx: number, gz: number, upright: number): void {
  leg.updateMatrix();
  _ankle.set(0, ANKLE_Y, 0).applyMatrix4(leg.matrix);
  leg.position.y += (gx * _ankle.x + gz * _ankle.z) * upright;
  leg.updateMatrix();
  foot.updateMatrix();
  let need = 0;
  for (const [x, z] of SOLE_POINTS) {
    _sole.set(x, -SHOE_DROP, z).applyMatrix4(foot.matrix).applyMatrix4(leg.matrix);
    need = Math.max(need, gx * _sole.x + gz * _sole.z - _sole.y);
  }
  if (need > 0) leg.position.y += need * upright;
}

export interface AvatarProps {
  /** 티셔츠 색. */
  outfit: string;
  motion: RefObject<AvatarMotion>;
  eyes?: EyeStage;
  hat?: HatId | null;
  cane?: CaneColors | null;
  /** 티셔츠 하트의 색. */
  heart?: string;
  /** 티셔츠 앞에 적히는 지역 이름("I ♥ 남산"의 남산). 없으면 글자를 붙이지 않는다. */
  word?: string;
  /** 티셔츠 뒤에 적히는 여행자의 이름. */
  name?: string;
}

export function Avatar({ outfit, motion, eyes = 0, hat = null, cane, heart = DEFAULT_HEART, word, name = "" }: AvatarProps) {
  const parts = useMemo(() => bodyParts(), []);
  const skin = useMemo(() => skinMaterial(), []);
  const hairMat = useMemo(() => hairMaterial(), []);
  const cloth = useMemo(() => clothMaterial(outfit), [outfit]);
  const caneSwing = useRef<THREE.Group>(null);
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const footL = useRef<THREE.Group>(null);
  const footR = useRef<THREE.Group>(null);
  const book = useRef<THREE.Group>(null);
  const camera = useRef<THREE.Group>(null);
  const notebook = useRef<THREE.Group>(null);
  const pencil = useRef<THREE.Group>(null);
  const postcard = useRef<THREE.Group>(null);
  /** 소품을 드는 정도(0 = 빈손, 1 = 두 손으로 듦), 마지막으로 든 소품, 지금 팔의 각도(소품이 바뀔 때 부드럽게 옮겨 간다). */
  const hold = useRef({ amount: 0, last: null as HandProp | null, left: [-0.93, -0.22] as [number, number], right: [-0.93, -0.22] as [number, number] });
  const eyesRef = useRef<THREE.Group>(null);
  /**
   * 눈 깜빡임(16차)과 두리번거림(18차). 몇 초에 한 번 0.14초 동안 눈을 감았다 뜨고,
   * 가만히 서 있으면 가끔 고개를 한쪽으로 돌려 둘러본다. 여행자마다 박자가 조금씩 다르다(첫 장면에서 정한다).
   */
  const rhythm = useRef({ seeded: false, blink: 2.5, glanceAt: 5, glanceUntil: 0, glanceTo: 0, glance: 0 });

  useFrame(({ clock }, rawDt) => {
    const m = motion.current;
    if (!m) return;
    const t = clock.elapsedTime;
    const dt = Math.min(rawDt, 0.05);
    const r = rhythm.current;
    if (!r.seeded) {
      r.seeded = true;
      r.blink = t + 1 + Math.random() * 3;
      r.glanceAt = t + 3 + Math.random() * 5;
    }
    const floor = m.floor ?? 0;
    const sit = m.sit;
    const lie = m.lie;
    /** 서 있는 정도(앉거나 눕거나 바닥에 앉으면 0). */
    const upright = (1 - lie) * (1 - sit) * (1 - floor);
    const walk = Math.min(m.moving, 1.3) * upright;
    const stride = Math.min(walk, 1);
    /** 달리기(걷는 속도를 넘을 때): 몸을 더 숙이고, 더 높이 튀고, 팔을 더 크게. */
    const run = smooth(m.moving, 1.02, 1.32) * upright;
    /** 가만히 서 있는 정도. */
    const idle = Math.max(0, 1 - m.moving * 2) * upright;
    const sin = Math.sin(m.phase);
    const cos = Math.cos(m.phase);
    const swing = sin * 0.7 * walk;
    const fp = FLOOR_SHAPE[m.floorPose ?? "relax"];

    // 소품을 들면 두 팔을 앞으로 모아 올린다. 내려놓을 때는 작아지며 사라진다.
    const h = hold.current;
    const want = m.prop ?? null;
    if (want) h.last = want;
    h.amount = lerp(h.amount, want ? 1 : 0, 0.14);
    if (h.last) {
      const target = HOLD[h.last];
      for (const i of [0, 1] as const) {
        h.left[i] = lerp(h.left[i], target.left[i], 0.18);
        h.right[i] = lerp(h.right[i], target.right[i], 0.18);
      }
    }
    const holding = h.amount;

    // 바닥에 앉으면 엉덩이가 땅에 닿을 만큼 몸 전체를 내린다.
    if (root.current) root.current.position.y = LIE_SHIFT * lie - FLOOR_DROP * floor;

    // 다리: 걸을 때는 앞으로 나가는 다리를 살짝 들어 올려(무릎이 없는 다리가 땅을 끌지 않게) 내딛는다.
    // 누우면 다리를 앞으로 뻗어 발받침에 얹는다(수평에서 살짝 아래로). 앉아 쉴 때는 발끝을 아주 조금 까딱인다.
    const lieLeg = -m.recline + LIE_LEG_DROOP;
    const restful = sit * (1 - lie) * (1 - holding);
    // 18h: 서 있거나 걸을 때만 땅의 기울기를 따른다(앉고 눕는 자세는 좌판과 바닥에 맞춰 둔 그대로).
    const gx = clampSlope(m.slopeX ?? 0) * upright;
    const gz = clampSlope(m.slopeZ ?? 0) * upright;
    for (const [leg, foot, side] of [
      [legL.current, footL.current, 1],
      [legR.current, footR.current, -1],
    ] as const) {
      const legSwing = swing * side;
      // 앞으로 나가는 중인 다리(각이 줄어드는 쪽)만 든다.
      const lift = Math.max(0, -cos * side) * stride;
      const dangle = Math.sin(t * 1.3 + (side > 0 ? 0 : 2.4)) * 0.05 * restful;
      if (leg) {
        leg.rotation.x = lerp(lerp(lerp(legSwing, SIT_LEG + dangle, sit), lieLeg, lie), fp.legX, floor);
        leg.rotation.z = fp.legZ * floor * side + 0.035 * sit * side * (1 - floor);
        // 둥근 몸통에 다리가 묻히지 않게, 바닥에 앉을 때는 다리의 뿌리를 조금 앞으로 낸다.
        leg.position.z = fp.legFwd * floor;
        leg.position.y = AVATAR_HIP + lift * (0.035 + run * 0.03);
      }
      if (foot) {
        // 발뒤꿈치부터 딛기: 앞에 내디딘 발은 발끝이 들리고, 뒤에서 떼는 발은 뒤꿈치가 들린다.
        // 다리가 기운 만큼을 반쯤 되돌려 발바닥이 땅과 비슷하게 눕고, 공중에서는 발끝을 조금 든다.
        const step = (-legSwing * 0.45 - lift * 0.22) * Math.min(walk, 1);
        // 18h: 비탈에서는 발바닥을 땅의 기울기만큼 눕힌다(오르막이면 앞코를 들고, 옆으로 기운 땅이면 발도 옆으로).
        foot.rotation.x = step + Math.sin(t * 1.6 + side) * 0.06 * restful - Math.atan(gz);
        foot.rotation.z = Math.atan(gx);
      }
      if (leg && foot && upright > 0.01) groundFoot(leg, foot, gx, gz, upright);
    }

    // 팔: 다리와 반대로 흔든다. 달릴 때는 팔을 조금 벌리고 앞으로 당겨 더 크게 흔든다.
    const armSwing = -swing * lerp(0.9, 1.15, run);
    const armOut = 0.26 + lie * 0.1 + run * 0.16 + Math.sin(t * 1.7) * 0.012 * idle;
    if (armL.current) {
      armL.current.rotation.x = lerp(lerp(lerp(armSwing - run * 0.25, -0.5, sit), -0.3, lie), fp.armX, floor);
      armL.current.rotation.z = lerp(armOut, fp.armZ, floor);
    }
    if (armR.current) {
      // 흰지팡이를 든 팔은 앞으로 내밀고, 걸을 때 지팡이 끝이 좌우로 길을 살핀다.
      armR.current.rotation.x = lerp(lerp(lerp(cane ? -0.35 : -armSwing - run * 0.25, -0.5, sit), -0.3, lie), fp.armX, floor);
      armR.current.rotation.z = lerp(-armOut, -fp.armZ, floor);
    }
    if (holding > 0.01) {
      for (const [arm, angles, side] of [
        [armL.current, h.left, 1],
        [armR.current, h.right, -1],
      ] as const) {
        if (!arm) continue;
        arm.rotation.x = lerp(arm.rotation.x, angles[0], holding);
        arm.rotation.z = lerp(arm.rotation.z, angles[1] * side, holding);
      }
      // 필기: 오른팔(연필을 든 손)이 작게 오가며 적는다. 왼손은 공책을 누른다.
      if (h.last === "pencil" && armR.current) {
        armR.current.rotation.x += Math.sin(t * 7.5) * 0.04 * holding;
        armR.current.rotation.z += Math.sin(t * 3.1) * 0.05 * holding;
      }
      // 18차: 책 읽기. 몇 초에 한 번 오른손으로 책장을 넘긴다(0.8초 동안 팔을 안쪽으로 쓸어 넘김).
      if (h.last === "book" && armR.current) {
        const page = (t % 7.5) / 7.5;
        const turn = page > 0.89 ? Math.sin(((page - 0.89) / 0.11) * Math.PI) : 0;
        armR.current.rotation.z += turn * 0.42 * holding;
        armR.current.rotation.x += turn * 0.12 * holding;
      }
    }
    // 사진 찍기: 몇 초에 한 번 셔터를 누르듯 카메라와 두 손이 살짝 내려갔다 올라온다.
    const shutter = t % 3.4;
    const click = h.last === "camera" && shutter < 0.26 ? Math.sin((shutter / 0.26) * Math.PI) * holding : 0;
    if (click > 0) {
      if (armL.current) armL.current.rotation.x += click * 0.05;
      if (armR.current) armR.current.rotation.x += click * 0.05;
    }
    // 18차: 바닥에 앉아 명상할 때는 숨이 느리고 깊어진다. 숨을 들이쉴 때 어깨(팔)가 살짝 올라간다.
    const deep = Math.sin(t * 0.9) * floor;
    if (armL.current) armL.current.rotation.z += deep * 0.03;
    if (armR.current) armR.current.rotation.z -= deep * 0.03;

    for (const [item, id, seat] of [
      [book.current, "book", PROP_SEAT.book],
      [camera.current, "camera", PROP_SEAT.camera],
      [postcard.current, "postcard", PROP_SEAT.postcard],
      [notebook.current, "pencil", PROP_SEAT.notebook],
    ] as const) {
      if (!item) continue;
      item.visible = h.last === id && holding > 0.03;
      // 소품은 제자리에서 커지며 나타난다(손에서 꺼내 드는 느낌).
      item.scale.setScalar(Math.max(holding, 0.001));
      item.position.y = seat.position[1] - (id === "camera" ? click * 0.012 : 0);
    }
    if (pencil.current) {
      pencil.current.visible = h.last === "pencil" && holding > 0.03;
      pencil.current.scale.setScalar(Math.max(holding, 0.001));
    }
    if (caneSwing.current) caneSwing.current.rotation.z = sin * 0.26 * walk;

    if (eyesRef.current) {
      if (t > r.blink + 0.14) r.blink = t + 2.6 + Math.random() * 3.4;
      eyesRef.current.scale.y = t > r.blink ? 0.12 : 1;
    }
    // 두리번거림: 가만히 서서 빈손일 때만. 고개를 돌린 쪽으로 아주 조금 갸웃한다.
    if (t > r.glanceAt) {
      r.glanceTo = (Math.random() < 0.5 ? -1 : 1) * (0.28 + Math.random() * 0.22);
      r.glanceUntil = t + 1.1 + Math.random() * 1.2;
      r.glanceAt = r.glanceUntil + 4 + Math.random() * 6;
    }
    const looking = (t < r.glanceUntil ? r.glanceTo : 0) * idle * (1 - holding);
    r.glance += (looking - r.glance) * (1 - Math.exp(-4 * dt));

    // 걸을 때 어깨가 팔을 따라 조금 비틀리고, 고개는 그만큼 되돌려 앞을 본다.
    const twist = -sin * 0.07 * stride;
    if (body.current) {
      // 통통 튀는 걸음: 발을 디딜 때마다 몸이 살짝 떠오르고 눌린다. 달리면 더 높이 튄다.
      const bounce = Math.abs(sin);
      body.current.position.y = bounce * (0.075 * stride + 0.04 * run);
      // 가만히 서 있으면 아주 천천히 무게를 한쪽 발로 옮긴다.
      body.current.position.x = Math.sin(t * 0.55) * 0.012 * idle;
      // 가만히 있을 때는 숨 쉬듯 아주 조금 움직이고, 누우면 그 숨이 느리고 깊어진다.
      body.current.scale.y = 1 + (bounce - 0.5) * 0.045 * walk + Math.sin(t * lerp(1.7, 1.1, lie)) * lerp(0.008, 0.014, lie) * (1 - floor) + deep * 0.016;
      body.current.rotation.x = lerp(lerp(0.06 * walk + 0.12 * run, -0.04, sit), fp.lean, floor);
      body.current.rotation.z = cos * 0.045 * walk + Math.sin(t * 0.55) * 0.02 * idle;
      body.current.rotation.y = twist;
    }
    if (head.current) {
      // 18차: 책을 읽거나 적거나 엽서를 볼 때는 고개를 조금 숙이고, 줄을 따라 천천히 끄덕이듯 내려간다.
      const reading = h.last === "book" || h.last === "pencil" || h.last === "postcard" ? holding : 0;
      const nod = Math.cos(m.phase * 2) * 0.025 * stride;
      head.current.rotation.x =
        Math.sin(t * 0.6) * 0.02 - sit * 0.05 + fp.head * floor + reading * (0.1 + Math.sin(t * 0.9) * 0.025) + nod - run * 0.08 + deep * 0.012;
      head.current.rotation.y = Math.sin(t * 0.23) * 0.06 * (1 - walk * 0.8) * (1 - reading * 0.6) - twist * 0.85 + r.glance;
      head.current.rotation.z = -r.glance * 0.18 + lie * 0.05;
    }
  });

  return (
    <group ref={root}>
      <group ref={body}>
        {/* 반바지의 엉덩이(허리 밴드)와 티셔츠(몸통과 깃) */}
        <mesh geometry={parts.hips} material={skin} castShadow dispose={null} />
        <mesh geometry={parts.shirt} material={cloth} castShadow dispose={null} />
        {word && <ShirtPrint word={word} heart={heart} outfit={outfit} name={name} />}
        <PropItem ref={book} id="book" position={PROP_SEAT.book.position} rotation={PROP_SEAT.book.rotation} />
        <PropItem ref={camera} id="camera" position={PROP_SEAT.camera.position} rotation={PROP_SEAT.camera.rotation} />
        <PropItem ref={postcard} id="postcard" position={PROP_SEAT.postcard.position} rotation={PROP_SEAT.postcard.rotation} />
        <PropItem ref={notebook} id="notebook" position={PROP_SEAT.notebook.position} rotation={PROP_SEAT.notebook.rotation} />

        {/* 머리 */}
        <group ref={head} position={[0, HEAD_Y, 0]}>
          <mesh geometry={parts.head} material={skin} castShadow dispose={null} />
          <mesh geometry={parts.hair} material={hairMat} castShadow dispose={null} />
          <Eyes ref={eyesRef} stage={eyes} />
          <Mouth />
          <Blush />
          {hat && <Hat id={hat} />}
        </group>

        {/* 팔: 열린 반소매, 짧은 팔과 엄지가 있는 손 */}
        {[
          { side: 1, arm: armL },
          { side: -1, arm: armR },
        ].map(({ side, arm }) => (
          <group key={side} ref={arm} position={[0.37 * TORSO_X * side + 0.03 * side, 0.8, 0]}>
            <mesh geometry={parts.sleeve[side]} material={cloth} castShadow dispose={null} />
            <mesh geometry={parts.arm[side]} material={skin} castShadow dispose={null} />
            {side === -1 && <Pencil ref={pencil} position={[-0.01, -0.345, -0.02]} rotation={[0.5, 0, 0.35]} />}
            {side === -1 && cane && <Cane colors={cane} swing={caneSwing} />}
          </group>
        ))}
      </group>

      {/* 다리: 반바지 밑단, 짧고 통통한 다리, 운동화(발목을 축으로 젖혀진다) */}
      {[
        { side: 1, leg: legL, foot: footL },
        { side: -1, leg: legR, foot: footR },
      ].map(({ side, leg, foot }) => (
        <group key={side} ref={leg} position={[0.16 * side, AVATAR_HIP, 0]}>
          <mesh geometry={parts.leg} material={skin} castShadow dispose={null} />
          <group ref={foot} position={[0, ANKLE_Y, 0]}>
            <mesh geometry={parts.shoe} material={skin} castShadow dispose={null} />
          </group>
        </group>
      ))}
    </group>
  );
}
