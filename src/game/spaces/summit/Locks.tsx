"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { buildInstanced } from "@/game/core/instancing";
import { chamferBox, faceted, fuse, paint } from "@/game/core/shapes";
import { useJournal, type LoveLock } from "@/lib/journal";
import type { TravelPost } from "@/lib/travel";
import { DEFAULT_LOCK_COLOR } from "./content";
import { railPostGeometry } from "./furniture";
import { disposeObject } from "./glow";
import { BODY_D, BODY_H, BODY_TOP, HOOK, hashOf, heartBody, keyPlate, padlockBody, shackle, soft, vivid } from "./lockShapes";
import { useLockFocus, usePublicLockFeed, usePublicLocks } from "./publicLocks";
import { HEART, POST_GAP, RAIL_Z, type DecoLock, type LockSlot, type SummitWorld } from "./world";

/**
 * 사랑의 자물쇠.
 * - 하트 틀 안: 방문자가 직접 남긴 자물쇠만 걸린다. 고른 색 그대로, 크고 또렷하게(스스로 빛나는 재질).
 * - 난간: 이름도 글도 없는 장식 자물쇠. 다른 방문자가 남긴 것이 아니라 풍경으로 그려 둔 것이라
 *   색을 낮추고 장면의 빛만 받게 해서 내 자물쇠와 한눈에 구분된다.
 * - 하트 바로 옆 난간: 공개 자물쇠(우리가 남긴 마음). 관리자가 승인해 공개 중인 것만, 건넨 색 그대로 건다.
 *   아이보리 꼬리표가 달려 있어 내 자물쇠(열쇠 구멍)와도, 장식(바랜 색)과도 구분된다.
 *   같은 난간 살의 장식 자물쇠는 그 자리를 내어 준다.
 *
 * 18차 보완(실제 조형 개선): 자물쇠의 모양을 lockShapes.ts 에서 새로 빚었다. 상자 하나와 납작한 반고리 대신,
 * 모서리를 깎은 몸통과 몸통에 꽂힌 U자 고리가 있고, 열에 셋쯤은 하트 모양 몸통이다. 크기와 기울기도 조금씩 다르다.
 * 어느 것이 어떤 모양인지는 자물쇠의 아이디(장식은 정해 둔 값)로 정해져, 다시 들어와도 같은 모양으로 걸린다.
 * 누가 어떤 자물쇠를 남겼는지, 어떤 것을 거는지(공개·내 자물쇠의 규칙)는 바꾸지 않았다. 새 글이나 이름을 지어 넣지 않는다.
 */

const OWN_SCALE = 1.1;
/** 하트 모양 몸통의 비율. */
const HEART_SHARE = 0.32;

const HEX = /^#[0-9a-f]{6}$/i;

/** 같은 자물쇠는 언제나 같은 모양·크기로 걸린다(아이디로 정한다). */
function looks(id: string): { heart: boolean; size: number } {
  return { heart: hashOf(id) < HEART_SHARE, size: 0.94 + hashOf(`${id}:size`) * 0.12 };
}

function buildHeart(world: SummitWorld): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];

  // 하트 윤곽: 은은하게 빛나는 분홍빛 관. 광장 어디에서든 자물쇠 자리를 찾을 수 있다.
  const curve = new THREE.CatmullRomCurve3(
    world.heartOutline.map(([x, y]) => new THREE.Vector3(x, y, RAIL_Z)),
    true,
    "centripetal",
  );
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 84, 0.05, 5, true), new THREE.MeshBasicMaterial({ color: "#F08CA2" }));
  out.push(tube);
  // 18차 보완: 빛나는 관을 받치는 쇠 틀. 관 바로 뒤에 조금 더 굵은 쇠관을 대어, 빛만 떠 있지 않고 틀에 붙은 조명으로 읽힌다.
  const back = new THREE.CatmullRomCurve3(
    world.heartOutline.map(([x, y]) => new THREE.Vector3(x, y, RAIL_Z + 0.055)),
    true,
    "centripetal",
  );
  const steel = faceted();
  out.push(new THREE.Mesh(paint(new THREE.TubeGeometry(back, 84, 0.04, 6, true), (_p, n) => 0.86 + 0.1 * Math.max(0, n.y), "#7F889E"), steel));

  // 틀을 붙드는 기둥과 가로대. 기둥은 난간 기둥과 같은 모양(바닥 판, 목 띠, 갓)이고 더 키가 크다.
  const tipY = HEART.cy - 17 * HEART.scale;
  const wideY = HEART.cy + 4 * HEART.scale;
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const post = railPostGeometry(wideY + 0.08, 0.13);
    post.translate(HEART.x + POST_GAP * side, 0, RAIL_Z);
    parts.push(post);
    const length = POST_GAP - 16 * HEART.scale + 0.06;
    const arm = paint(chamferBox(length, 0.06, 0.06, 0.012), (_p, n) => 0.88 + 0.12 * n.y, "#8E97AC");
    arm.translate(HEART.x + (POST_GAP + 16 * HEART.scale) * 0.5 * side, wideY, RAIL_Z);
    parts.push(arm);
  }
  // 하트 끝을 받치는 짧은 기둥.
  const stub = railPostGeometry(tipY - 0.11, 0.1);
  stub.translate(HEART.x, 0, RAIL_Z);
  parts.push(stub);
  const frame = new THREE.Mesh(fuse(parts), steel);
  frame.castShadow = true;
  out.push(frame);

  // 자물쇠를 거는 가로줄.
  out.push(
    buildInstanced(new THREE.BoxGeometry(1, 0.014, 0.014), new THREE.MeshLambertMaterial({ color: "#A7AFC2", flatShading: true }), world.heartWires, (w, _i, d) => {
      d.position.set(w.x, w.y, RAIL_Z);
      d.scale.set(w.length, 1, 1);
    }),
  );
  return out;
}

/** 장식 자물쇠가 하트 모양인지. 정해 둔 값(색과 명암)에서 고르게 흩어 뽑는다. */
function decoIsHeart(l: DecoLock): boolean {
  const s = Math.sin(l.tone * 127.1 + l.shade * 311.7) * 43758.5453;
  return s - Math.floor(s) < HEART_SHARE;
}

function buildDecoLocks(world: SummitWorld, taken: readonly LockSlot[]): THREE.Object3D[] {
  // 공개 자물쇠가 걸린 난간 살에는 장식을 걸지 않는다.
  const deco = taken.length === 0 ? world.decoLocks : world.decoLocks.filter((l) => !taken.some((s) => Math.abs(s.x - l.x) < 0.09));
  // 바랜 금속 색. 밤의 빛을 받으면 더 가라앉는다.
  const TONES = ["#C9A85A", "#AEB6C4", "#B5727E", "#6F9AA6", "#8C86B8", "#C98B5E"].map((c) => new THREE.Color(c));
  // 꼭짓점의 밝기(깎인 모서리, 볼록한 앞면)에 인스턴스 색을 곱한다.
  const body = faceted();
  const ring = faceted("#B3BAC8", { side: THREE.DoubleSide });
  const place = (l: DecoLock, d: THREE.Object3D) => {
    d.position.set(l.x, l.y, RAIL_Z - 0.045);
    d.rotation.set(0, l.yaw, l.tilt);
    d.scale.setScalar(l.scale);
  };
  const paintBody = (l: DecoLock, _i: number, d: THREE.Object3D, c: THREE.Color) => {
    place(l, d);
    c.copy(TONES[Math.floor(l.tone * TONES.length) % TONES.length]).multiplyScalar(l.shade);
  };
  // 장식은 수가 많으므로(300개 남짓) 고리의 면 수를 줄이고, 하트의 윤곽도 성기게 빚는다.
  return [
    buildInstanced(padlockBody(soft), body, deco.filter((l) => !decoIsHeart(l)), paintBody),
    buildInstanced(heartBody(soft, 10), body, deco.filter(decoIsHeart), paintBody),
    buildInstanced(shackle(soft, 3, 5), ring, deco, (l, _i, d) => place(l, d)),
  ];
}

interface Hung<T> {
  item: T;
  index: number;
}

/** 방문자가 남긴 자물쇠. 기록이 바뀔 때마다 다시 만든다(많아야 60개라 가볍다). */
function buildOwnLocks(locks: readonly LoveLock[], slots: readonly LockSlot[]): THREE.Group {
  const group = new THREE.Group();
  if (locks.length === 0 || slots.length === 0) return group;

  const place = (index: number, size: number, d: THREE.Object3D) => {
    const slot = slots[index % slots.length];
    // 자리가 모자라면(있을 수 없는 일이지만) 한 겹 앞에 겹쳐 건다.
    const layer = Math.floor(index / slots.length);
    const scale = OWN_SCALE * size;
    // 고리 안쪽 위가 줄에 걸리도록 조금 올려 건다(예전에는 고리 맨 위가 줄에 박혀 있었다).
    d.position.set(slot.x, slot.y + HOOK * scale, RAIL_Z - 0.035 - layer * 0.06);
    d.rotation.set(0, 0, slot.tilt);
    d.scale.setScalar(scale);
  };
  const all: Hung<LoveLock>[] = locks.map((item, index) => ({ item, index }));
  const tint = new THREE.Color();
  const colored = (h: Hung<LoveLock>, _i: number, d: THREE.Object3D, c: THREE.Color) => {
    place(h.index, looks(h.item.id).size, d);
    c.copy(tint.set(HEX.test(h.item.color) ? h.item.color : DEFAULT_LOCK_COLOR));
  };
  const plain = (h: Hung<LoveLock>, _i: number, d: THREE.Object3D) => place(h.index, looks(h.item.id).size, d);
  // 조명과 무관하게 고른 색이 그대로 보이도록 면의 밝기를 미리 칠한 몸통(스스로 빛나는 재질).
  const bodyMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
  group.add(
    buildInstanced(padlockBody(vivid), bodyMaterial, all.filter((h) => !looks(h.item.id).heart), colored),
    buildInstanced(heartBody(vivid, 18), bodyMaterial, all.filter((h) => looks(h.item.id).heart), colored),
    buildInstanced(shackle(vivid, 5, 8), new THREE.MeshBasicMaterial({ vertexColors: true, color: "#E4E8F0" }), all, plain),
    // 열쇠 구멍: 놋쇠 판 위의 어두운 구멍. 내 자물쇠의 표시다.
    buildInstanced(keyPlate("#D9BE7A", "#2B3147"), new THREE.MeshBasicMaterial({ vertexColors: true }), all, plain),
  );
  return group;
}

/**
 * 공개 자물쇠. 건넨 색 그대로 또렷하게 보이고(스스로 빛나는 재질), 아래에 아이보리 꼬리표가 달린다.
 * 목록에서 고른 것은 조금 크게, 둘레에 고리를 둘러 보여 준다. 많아야 PUBLIC_LOCK_MAX 개라 가볍다.
 */
function buildPublicLocks(posts: readonly TravelPost[], slots: readonly LockSlot[], focusId: string | null): THREE.Group {
  const group = new THREE.Group();
  const shown = posts.slice(0, slots.length);
  if (shown.length === 0) return group;

  const tag = new THREE.BoxGeometry(0.062, 0.078, 0.008);
  tag.translate(0.03, BODY_TOP - BODY_H - 0.03, -BODY_D / 2 - 0.012);
  // 꼬리표를 몸통에 잇는 짧은 고리.
  const loop = new THREE.TorusGeometry(0.012, 0.003, 3, 6);
  loop.translate(0.03, BODY_TOP - BODY_H + 0.006, -BODY_D / 2 - 0.012);
  const tagGeometry = fuse([paint(tag), paint(loop)]);

  const place = (index: number, d: THREE.Object3D) => {
    const slot = slots[index];
    const post = shown[index];
    d.position.set(slot.x, slot.y, RAIL_Z - 0.05);
    d.rotation.set(0, 0, slot.tilt);
    d.scale.setScalar(post.id === focusId ? 1.55 : 1.08 * looks(post.id).size);
  };
  const all: Hung<TravelPost>[] = shown.map((item, index) => ({ item, index }));
  const tint = new THREE.Color();
  const colored = (h: Hung<TravelPost>, _i: number, d: THREE.Object3D, c: THREE.Color) => {
    place(h.index, d);
    c.copy(tint.set(h.item.lockColor && HEX.test(h.item.lockColor) ? h.item.lockColor : DEFAULT_LOCK_COLOR));
  };
  const plain = (h: Hung<TravelPost>, _i: number, d: THREE.Object3D) => place(h.index, d);
  const bodyMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
  group.add(
    buildInstanced(padlockBody(vivid), bodyMaterial, all.filter((h) => !looks(h.item.id).heart), colored),
    buildInstanced(heartBody(vivid, 18), bodyMaterial, all.filter((h) => looks(h.item.id).heart), colored),
    buildInstanced(shackle(vivid, 5, 8), new THREE.MeshBasicMaterial({ vertexColors: true, color: "#E4E8F0" }), all, plain),
    buildInstanced(tagGeometry, new THREE.MeshBasicMaterial({ vertexColors: true, color: "#F4F0E7" }), all, plain),
  );

  const focused = shown.findIndex((p) => p.id === focusId);
  if (focused >= 0) {
    const slot = slots[focused];
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 5, 28), new THREE.MeshBasicMaterial({ color: "#F4F0E7" }));
    halo.position.set(slot.x, slot.y - 0.16, RAIL_Z - 0.06);
    group.add(halo);
  }
  return group;
}

export function Locks({ world }: { world: SummitWorld }) {
  const locks = useJournal((s) => s.locks);
  usePublicLockFeed();
  const posts = usePublicLocks();
  const focusId = useLockFocus((s) => s.id);
  const count = Math.min(posts.length, world.publicSlots.length);
  const heart = useMemo(() => buildHeart(world), [world]);
  const deco = useMemo(() => buildDecoLocks(world, world.publicSlots.slice(0, count)), [world, count]);
  const mine = useMemo(() => buildOwnLocks(locks, world.lockSlots), [locks, world]);
  const shared = useMemo(() => buildPublicLocks(posts, world.publicSlots, focusId), [posts, world, focusId]);
  const fixed = useMemo(() => [...heart, ...deco], [heart, deco]);

  useEffect(() => () => heart.forEach(disposeObject), [heart]);
  useEffect(() => () => deco.forEach(disposeObject), [deco]);
  useEffect(() => () => disposeObject(mine), [mine]);
  useEffect(() => () => disposeObject(shared), [shared]);
  // 전망대를 떠나면 고른 자물쇠 표시를 지운다.
  useEffect(() => () => useLockFocus.getState().focus(null), []);

  return (
    <group>
      {fixed.map((o) => (
        <primitive key={o.uuid} object={o} />
      ))}
      <primitive key={mine.uuid} object={mine} />
      <primitive key={shared.uuid} object={shared} />
      {/* 하트 앞을 비추는 작은 조명. 난간의 자물쇠와 그 앞에 선 사람이 함께 밝아진다. */}
      <pointLight position={[HEART.x, 2.3, RAIL_Z - 2.4]} color="#FFE0D2" intensity={11} distance={10} decay={2} />
    </group>
  );
}
