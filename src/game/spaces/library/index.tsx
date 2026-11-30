"use client";

import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";
import { swayClock } from "@/game/core/instancing";
import { defineSpace } from "@/game/core/space";
import { live, useGame } from "@/game/core/store";
import type { EnvironmentPreset } from "@/game/core/types";
import { prefersReducedMotion } from "@/lib/webgl";
import { LIBRARY_TEXT as T } from "./content";
import { Furniture } from "./Furniture";
import { Outside } from "./Outside";
import { Room } from "./Room";
import { focusPoint } from "./seeThrough";
import { finishStudy, pauseForAway } from "./study";
import { SeatNotes } from "./SeatNotes";
import { StudyPanel } from "./StudyPanel";
import { createLibraryWorld, SEAT_ACTIVITY, SUN_DIRECTION, type LibraryWorld } from "./world";
import "./styles.css";

/**
 * 남산도서관(채우다)의 고정 시간대: 오후.
 * 해가 낮아서 창으로 들어온 빛이 바닥에 길게 눕는다. 방 안은 하늘빛 대신 마루에 되비친 따뜻한 빛으로 밝힌다.
 */
const AFTERNOON: EnvironmentPreset = {
  skyTop: "#7FAACB",
  skyMid: "#C6DAE4",
  skyHorizon: "#F3E3C2",
  sunColor: "#FFDCA6",
  sunDirection: SUN_DIRECTION,
  sunIntensity: 2.7,
  hemiSky: "#F3E7D2",
  hemiGround: "#E0C9A4",
  hemiIntensity: 2.05,
  fogColor: "#F1E2C4",
  fogNear: 70,
  fogFar: 300,
  // 방 전체와 창 가까이의 나무까지만 덮는다. 범위가 좁을수록 창살 그림자가 또렷하다.
  shadowExtent: 24,
};

function LibraryScene({ world }: { world: LibraryWorld }) {
  const shadows = useGame((s) => s.quality === "high");
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);

  // 자리에서 일어나면 타이머를 잠시 멈춘다. 화면 UI를 숨긴 동안에도 동작하도록 패널이 아닌 장면에서 지켜본다.
  useEffect(
    () =>
      useGame.subscribe((state, prev) => {
        if (prev.activity === SEAT_ACTIVITY && state.activity !== SEAT_ACTIVITY) pauseForAway();
      }),
    [],
  );

  useFrame((_, dt) => {
    swayClock.value += dt;
    // 책장이 캐릭터를 가릴 때 구멍을 낼 자리(몸통 높이).
    focusPoint.value.set(live.playerX, live.playerY + 1.05, live.playerZ);
  });

  return (
    <group>
      <Room world={world} shadows={shadows} />
      <Furniture world={world} />
      <Outside />
      {/* 17차: 앉아 있는 여행자(나와 함께 있는 여행자)의 머리 위 착석·몰입 시간. */}
      <SeatNotes />
      {/* 햇살 속에 떠다니는 먼지. */}
      <Sparkles
        count={70}
        scale={[20, 4.6, 10]}
        position={[2.5, 2.7, -3.6]}
        size={2.6}
        speed={reducedMotion ? 0 : 0.16}
        opacity={0.45}
        color="#FFE9BE"
      />
    </group>
  );
}

/** 의자에 앉아 있는 동안에만 책 읽기(또는 몰입하기) 화면을 띄운다. */
function LibraryOverlay() {
  const seated = useGame((s) => s.activity === SEAT_ACTIVITY);
  return seated ? <StudyPanel mode="seat" /> : null;
}

/** 글로 둘러보기: 방의 모습을 글로 전하고, 같은 타이머와 기록을 쓴다. */
function LibraryTour() {
  return (
    <>
      {T.tour.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <StudyPanel mode="tour" only="read" />
      <StudyPanel mode="tour" only="focus" />
    </>
  );
}

export const library = defineSpace<LibraryWorld>({
  createWorld: createLibraryWorld,
  Scene: LibraryScene,
  environment: AFTERNOON,
  ambience: "library",
  Overlay: LibraryOverlay,
  Tour: LibraryTour,
  // 타이머를 켜 둔 채 도서관을 나서면 그때까지의 시간을 기록하고 끝낸다.
  onLeave: () => finishStudy("leave"),
});
