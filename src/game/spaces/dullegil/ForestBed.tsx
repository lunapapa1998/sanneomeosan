"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { buildInstanced, enhanceFoliage } from "@/game/core/instancing";
import { mulberry32 } from "@/game/core/math";
import { faceted } from "@/game/core/shapes";
import { deckGeometry, deckRailGeometry, loungerGeometry, railPostGeometry } from "./models/bed";
import type { ForestBed as ForestBedData } from "./world";

/**
 * 숲의 침대. 기획자가 제공한 실물 사진(남산둘레길의 야외 침대의자)을 구조 참고용으로만 썼다.
 * - 몸의 굴곡을 따르는 S자형 침대의자: 밝은 갈색 목재 슬랫 + 짙은 금속 프레임, 팔걸이와 쿠션 없음
 * - 짙은 갈색 널을 깐 데크, 둥근 봉 난간, 데크를 뚫고 자라는 소나무와 그 둘레의 네모난 나무틀
 * 사진 자체는 화면에 쓰지 않는다.
 *
 * 18차 디자인 보완(실제 조형 개선): 모양은 models/bed.ts 가 빚는다. 의자의 곡선과 자리, 데크의 높이와 난간의 자리는 그대로다.
 * 그리기: 데크(널·옆면·경사판·나무틀)는 도형 하나, 침대의자 다섯은 인스턴스 하나, 난간 기둥과 가로대는 각각 인스턴스 하나.
 */

const RAIL = new THREE.Color("#ffffff");

function useBedMeshes(bed: ForestBedData) {
  return useMemo(() => {
    const sin = Math.sin(bed.deck.heading);
    const cos = Math.cos(bed.deck.heading);
    // 데크를 뚫고 자라는 소나무의 자리를 데크 기준 좌표로(나무틀을 데크 도형에 함께 굽는다).
    const trunks = bed.trunks.map((t): [number, number] => {
      const dx = t.x - bed.deck.x;
      const dz = t.z - bed.deck.z;
      return [cos * dx - sin * dz, sin * dx + cos * dz];
    });
    const deckGeo = deckGeometry(bed.width, bed.depth, trunks);
    const deckMat = faceted("#ffffff");
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.set(bed.deck.x, bed.top, bed.deck.z);
    deck.rotation.set(0, bed.deck.heading, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;

    const loungerGeo = loungerGeometry();
    const loungerMat = faceted("#ffffff");
    const loungers = buildInstanced(
      loungerGeo,
      loungerMat,
      bed.loungers,
      (l, _i, d) => {
        d.position.set(l.x, bed.top, l.z);
        d.rotation.set(0, l.heading, 0);
      },
      { castShadow: true, receiveShadow: true },
    );

    // 난간은 누웠다 일어날 때 카메라 앞을 가릴 수 있다.
    const railMat = faceted("#ffffff");
    enhanceFoliage(railMat, { fadeNear: 1.4, fadeFar: 3 });
    const postGeo = railPostGeometry();
    const railGeo = deckRailGeometry();
    const posts = buildInstanced(
      postGeo,
      railMat,
      bed.railPosts,
      (p, i, d, c) => {
        d.position.set(p.x, bed.top, p.z);
        // 둥근 기둥의 면이 줄마다 같은 쪽을 보지 않게 조금씩 돌려 세운다.
        d.rotation.set(0, bed.deck.heading + i * 0.7, 0);
        c.copy(RAIL).multiplyScalar(0.94 + ((i * 0.37) % 1) * 0.1);
      },
      { castShadow: true },
    );
    const rails = buildInstanced(
      railGeo,
      railMat,
      bed.rails,
      (r, _i, d) => {
        d.position.set(r.x, r.y, r.z);
        d.rotation.set(0, r.yaw, 0);
        d.scale.set(1, 1, r.length);
      },
      { castShadow: true },
    );
    return {
      objects: [deck, loungers, posts, rails] as THREE.Object3D[],
      dispose: () => {
        for (const g of [deckGeo, loungerGeo, postGeo, railGeo]) g.dispose();
        for (const m of [deckMat, loungerMat, railMat]) m.dispose();
        loungers.dispose();
        posts.dispose();
        rails.dispose();
      },
    };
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
  const built = useBedMeshes(bed);

  useEffect(() => built.dispose, [built]);

  return (
    <group>
      {built.objects.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
      {!reducedMotion && <FallingLeaves bed={bed} />}
    </group>
  );
}
