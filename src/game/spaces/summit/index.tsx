"use client";

import "./styles.css";
import { useMemo } from "react";
import { defineSpace } from "@/game/core/space";
import type { EnvironmentPreset } from "@/game/core/types";
import { prefersReducedMotion } from "@/lib/webgl";
import { City } from "./City";
import { discoverBeyond, SummitOverlay, SummitTour } from "./LockPanel";
import { Locks } from "./Locks";
import { Plaza } from "./Plaza";
import { Tower } from "./Tower";
import { createSummitWorld, MOON_DIR, type SummitWorld } from "./world";

/**
 * 남산 정상의 고정 시간대: 밤.
 * 검은색이 아니라 깊은 파란색으로 어둡게 해서 윤곽이 읽히게 한다.
 * 공통 하늘의 "해" 자리는 여기서 달이 되고, 그 빛이 서늘한 달빛이다.
 */
const NIGHT: EnvironmentPreset = {
  skyTop: "#0F1934",
  skyMid: "#1E2D55",
  skyHorizon: "#3A4A78",
  sunColor: "#C9D6F5",
  sunDirection: MOON_DIR,
  sunIntensity: 1.15,
  hemiSky: "#8EA3D8",
  hemiGround: "#3A4666",
  hemiIntensity: 1.3,
  fogColor: "#1E2B4B",
  fogNear: 55,
  fogFar: 270,
  shadowExtent: 24,
};

function SummitScene({ world }: { world: SummitWorld }) {
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  return (
    <group>
      <Plaza world={world} />
      <Locks world={world} />
      <Tower />
      <City reducedMotion={reducedMotion} />
    </group>
  );
}

/** 남산 정상(남기다): 서울 야경과 사랑의 자물쇠. */
export const summit = defineSpace<SummitWorld>({
  createWorld: createSummitWorld,
  Scene: SummitScene,
  environment: NIGHT,
  ambience: "night",
  Overlay: SummitOverlay,
  actions: { "discover-beyond": discoverBeyond },
  Tour: SummitTour,
});
