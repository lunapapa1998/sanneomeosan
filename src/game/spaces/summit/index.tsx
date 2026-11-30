"use client";

import "./styles.css";
import { useMemo } from "react";
import { defineSpace } from "@/game/core/space";
import type { EnvironmentPreset } from "@/game/core/types";
import { prefersReducedMotion } from "@/lib/webgl";
import { Backdrop } from "./Backdrop";
import { City } from "./City";
import { SummitOverlay, SummitTour } from "./LockPanel";
import { openPanorama } from "./Panorama";
import { Locks } from "./Locks";
import { Plaza } from "./Plaza";
import { Tower } from "./Tower";
import { createSummitWorld, MOON_DIR, type SummitWorld } from "./world";

/**
 * 남산 정상의 고정 시간대: 밤.
 * 하늘과 안개의 색은 난간 너머에 세운 실제 서울 야경 사진의 밤하늘에 맞췄다(사진의 위와 옆이 하늘로 자연스럽게 이어지게).
 * 광장을 비추는 빛(달빛, 하늘빛)은 그대로다. 공통 하늘의 "해" 자리는 여기서 달이 되고, 그 빛이 서늘한 달빛이다.
 */
const NIGHT: EnvironmentPreset = {
  skyTop: "#0C0D15",
  skyMid: "#20232E",
  skyHorizon: "#31343D",
  sunColor: "#C9D6F5",
  sunDirection: MOON_DIR,
  sunIntensity: 1.15,
  hemiSky: "#8EA3D8",
  hemiGround: "#3A4666",
  hemiIntensity: 1.3,
  fogColor: "#1B1E28",
  fogNear: 55,
  fogFar: 270,
  shadowExtent: 24,
  // 18차: 밤하늘의 구름은 사진(원경)과 어긋나므로 띄우지 않는다. 그림자만 부드럽고 옅게.
  shadowSoftness: 2.6,
  shadowStrength: 0.72,
};

function SummitScene({ world }: { world: SummitWorld }) {
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  return (
    <group>
      <Plaza world={world} />
      <Locks world={world} />
      <Tower />
      <City reducedMotion={reducedMotion} />
      <Backdrop />
    </group>
  );
}

/** 남산 정상(만나다): 실제 서울의 밤과 사랑의 자물쇠. */
export const summit = defineSpace<SummitWorld>({
  createWorld: createSummitWorld,
  Scene: SummitScene,
  environment: NIGHT,
  ambience: "night",
  Overlay: SummitOverlay,
  // 17차: 망원경(예전 이름 discover-beyond 그대로)은 서울 파노라마를 연다. 서울로로 가던 연결은 뗐다.
  actions: { "discover-beyond": openPanorama },
  Tour: SummitTour,
});
