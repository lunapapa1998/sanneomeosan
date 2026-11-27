"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { buildInstanced, enhanceFoliage } from "@/game/core/instancing";
import { mulberry32 } from "@/game/core/math";
import type { ForestBed as ForestBedData, Pose } from "./world";

/**
 * 숲의 침대. 기획자가 제공한 실물 사진(남산둘레길의 야외 침대의자)을 구조 참고용으로만 썼다.
 * - 몸의 굴곡을 따르는 S자형 침대의자: 밝은 갈색 목재 슬랫 + 짙은 금속 프레임, 팔걸이와 쿠션 없음
 * - 짙은 갈색 널을 깐 데크, 둥근 봉 난간, 데크를 뚫고 자라는 소나무와 그 둘레의 네모난 나무틀
 * 사진 자체는 화면에 쓰지 않는다.
 */

const SLAT = new THREE.Color("#D8B27C");
const SLAT_DARK = new THREE.Color("#C39A66");
const METAL = "#3E4A45";
const PLANK_A = new THREE.Color("#6F564B");
const PLANK_B = new THREE.Color("#7C6155");
const RAIL = "#4A3A33";

/**
 * 옆에서 본 침대의자의 곡선(z: 발 쪽이 +, y: 데크 위 높이). 발받침이 살짝 올라오고, 엉덩이에서 내려갔다가, 등받이가 길게 일어선다.
 * 머리가 크고 다리가 짧은 "작은 여행자"의 몸에 맞춘 치수다: 등받이가 머리 끝까지 받치고, 너비는 머리보다 넓다.
 * 눕는 자리(world.ts 의 침대 기준점)와 함께 맞춘 값이므로 한쪽만 바꾸지 않는다.
 */
const PROFILE: [number, number][] = [
  [-1.3, 1.1],
  [-1.0, 0.927],
  [-0.7, 0.752],
  [-0.42, 0.588],
  [-0.18, 0.46],
  [0.1, 0.42],
  [0.42, 0.5],
  [0.7, 0.5],
  [0.95, 0.44],
];
const SLATS = 28;
/** 슬랫 너비와 옆 프레임의 자리. */
const WIDTH = 1.06;
const FRAME_X = 0.46;

interface Piece {
  pos: [number, number, number];
  scale: [number, number, number];
  tilt: number;
  shade: number;
}

function loungerPieces(): { slats: Piece[]; metal: Piece[] } {
  const curve = new THREE.CatmullRomCurve3(
    PROFILE.map(([z, y]) => new THREE.Vector3(0, y, z)),
    false,
    "centripetal",
  );
  const slats: Piece[] = [];
  for (let i = 0; i < SLATS; i++) {
    const t = (i + 0.5) / SLATS;
    const p = curve.getPointAt(t);
    const d = curve.getTangentAt(t);
    slats.push({ pos: [0, p.y, p.z], scale: [WIDTH, 0.03, 0.07], tilt: -Math.atan2(d.y, d.z), shade: (i * 0.618) % 1 });
  }
  const metal: Piece[] = [];
  // 슬랫 아래를 따라가는 옆 프레임
  for (let i = 0; i < PROFILE.length - 1; i++) {
    const [z0, y0] = PROFILE[i];
    const [z1, y1] = PROFILE[i + 1];
    const len = Math.hypot(z1 - z0, y1 - y0);
    for (const x of [-FRAME_X, FRAME_X]) {
      metal.push({
        pos: [x, (y0 + y1) / 2 - 0.035, (z0 + z1) / 2],
        scale: [0.035, 0.035, len + 0.02],
        tilt: -Math.atan2(y1 - y0, z1 - z0),
        shade: 0,
      });
    }
  }
  // 다리와 낮은 가로대
  for (const x of [-FRAME_X, FRAME_X]) {
    metal.push({ pos: [x, 0.23, 0.7], scale: [0.045, 0.48, 0.045], tilt: 0, shade: 0 });
    metal.push({ pos: [x, 0.42, -0.95], scale: [0.045, 0.86, 0.045], tilt: 0, shade: 0 });
    metal.push({ pos: [x, 0.11, -0.125], scale: [0.04, 0.04, 1.69], tilt: 0, shade: 0 });
  }
  metal.push({ pos: [0, 0.11, 0.7], scale: [FRAME_X * 2, 0.04, 0.04], tilt: 0, shade: 0 });
  metal.push({ pos: [0, 0.11, -0.95], scale: [FRAME_X * 2, 0.04, 0.04], tilt: 0, shade: 0 });
  return { slats, metal };
}

function useBedMeshes(bed: ForestBedData) {
  return useMemo(() => {
    const box = new THREE.BoxGeometry(1, 1, 1);
    const parent = new THREE.Matrix4();
    const local = new THREE.Matrix4();
    const helper = new THREE.Object3D();
    const { slats, metal } = loungerPieces();

    const placeOn = (l: Pose, piece: Piece, d: THREE.Object3D) => {
      helper.position.set(l.x, bed.top, l.z);
      helper.rotation.set(0, l.heading, 0);
      helper.scale.set(1, 1, 1);
      helper.updateMatrix();
      parent.copy(helper.matrix);
      helper.position.set(...piece.pos);
      helper.rotation.set(piece.tilt, 0, 0);
      helper.scale.set(...piece.scale);
      helper.updateMatrix();
      local.multiplyMatrices(parent, helper.matrix);
      local.decompose(d.position, d.quaternion, d.scale);
    };

    const slatItems = bed.loungers.flatMap((l) => slats.map((piece) => ({ l, piece })));
    const metalItems = bed.loungers.flatMap((l) => metal.map((piece) => ({ l, piece })));
    const wood = new THREE.MeshLambertMaterial({ flatShading: true });
    const steel = new THREE.MeshLambertMaterial({ flatShading: true, color: METAL });
    const railMat = new THREE.MeshLambertMaterial({ flatShading: true, color: RAIL });
    // 난간은 누웠다 일어날 때 카메라 앞을 가릴 수 있다.
    enhanceFoliage(railMat, { fadeNear: 1.4, fadeFar: 3 });

    // 데크 널: 길과 나란한 방향으로 깐다.
    const plankCount = Math.round(bed.depth / 0.32);
    const planks = Array.from({ length: plankCount }, (_, i) => i);
    const deckMat = new THREE.MeshLambertMaterial({ flatShading: true });
    const sin = Math.sin(bed.deck.heading);
    const cos = Math.cos(bed.deck.heading);
    const toWorld = (lx: number, lz: number, out: THREE.Vector3, y: number) =>
      out.set(bed.deck.x + cos * lx + sin * lz, y, bed.deck.z - sin * lx + cos * lz);
    const v = new THREE.Vector3();

    const postGeo = new THREE.CylinderGeometry(0.075, 0.085, 1.08, 7, 1);
    postGeo.translate(0, 0.54, 0);
    const railGeo = new THREE.CylinderGeometry(0.05, 0.05, 1, 6, 1);
    railGeo.rotateX(Math.PI / 2);

    return [
      buildInstanced(
        box,
        deckMat,
        planks,
        (i, _n, d, c) => {
          const lz = -bed.depth / 2 + (i + 0.5) * (bed.depth / plankCount);
          toWorld(0, lz, v, bed.top - 0.04);
          d.position.copy(v);
          d.rotation.set(0, bed.deck.heading, 0);
          d.scale.set(bed.width, 0.08, bed.depth / plankCount - 0.02);
          c.copy(PLANK_A).lerp(PLANK_B, (i * 0.37) % 1);
        },
        { castShadow: true, receiveShadow: true },
      ),
      buildInstanced(
        box,
        wood,
        slatItems,
        ({ l, piece }, _i, d, c) => {
          placeOn(l, piece, d);
          c.copy(SLAT).lerp(SLAT_DARK, piece.shade);
        },
        { castShadow: true, receiveShadow: true },
      ),
      buildInstanced(box, steel, metalItems, ({ l, piece }, _i, d) => placeOn(l, piece, d), { castShadow: true }),
      buildInstanced(
        postGeo,
        railMat,
        bed.railPosts,
        (p, _i, d) => {
          d.position.set(p.x, bed.top, p.z);
        },
        { castShadow: true },
      ),
      buildInstanced(
        railGeo,
        railMat,
        bed.rails,
        (r, _i, d) => {
          d.position.set(r.x, r.y, r.z);
          d.rotation.set(0, r.yaw, 0);
          d.scale.set(1, 1, r.length);
        },
        { castShadow: true },
      ),
    ];
  }, [bed]);
}

const LEAF_COUNT = 26;

/** 데크 위로 천천히 떨어지는 나뭇잎과 꽃잎. */
function FallingLeaves({ bed }: { bed: ForestBedData }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const leaves = useMemo(() => {
    const rng = mulberry32(515);
    return Array.from({ length: LEAF_COUNT }, () => ({
      x: (rng() - 0.5) * 17,
      z: (rng() - 0.5) * 13,
      phase: rng() * 100,
      period: 9 + rng() * 8,
      sway: 0.5 + rng() * 0.9,
      spin: 0.6 + rng() * 1.6,
      size: 0.09 + rng() * 0.07,
    }));
  }, []);
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.9, 0.5, 0, 0, 0, 0, -0.9, -0.5, 0, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    return g;
  }, []);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const tones = ["#8DB877", "#C9D48B", "#F6DDE3", "#F1C9D2", "#A3C282"].map((c) => new THREE.Color(c));
    for (let i = 0; i < LEAF_COUNT; i++) m.setColorAt(i, tones[i % tones.length]);
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);

  useFrame(({ clock }) => {
    const m = mesh.current;
    if (!m) return;
    const t = clock.elapsedTime;
    const sin = Math.sin(bed.deck.heading);
    const cos = Math.cos(bed.deck.heading);
    for (let i = 0; i < LEAF_COUNT; i++) {
      const leaf = leaves[i];
      const life = ((t + leaf.phase) % leaf.period) / leaf.period;
      const lx = leaf.x + Math.sin(t * 0.7 + leaf.phase) * leaf.sway;
      const lz = leaf.z + Math.cos(t * 0.5 + leaf.phase) * leaf.sway * 0.7;
      dummy.position.set(bed.deck.x + cos * lx + sin * lz, bed.top + 9.5 - life * 9.4, bed.deck.z - sin * lx + cos * lz);
      dummy.rotation.set(t * leaf.spin + leaf.phase, t * 0.4 + leaf.phase, Math.sin(t * 1.3 + leaf.phase) * 0.8);
      // 땅에 닿기 직전에는 작아지며 사라진다.
      dummy.scale.setScalar(leaf.size * Math.min(1, (1 - life) * 8) * Math.min(1, life * 8));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, LEAF_COUNT]} frustumCulled={false}>
      <meshLambertMaterial side={THREE.DoubleSide} flatShading />
    </instancedMesh>
  );
}

export function ForestBed({ bed, reducedMotion }: { bed: ForestBedData; reducedMotion: boolean }) {
  const meshes = useBedMeshes(bed);

  useEffect(() => {
    return () => {
      for (const m of meshes) m.dispose();
    };
  }, [meshes]);

  return (
    <group>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
      {/* 길에서 데크로 오르는 경사판 */}
      <group position={[bed.deck.x, bed.top, bed.deck.z]} rotation={[0, bed.deck.heading, 0]}>
        <mesh position={[0, -0.155, -bed.depth / 2 - 0.44]} rotation={[-0.3, 0, 0]} receiveShadow>
          <boxGeometry args={[bed.width, 0.07, 0.98]} />
          <meshLambertMaterial color="#7C6155" flatShading />
        </mesh>
        {/* 데크 옆면 */}
        {[
          [0, bed.depth / 2, bed.width, 0.1],
          [-bed.width / 2, 0, 0.1, bed.depth],
          [bed.width / 2, 0, 0.1, bed.depth],
        ].map(([x, z, w, d]) => (
          <mesh key={`${x}:${z}`} position={[x, -0.26, z]}>
            <boxGeometry args={[w, 0.4, d]} />
            <meshLambertMaterial color="#54423A" flatShading />
          </mesh>
        ))}
      </group>
      {/* 소나무가 데크를 지나는 자리의 나무틀 */}
      {bed.trunks.map((t, i) => (
        <group key={i} position={[t.x, bed.top, t.z]} rotation={[0, bed.deck.heading, 0]}>
          {[
            [0, 0.44, 1, 0.12],
            [0, -0.44, 1, 0.12],
            [0.44, 0, 0.12, 0.76],
            [-0.44, 0, 0.12, 0.76],
          ].map(([x, z, w, d]) => (
            <mesh key={`${x}:${z}`} position={[x, 0.05, z]} castShadow>
              <boxGeometry args={[w, 0.12, d]} />
              <meshLambertMaterial color="#B08A5E" flatShading />
            </mesh>
          ))}
        </group>
      ))}
      {!reducedMotion && <FallingLeaves bed={bed} />}
    </group>
  );
}
