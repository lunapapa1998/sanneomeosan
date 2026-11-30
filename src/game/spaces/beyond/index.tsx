"use client";

import { useEffect, useMemo } from "react";
import { create } from "zustand";
import * as THREE from "three";
import { ActivityPanel } from "@/components/ActivityPanel";
import { TUTORIAL_NOTICE, TUTORIAL_SPOTS } from "@/features/escape/tutorial";
import { bakeFaceColors, buildInstanced, enhanceFoliage } from "@/game/core/instancing";
import { clamp, mulberry32 } from "@/game/core/math";
import { defineSpace } from "@/game/core/space";
import { useGame } from "@/game/core/store";
import type { CircleCollider, EnvironmentPreset, Interactable, SpaceRuntime } from "@/game/core/types";
import { BRAND, walkInfo } from "@/lib/brand";
import { getRegion } from "@/features/regions/content";
import { openMission } from "@/features/seoullo/mission";
import { useJournal, type WalkType } from "@/lib/journal";

/**
 * 남산 너머의 길(넓히다): 남산 밖의 평범한 보도 한 구간.
 * 점자블록을 막은 킥보드, 깨진 보도, 쌓인 물건, 그리고 잘 이어진 길을 걸으며 살펴본다.
 * 현실 참여를 준비하는 연습 공간이다. 여기서의 발견은 실제 참여로 기록되지 않는다.
 */

const HALF_LENGTH = 26;
const HALF_WIDTH = 2.7;
const SPOT_X: Record<WalkType, number> = { blocked: -15, broken: -4, narrow: 7, together: 19 };

/** 지금 살펴보고 있는 장면. 3D와 화면 UI가 함께 본다. */
const useBeyond = create<{ open: WalkType | null; setOpen: (id: WalkType | null) => void }>((set) => ({
  open: null,
  setOpen: (open) => set({ open }),
}));

const DAY: EnvironmentPreset = {
  skyTop: "#9DBFD6",
  skyMid: "#D2E1E6",
  skyHorizon: "#EDEEE6",
  sunColor: "#FFF3DC",
  sunDirection: [-0.45, 0.75, 0.5],
  sunIntensity: 1.6,
  hemiSky: "#E3EDF2",
  hemiGround: "#B9B6A8",
  hemiIntensity: 1.5,
  fogColor: "#EDEEE6",
  fogNear: 45,
  fogFar: 170,
  shadowExtent: 34,
  clouds: 0.6,
  shadowSoftness: 2.6,
  shadowStrength: 0.8,
};

interface BeyondWorld {
  runtime: SpaceRuntime;
}

function createWorld(): BeyondWorld {
  const colliders: CircleCollider[] = [
    { x: SPOT_X.blocked, z: 0, r: 0.55 },
    { x: SPOT_X.narrow - 0.2, z: -1.7, r: 1.15 },
    { x: SPOT_X.narrow + 0.9, z: -0.5, r: 0.8 },
    { x: 22.6, z: 2.3, r: 0.25 },
  ];
  for (const x of [-21, -10, 1, 12]) colliders.push({ x, z: 2.2, r: 0.45 });

  const interactables: Interactable[] = TUTORIAL_SPOTS.map((spot) => ({
    id: `spot-${spot.id}`,
    kind: "action",
    action: `look-${spot.id}`,
    label: "이 길 살펴보기",
    x: SPOT_X[spot.id],
    z: spot.id === "narrow" ? 1.2 : 0.6,
    radius: 3,
  }));

  const runtime: SpaceRuntime = {
    heightAt: () => 0,
    constrain: (x, z, out) => {
      out.x = clamp(x, -HALF_LENGTH + 0.8, HALF_LENGTH - 0.8);
      out.z = clamp(z, -HALF_WIDTH, HALF_WIDTH);
      return out;
    },
    colliders,
    interactables,
    spawn: { x: -23.5, z: 0.9, heading: Math.PI / 2 },
    anchors: {
      blocked: { x: SPOT_X.blocked - 3, z: 0.9, heading: Math.PI / 2 },
      broken: { x: SPOT_X.broken - 3, z: 0.9, heading: Math.PI / 2 },
      narrow: { x: SPOT_X.narrow - 3, z: 1.2, heading: Math.PI / 2 },
      together: { x: SPOT_X.together - 3, z: 0.9, heading: Math.PI / 2 },
    },
  };
  return { runtime };
}

function Flat({ color }: { color: string }) {
  return <meshLambertMaterial color={color} flatShading />;
}

function useStreet() {
  return useMemo(() => {
    const rng = mulberry32(2026);
    const box = new THREE.BoxGeometry(1, 1, 1);
    const lambert = () => new THREE.MeshLambertMaterial({ flatShading: true });

    // 보도블록: 한 장씩 조금 다른 회색.
    const pavers: { x: number; z: number; tone: number; lift: number; tilt: number }[] = [];
    for (let x = -HALF_LENGTH; x < HALF_LENGTH; x += 1.3) {
      for (let z = -3; z < 3; z += 1) {
        if (Math.abs(z + 0.5) < 0.6) continue; // 점자블록 자리
        const broken = Math.abs(x + 0.65 - SPOT_X.broken) < 1.5 && Math.abs(z + 0.5) < 1.6;
        pavers.push({ x: x + 0.65, z: z + 0.5, tone: rng(), lift: broken ? rng() * 0.09 : 0, tilt: broken ? (rng() - 0.5) * 0.5 : 0 });
      }
    }
    const PAVE_A = new THREE.Color("#C9C7BB");
    const PAVE_B = new THREE.Color("#B7B6AA");

    // 점자블록(노란 선형 블록): 깨진 구간에서는 비어 있다.
    const tactile: { x: number; warn: boolean }[] = [];
    for (let x = -HALF_LENGTH + 0.3; x < 21.4; x += 0.62) {
      if (Math.abs(x - SPOT_X.broken) < 1.6) continue;
      tactile.push({ x, warn: x > 20.4 });
    }
    const TACTILE = new THREE.Color("#E9C246");

    // 건물: 창이 있는 단순한 상자들.
    const buildings: { x: number; w: number; h: number; d: number; color: string }[] = [];
    const tones = ["#E4D8C4", "#D5DBD3", "#E7CFC0", "#CFD6DD", "#E1DCCB", "#D9C9B8"];
    let bx = -HALF_LENGTH - 2;
    let n = 0;
    while (bx < HALF_LENGTH + 2) {
      const w = 6 + rng() * 5;
      buildings.push({ x: bx + w / 2, w, h: 6 + rng() * 7, d: 8, color: tones[n++ % tones.length] });
      bx += w + 0.25;
    }
    const windows: { x: number; y: number; z: number }[] = [];
    for (const b of buildings) {
      for (let y = 4.4; y < b.h - 1; y += 2.6) {
        for (let wx = b.x - b.w / 2 + 1.3; wx < b.x + b.w / 2 - 0.9; wx += 2.1) windows.push({ x: wx, y, z: -3.02 });
      }
    }

    const paveMat = lambert();
    const tactileMat = lambert();
    const buildingMat = lambert();
    const windowMat = new THREE.MeshLambertMaterial({ flatShading: true, color: "#8FA3AE" });
    // 건물은 카메라가 보도 안쪽을 볼 때 가릴 수 있다.
    enhanceFoliage(buildingMat, { fadeNear: 2, fadeFar: 4.5 });
    enhanceFoliage(windowMat, { fadeNear: 2, fadeFar: 4.5 });

    return [
      buildInstanced(
        box,
        paveMat,
        pavers,
        (p, _i, d, c) => {
          d.position.set(p.x, -0.05 + p.lift, p.z);
          d.rotation.set(p.tilt, 0, p.tilt * 0.7);
          d.scale.set(1.26, 0.1, 0.96);
          c.copy(PAVE_A).lerp(PAVE_B, p.tone);
        },
        { receiveShadow: true },
      ),
      buildInstanced(
        box,
        tactileMat,
        tactile,
        (t, _i, d, c) => {
          d.position.set(t.x, -0.03, 0);
          d.scale.set(0.58, 0.1, t.warn ? 1.8 : 0.9);
          c.copy(TACTILE);
        },
        { receiveShadow: true },
      ),
      buildInstanced(
        box,
        buildingMat,
        buildings,
        (b, _i, d, c) => {
          d.position.set(b.x, b.h / 2, -3 - b.d / 2);
          d.scale.set(b.w, b.h, b.d);
          c.set(b.color);
        },
        { castShadow: true },
      ),
      buildInstanced(box, windowMat, windows, (w, _i, d) => {
        d.position.set(w.x, w.y, w.z);
        d.scale.set(1.1, 1.4, 0.08);
      }),
    ];
  }, []);
}

/** 멀리 보이는 남산과 타워: 지금 걷는 곳이 남산 밖이라는 것을 조용히 알려 준다. */
function useFarNamsan() {
  return useMemo(() => {
    const hill = new THREE.IcosahedronGeometry(1, 1);
    hill.scale(150, 46, 60);
    const TOP = new THREE.Color("#A9C3B1");
    const LOW = new THREE.Color("#DCE3DC");
    const baked = bakeFaceColors(hill, (c, _n, o) => {
      o.copy(LOW).lerp(TOP, Math.max(0, Math.min(1, c.y / 46 + 0.1)));
    });
    const mesh = new THREE.Mesh(baked, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
    mesh.position.set(10, -6, -210);
    return mesh;
  }, []);
}

function Scene() {
  const meshes = useStreet();
  const namsan = useFarNamsan();
  const { trunkMat, leafMat } = useMemo(() => {
    const trunk = new THREE.MeshLambertMaterial({ color: "#7A6450", flatShading: true });
    const leaf = new THREE.MeshLambertMaterial({ color: "#7FAE6E", flatShading: true });
    // 카메라에 닿을 만큼 가까울 때만 비쳐 보이게 한다. 범위가 넓으면 화면 가장자리의 가로수가 점무늬로 보인다.
    enhanceFoliage(trunk, { fadeNear: 0.5, fadeFar: 1.3 });
    enhanceFoliage(leaf, { fadeNear: 0.7, fadeFar: 1.6 });
    return { trunkMat: trunk, leafMat: leaf };
  }, []);

  useEffect(() => {
    return () => {
      for (const m of meshes) m.dispose();
      namsan.geometry.dispose();
      trunkMat.dispose();
      leafMat.dispose();
    };
  }, [meshes, namsan, trunkMat, leafMat]);

  return (
    <group>
      {/* 바닥과 차도 */}
      <mesh position={[0, -0.2, 20]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[220, 34]} />
        <Flat color="#6F7377" />
      </mesh>
      <mesh position={[0, -0.12, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[220, 6.4]} />
        <Flat color="#9D9B90" />
      </mesh>
      <mesh position={[0, -0.14, -40]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[220, 74]} />
        <Flat color="#A9A79B" />
      </mesh>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
      <primitive object={namsan} />
      <group position={[10, 40, -210]}>
        <mesh position={[0, 7, 0]}>
          <cylinderGeometry args={[0.9, 1.3, 14, 7]} />
          <meshBasicMaterial color="#EDEBE0" fog={false} />
        </mesh>
        <mesh position={[0, 15, 0]}>
          <cylinderGeometry args={[2.6, 2.6, 2.2, 9]} />
          <meshBasicMaterial color="#C3CFD4" fog={false} />
        </mesh>
        <mesh position={[0, 22, 0]}>
          <cylinderGeometry args={[0.2, 0.5, 12, 5]} />
          <meshBasicMaterial color="#DDA79C" fog={false} />
        </mesh>
      </group>

      {/* 연석: 횡단보도 앞에서는 턱을 낮춘다 */}
      <mesh position={[-3.5, 0.02, 3.15]} castShadow>
        <boxGeometry args={[47, 0.2, 0.3]} />
        <Flat color="#8F8F86" />
      </mesh>
      <mesh position={[24.6, 0.02, 3.15]}>
        <boxGeometry args={[4, 0.2, 0.3]} />
        <Flat color="#8F8F86" />
      </mesh>
      {/* 횡단보도 */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <mesh key={i} position={[21.3, -0.185, 4.2 + i * 1.4]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.8, 0.75]} />
          <Flat color="#EDEDE6" />
        </mesh>
      ))}
      {/* 신호기 기둥과 음향신호기 */}
      <group position={[22.6, 0, 2.3]}>
        <mesh position={[0, 1.6, 0]} castShadow>
          <cylinderGeometry args={[0.07, 0.09, 3.2, 6]} />
          <Flat color="#5C6660" />
        </mesh>
        <mesh position={[0, 3.3, 0.1]}>
          <boxGeometry args={[0.36, 0.8, 0.3]} />
          <Flat color="#3F4A45" />
        </mesh>
        <mesh position={[0, 1.15, 0.12]}>
          <boxGeometry args={[0.22, 0.3, 0.14]} />
          <Flat color="#E9C246" />
        </mesh>
      </group>

      {/* 가로수 */}
      {[-21, -10, 1, 12].map((x) => (
        <group key={x} position={[x, 0, 2.2]}>
          <mesh position={[0, 2.25, 0]} castShadow material={trunkMat}>
            <cylinderGeometry args={[0.13, 0.19, 4.5, 6]} />
          </mesh>
          {/* 잎은 카메라보다 높이 두고, 그래도 가까워지면 비쳐 보이게 한다 */}
          <mesh position={[0, 5.5, 0]} scale={[1.6, 1.25, 1.6]} castShadow material={leafMat}>
            <icosahedronGeometry args={[1, 0]} />
          </mesh>
          <mesh position={[0, 0.03, 0]}>
            <boxGeometry args={[1.1, 0.08, 1.1]} />
            <Flat color="#6E5A47" />
          </mesh>
        </group>
      ))}

      {/* 걸음 01: 점자블록 위에 쓰러진 킥보드 */}
      <group position={[SPOT_X.blocked, 0.08, 0]} rotation={[0, 0.5, 0]}>
        <mesh castShadow>
          <boxGeometry args={[1.05, 0.07, 0.2]} />
          <Flat color="#5FB6A6" />
        </mesh>
        <mesh position={[0.52, 0.02, 0.42]} rotation={[Math.PI / 2 - 0.12, 0, 0]} castShadow>
          <cylinderGeometry args={[0.03, 0.03, 0.95, 6]} />
          <Flat color="#3F4A45" />
        </mesh>
        <mesh position={[0.52, 0.06, 0.9]}>
          <boxGeometry args={[0.5, 0.05, 0.05]} />
          <Flat color="#3F4A45" />
        </mesh>
        {[-0.5, 0.52].map((x) => (
          <mesh key={x} position={[x, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.1, 0.1, 0.06, 8]} />
            <Flat color="#2B302E" />
          </mesh>
        ))}
      </group>

      {/* 걸음 02: 깨진 보도. 블록이 빠진 자리의 맨흙 */}
      <mesh position={[SPOT_X.broken, -0.085, 0]} rotation={[-Math.PI / 2, 0, 0.2]}>
        <planeGeometry args={[3.3, 1.5]} />
        <Flat color="#7B6F60" />
      </mesh>

      {/* 걸음 03: 보도 위에 쌓인 상자와 입간판 */}
      <group position={[SPOT_X.narrow, 0, 0]}>
        {[
          [-0.6, 0.35, -2.1, 1, 0.7, 0.8, "#C9A77A"],
          [0.45, 0.3, -1.9, 0.9, 0.6, 0.9, "#B8956B"],
          [-0.2, 0.95, -2.0, 0.8, 0.5, 0.7, "#D3B48A"],
          [-0.3, 0.3, -1.1, 0.9, 0.6, 0.8, "#BFA074"],
          [0.5, 0.82, -1.85, 0.7, 0.45, 0.7, "#C9A77A"],
        ].map(([x, y, z, w, h, d, color], i) => (
          <mesh key={i} position={[x as number, y as number, z as number]} rotation={[0, i * 0.3, 0]} castShadow receiveShadow>
            <boxGeometry args={[w as number, h as number, d as number]} />
            <Flat color={color as string} />
          </mesh>
        ))}
        {[-0.22, 0.22].map((lean) => (
          <mesh key={lean} position={[0.95, 0.55, -0.45 + lean * 0.4]} rotation={[lean, 0.3, 0]} castShadow>
            <boxGeometry args={[0.7, 1.1, 0.05]} />
            <Flat color={lean > 0 ? "#E7CFC0" : "#D9776A"} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Overlay() {
  const open = useBeyond((s) => s.open);
  const setOpen = useBeyond((s) => s.setOpen);
  const found = useJournal((s) => s.tutorialFound);
  const companion = useJournal((s) => s.companion);
  const destination = useJournal((s) => s.destination);
  const region = getRegion(destination);
  const openOverlay = useGame((s) => s.openOverlay);
  const spot = TUTORIAL_SPOTS.find((s) => s.id === open);
  const count = TUTORIAL_SPOTS.filter((s) => found.includes(s.id)).length;
  const all = count === TUTORIAL_SPOTS.length;

  if (!spot) {
    return (
      <ActivityPanel title="남산 너머의 길" collapsedLabel={`네 가지 길 가운데 ${count}가지`} walking>
        <p>
          {companion?.type === "dog" ? "안내견과 함께" : "흰지팡이와 함께"} 보도를 따라 걸으며 네 가지 길을 살펴보세요. 지금까지 {count}가지를
          살펴봤습니다.
        </p>
        <p className="note">{TUTORIAL_NOTICE}</p>
        {/* 18차 지시 4: 고른 동네가 있으면 다시 고르지 않고 그 동네의 미션으로 바로 잇는다. */}
        {all &&
          (region ? (
            <button type="button" className="button-primary is-small" onClick={() => openMission(region.id)}>
              {region.name} 미션 시작하기
            </button>
          ) : (
            <button type="button" className="button-primary is-small" onClick={() => openOverlay("seoullo")}>
              {BRAND.seoullo} 열기
            </button>
          ))}
      </ActivityPanel>
    );
  }
  const walk = walkInfo(spot.id);
  return (
    <ActivityPanel title={`${walk?.number} ${walk?.name}`} wide walking defaultOpen key={spot.id}>
      <p>
        <strong>{spot.title}</strong>
      </p>
      <p>{spot.see}</p>
      <p>{spot.why}</p>
      <p className="note">{spot.real}</p>
      <button type="button" className="button-quiet is-small" onClick={() => setOpen(null)}>
        계속 걷기
      </button>
    </ActivityPanel>
  );
}

const look = (id: WalkType) => () => {
  useBeyond.getState().setOpen(id);
  useJournal.getState().markTutorialFound(id);
};

export const beyond = defineSpace<BeyondWorld>({
  createWorld,
  Scene,
  environment: DAY,
  ambience: "street",
  Overlay,
  actions: {
    "look-blocked": look("blocked"),
    "look-broken": look("broken"),
    "look-narrow": look("narrow"),
    "look-together": look("together"),
  },
  onLeave: () => useBeyond.getState().setOpen(null),
});
