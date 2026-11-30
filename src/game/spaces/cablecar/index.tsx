"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import { defineSpace } from "@/game/core/space";
import { live, useGame } from "@/game/core/store";
import { prefersReducedMotion } from "@/lib/webgl";
import { openShared } from "@/features/shared/Entry";
import { Postbox } from "@/features/shared/props3d";
import { sharedContentOn } from "@/lib/travel";
import { Backdrop } from "./Backdrop";
import { Cabins } from "./Cabins";
import { Landscape } from "./Landscape";
import { CablecarOverlay, CablecarTour } from "./Overlay";
import { DEFAULT_SEASON, SEASON_ENV } from "./seasons";
import { useCablecar } from "./state";
import { Stations } from "./Stations";
import { Weather } from "./Weather";
import { MemoryRail } from "./MemoryRail";
import { createCablecarWorld, UPPER_Y, type CablecarWorld } from "./world";
import "./styles.css";

/**
 * 남산케이블카(만나다). 고정 시간대: 노을.
 * 산 아래 승강장에서 케이블카를 타고, 숲과 서울을 내려다보며 올라가, 산 위 승강장에 내린다.
 * 계절을 바꾸면 같은 공간의 나무·땅·빛·날리는 것만 달라진다(세계를 다시 만들지 않는다).
 */
function CablecarScene({ world }: { world: CablecarWorld }) {
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  const wheelLower = useRef<THREE.Mesh>(null);
  const wheelUpper = useRef<THREE.Mesh>(null);

  useEffect(() => () => world.dispose(), [world]);

  useFrame(() => {
    // 고른 계절의 하늘과 빛이 걸려 있는지 확인한다(처음 들어왔을 때와, 개발 모드에서 정리 함수가 한 번 더 불린 뒤).
    const game = useGame.getState();
    const season = useCablecar.getState().season;
    const preset = SEASON_ENV[season];
    if (game.spaceId === "cablecar" && game.environment !== preset) game.setEnvironment(preset);
    // 18차 후속: 순간 담기로 사진첩에 넣는 사진의 계절은 여기서 고른 계절이다(엽서에 "남산케이블카, 겨울"처럼 적힌다).
    live.sceneSeason = season;
  });

  return (
    <group>
      <Landscape world={world} />
      <Backdrop world={world} reducedMotion={reducedMotion} />
      <Stations world={world} wheelLower={wheelLower} wheelUpper={wheelUpper} />
      <Cabins world={world} wheelLower={wheelLower} wheelUpper={wheelUpper} reducedMotion={reducedMotion} />
      <Weather reducedMotion={reducedMotion} />
      {/* 17차: 사진 우체통은 산 위 승강장으로 옮겼다(내린 뒤에 쓰는 곳). 그 곁의 서쪽 난간에 여행자들의 사진이 걸린다. */}
      {sharedContentOn() && <Postbox x={world.postbox.x} y={UPPER_Y} z={world.postbox.z} heading={world.postbox.heading} />}
      {sharedContentOn() && <MemoryRail />}
    </group>
  );
}

export const cablecar = defineSpace<CablecarWorld>({
  createWorld: createCablecarWorld,
  Scene: CablecarScene,
  environment: SEASON_ENV[DEFAULT_SEASON],
  ambience: "dusk",
  Overlay: CablecarOverlay,
  actions: {
    // 18차 후속(지시 22): 우체통 앞에서 열면 엽서를 넣을 수 있는 화면(postbox), 난간에서 열면 걸린 엽서만 둘러보는 화면이다.
    // 엽서를 넣는 일은 게임 속 우체통 앞에서만 할 수 있다.
    "shared-postcard": () => {
      if (useGame.getState().nearbyId === "photo-postbox") useGame.getState().openOverlay("postbox");
      else openShared("postcard");
    },
  },
  Tour: CablecarTour,
  onLeave: () => {
    // 타던 중에 떠나도 다음에는 승강장에서 다시 시작한다. 덮어쓴 하늘과 빛도 돌려놓는다.
    useCablecar.getState().reset();
    useGame.getState().setEnvironment(null);
    live.sceneSeason = null;
  },
});
