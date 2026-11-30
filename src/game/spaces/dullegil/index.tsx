"use client";

import { useEffect, useMemo } from "react";
import { defineSpace } from "@/game/core/space";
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

/** 남산둘레길의 고정 시간대: 오전. */
const MORNING: EnvironmentPreset = {
  skyTop: "#86B8D6",
  skyMid: "#C6DEE6",
  skyHorizon: "#E9EDDF",
  sunColor: "#FFE6B8",
  sunDirection: [0.78, 0.55, 0.3],
  sunIntensity: 1.75,
  hemiSky: "#DCEBF2",
  hemiGround: "#93A77C",
  hemiIntensity: 1.45,
  fogColor: "#E9EDDF",
  fogNear: 60,
  fogFar: 230,
  shadowExtent: 88,
};

function DullegilScene({ world }: { world: DullegilWorld }) {
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);

  useEffect(() => {
    return () => {
      world.terrain.dispose();
      world.pathRibbon.dispose();
    };
  }, [world]);

  return (
    <group>
      <mesh geometry={world.terrain} receiveShadow>
        <meshLambertMaterial vertexColors flatShading />
      </mesh>
      <mesh geometry={world.pathRibbon} receiveShadow>
        <meshLambertMaterial vertexColors flatShading polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
      </mesh>
      <Forest world={world} />
      <Props world={world} />
      <Finds finds={world.finds} />
      <ForestBed bed={world.bed} reducedMotion={reducedMotion} />
      <Backdrop reducedMotion={reducedMotion} />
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
