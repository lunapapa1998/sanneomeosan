"use client";

import { useEffect, useMemo } from "react";
import { defineSpace } from "@/game/core/space";
import { LightShafts, Motes } from "@/game/core/Sunlight";
import type { EnvironmentPreset } from "@/game/core/types";
import { prefersReducedMotion } from "@/lib/webgl";
import { openShared } from "@/features/shared/Entry";
import { Backdrop } from "./Backdrop";
import { Finds } from "./Finds";
import { Forest } from "./Forest";
import { ForestBed } from "./ForestBed";
import { DullegilOverlay, DullegilTour, quitMeditation } from "./Meditation";
import { Props } from "./Props";
import { createDullegilWorld, type DullegilWorld } from "./world";

/**
 * 남산둘레길의 고정 시간대: 오전.
 * 18차(디자인 고도화): 볕을 조금 더 따뜻하게, 땅에서 되비치는 빛을 연둣빛으로, 그림자는 부드럽고 옅게, 하늘에 몽글한 구름을 띄웠다.
 * 색을 바꾼 것이지 시간대나 해의 방향을 바꾼 것이 아니다(벤치·데크의 그림자 방향은 그대로다).
 */
const MORNING: EnvironmentPreset = {
  skyTop: "#79B1DA",
  skyMid: "#BEDDEB",
  skyHorizon: "#EAF0E2",
  sunColor: "#FFE0AA",
  sunDirection: [0.78, 0.55, 0.3],
  sunIntensity: 1.9,
  hemiSky: "#DDEDF5",
  hemiGround: "#A2B57E",
  hemiIntensity: 1.42,
  fogColor: "#E8EFE0",
  fogNear: 60,
  fogFar: 230,
  shadowExtent: 88,
  clouds: 0.55,
  shadowSoftness: 3.2,
  shadowStrength: 0.7,
};

function DullegilScene({ world }: { world: DullegilWorld }) {
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  // 18차: 숲길에 비쳐 드는 햇살과 그 속을 떠다니는 꽃가루.
  const shafts = useMemo(
    () => world.sunbeams.map((p, i) => ({ x: p.x, y: p.y - 0.3, z: p.z, length: 15 + (i % 3) * 2.5, width: 2.1 + (i % 2) * 0.9 })),
    [world],
  );
  const moteAreas = useMemo(() => world.sunbeams.map((p) => ({ x: p.x, y: p.y, z: p.z, radius: 3.4, height: 3.6 })), [world]);

  useEffect(() => {
    return () => {
      world.terrain.dispose();
      world.pathRibbon.dispose();
    };
  }, [world]);

  return (
    <group>
      {/* 18차: 땅은 부드러운 명암(격자점마다 섞은 기울기와 색). 길과 나무, 시설물은 예전처럼 각진 로우폴리다. */}
      <mesh geometry={world.terrain} receiveShadow>
        <meshLambertMaterial vertexColors />
      </mesh>
      <mesh geometry={world.pathRibbon} receiveShadow>
        <meshLambertMaterial vertexColors flatShading polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
      </mesh>
      <Forest world={world} />
      <Props world={world} />
      <Finds finds={world.finds} />
      <ForestBed bed={world.bed} reducedMotion={reducedMotion} />
      <Backdrop reducedMotion={reducedMotion} />
      <LightShafts shafts={shafts} sunDirection={MORNING.sunDirection} strength={0.095} near={6} nearSpan={12} still={reducedMotion} />
      <Motes areas={moteAreas} perArea={12} still={reducedMotion} />
    </group>
  );
}

export const dullegil = defineSpace<DullegilWorld>({
  createWorld: createDullegilWorld,
  Scene: DullegilScene,
  environment: MORNING,
  ambience: "forest",
  Overlay: DullegilOverlay,
  actions: { "shared-forest": () => openShared("forest") },
  Tour: DullegilTour,
  onLeave: quitMeditation,
});
