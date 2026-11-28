"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { bakeFaceColors, buildInstanced } from "@/game/core/instancing";
import { useJournal, type LoveLock } from "@/lib/journal";
import type { TravelPost } from "@/lib/travel";
import { DEFAULT_LOCK_COLOR } from "./content";
import { disposeObject } from "./glow";
import { useLockFocus, usePublicLockFeed, usePublicLocks } from "./publicLocks";
import { HEART, POST_GAP, RAIL_Z, type LockSlot, type SummitWorld } from "./world";

/**
 * 사랑의 자물쇠.
 * - 하트 틀 안: 방문자가 직접 남긴 자물쇠만 걸린다. 고른 색 그대로, 크고 또렷하게(스스로 빛나는 재질).
 * - 난간: 이름도 글도 없는 장식 자물쇠. 다른 방문자가 남긴 것이 아니라 풍경으로 그려 둔 것이라
 *   색을 낮추고 장면의 빛만 받게 해서 내 자물쇠와 한눈에 구분된다.
 * - 하트 바로 옆 난간: 공개 자물쇠(우리가 남긴 마음). 관리자가 승인해 공개 중인 것만, 건넨 색 그대로 건다.
 *   아이보리 꼬리표가 달려 있어 내 자물쇠(열쇠 구멍)와도, 장식(바랜 색)과도 구분된다.
 *   같은 난간 살의 장식 자물쇠는 그 자리를 내어 준다.
 */

// 자물쇠의 기준점은 고리 맨 위(걸리는 곳)이고, 앞면은 광장 쪽(-z)을 본다.
const SHACKLE_Y = -0.046;
const BODY_TOP = SHACKLE_Y - 0.012;
const BODY_H = 0.105;
const BODY_W = 0.125;
const BODY_D = 0.045;
const OWN_SCALE = 1.1;

function bodyGeometry(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(BODY_W, BODY_H, BODY_D);
  g.translate(0, BODY_TOP - BODY_H / 2, 0);
  return g;
}

const HEX = /^#[0-9a-f]{6}$/i;

function buildHeart(world: SummitWorld): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];

  // 하트 윤곽: 은은하게 빛나는 분홍빛 관. 광장 어디에서든 자물쇠 자리를 찾을 수 있다.
  const curve = new THREE.CatmullRomCurve3(
    world.heartOutline.map(([x, y]) => new THREE.Vector3(x, y, RAIL_Z)),
    true,
    "centripetal",
  );
  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 84, 0.05, 5, true),
    new THREE.MeshBasicMaterial({ color: "#F08CA2" }),
  );
  out.push(tube);

  // 틀을 붙드는 기둥과 가로대.
  const steel = new THREE.MeshLambertMaterial({ color: "#8E97AC", flatShading: true });
  const frame = new THREE.Group();
  const tipY = HEART.cy - 17 * HEART.scale;
  const wideY = HEART.cy + 4 * HEART.scale;
  const add = (w: number, h: number, d: number, x: number, y: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), steel);
    m.position.set(x, y, RAIL_Z);
    m.castShadow = true;
    frame.add(m);
  };
  add(0.12, tipY, 0.12, HEART.x, tipY / 2);
  for (const side of [-1, 1]) {
    // 같은 자리의 난간 기둥과 면이 겹쳐 깜빡이지 않게 조금 더 굵게 한다.
    add(0.13, wideY + 0.1, 0.13, HEART.x + POST_GAP * side, (wideY + 0.1) / 2);
    add(POST_GAP - 16 * HEART.scale + 0.04, 0.06, 0.06, HEART.x + (POST_GAP + 16 * HEART.scale) * 0.5 * side, wideY);
  }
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

function buildDecoLocks(world: SummitWorld, taken: readonly LockSlot[]): THREE.Object3D[] {
  // 공개 자물쇠가 걸린 난간 살에는 장식을 걸지 않는다.
  const deco = taken.length === 0 ? world.decoLocks : world.decoLocks.filter((l) => !taken.some((s) => Math.abs(s.x - l.x) < 0.09));
  // 바랜 금속 색. 밤의 빛을 받으면 더 가라앉는다.
  const TONES = ["#C9A85A", "#AEB6C4", "#B5727E", "#6F9AA6", "#8C86B8", "#C98B5E"].map((c) => new THREE.Color(c));
  const body = new THREE.MeshLambertMaterial({ flatShading: true });
  const shackle = new THREE.MeshLambertMaterial({ color: "#B3BAC8", flatShading: true, side: THREE.DoubleSide });
  // 장식은 수가 많으므로 고리를 납작한 반고리로 줄여 삼각형을 아낀다.
  const ring = new THREE.RingGeometry(0.027, 0.045, 5, 1, 0, Math.PI);
  ring.translate(0, SHACKLE_Y, 0);
  const place = (l: SummitWorld["decoLocks"][number], d: THREE.Object3D) => {
    d.position.set(l.x, l.y, RAIL_Z - 0.045);
    d.rotation.set(0, l.yaw, l.tilt);
    d.scale.setScalar(l.scale);
  };
  return [
    buildInstanced(
      bodyGeometry(),
      body,
      deco,
      (l, _i, d, c) => {
        place(l, d);
        c.copy(TONES[Math.floor(l.tone * TONES.length) % TONES.length]).multiplyScalar(l.shade);
      },
      { castShadow: false },
    ),
    buildInstanced(ring, shackle, deco, (l, _i, d) => place(l, d)),
  ];
}

/** 방문자가 남긴 자물쇠. 기록이 바뀔 때마다 다시 만든다(많아야 60개라 가볍다). */
function buildOwnLocks(locks: readonly LoveLock[], slots: readonly LockSlot[]): THREE.Group {
  const group = new THREE.Group();
  if (locks.length === 0 || slots.length === 0) return group;

  // 조명과 무관하게 고른 색이 그대로 보이도록 면의 밝기를 미리 칠한다.
  const body = bakeFaceColors(bodyGeometry(), (_c, n, o) => {
    o.setScalar(n.z < -0.5 ? 1 : n.y > 0.5 ? 1.08 : n.y < -0.5 ? 0.6 : n.z > 0.5 ? 0.7 : 0.8);
  });
  const shackle = bakeFaceColors(new THREE.TorusGeometry(0.036, 0.0095, 3, 6, Math.PI).translate(0, SHACKLE_Y, 0), (_c, n, o) => {
    o.setScalar(0.72 + Math.max(0, -n.z) * 0.2 + Math.max(0, n.y) * 0.12);
  });
  const keyhole = new THREE.BoxGeometry(0.02, 0.036, 0.012);
  keyhole.translate(0, BODY_TOP - BODY_H * 0.56, -BODY_D / 2);

  const place = (index: number, d: THREE.Object3D) => {
    const slot = slots[index % slots.length];
    // 자리가 모자라면(있을 수 없는 일이지만) 한 겹 앞에 겹쳐 건다.
    const layer = Math.floor(index / slots.length);
    d.position.set(slot.x, slot.y, RAIL_Z - 0.035 - layer * 0.06);
    d.rotation.set(0, 0, slot.tilt);
    d.scale.setScalar(OWN_SCALE);
  };
  const tint = new THREE.Color();
  group.add(
    buildInstanced(body, new THREE.MeshBasicMaterial({ vertexColors: true }), locks, (l, i, d, c) => {
      place(i, d);
      c.copy(tint.set(HEX.test(l.color) ? l.color : DEFAULT_LOCK_COLOR));
    }),
    buildInstanced(shackle, new THREE.MeshBasicMaterial({ vertexColors: true, color: "#E4E8F0" }), locks, (_l, i, d) => place(i, d)),
    buildInstanced(keyhole, new THREE.MeshBasicMaterial({ color: "#2B3147" }), locks, (_l, i, d) => place(i, d)),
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

  const body = bakeFaceColors(bodyGeometry(), (_c, n, o) => {
    o.setScalar(n.z < -0.5 ? 1 : n.y > 0.5 ? 1.08 : n.y < -0.5 ? 0.6 : n.z > 0.5 ? 0.7 : 0.8);
  });
  const shackle = bakeFaceColors(new THREE.TorusGeometry(0.036, 0.0095, 3, 6, Math.PI).translate(0, SHACKLE_Y, 0), (_c, n, o) => {
    o.setScalar(0.72 + Math.max(0, -n.z) * 0.2 + Math.max(0, n.y) * 0.12);
  });
  const tag = new THREE.BoxGeometry(0.062, 0.078, 0.008);
  tag.translate(0.03, BODY_TOP - BODY_H - 0.03, -BODY_D / 2 - 0.006);

  const place = (index: number, d: THREE.Object3D) => {
    const slot = slots[index];
    d.position.set(slot.x, slot.y, RAIL_Z - 0.05);
    d.rotation.set(0, 0, slot.tilt);
    d.scale.setScalar(shown[index].id === focusId ? 1.55 : 1.08);
  };
  const tint = new THREE.Color();
  group.add(
    buildInstanced(body, new THREE.MeshBasicMaterial({ vertexColors: true }), shown, (p, i, d, c) => {
      place(i, d);
      c.copy(tint.set(p.lockColor && HEX.test(p.lockColor) ? p.lockColor : DEFAULT_LOCK_COLOR));
    }),
    buildInstanced(shackle, new THREE.MeshBasicMaterial({ vertexColors: true, color: "#E4E8F0" }), shown, (_p, i, d) => place(i, d)),
    buildInstanced(tag, new THREE.MeshBasicMaterial({ color: "#F4F0E7" }), shown, (_p, i, d) => place(i, d)),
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
