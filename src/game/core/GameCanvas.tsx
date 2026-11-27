"use client";

import { useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { isCoarsePointer } from "@/lib/webgl";
import { Atmosphere } from "./Atmosphere";
import { FollowCamera } from "./FollowCamera";
import { InputBridge } from "./InputBridge";
import { InteractionMarkers } from "./InteractionMarkers";
import { Player } from "./Player";
import { useGame } from "./store";
import type { SpaceModule } from "./types";

interface Props {
  space: SpaceModule;
  /** 주소에 ?quality=high|low 를 붙이면 자동 조절을 끄고 고정한다(점검용). */
  lockQuality: boolean;
  onContextLost: () => void;
}

/**
 * 모든 공간이 공유하는 3D 무대.
 * 공간은 풍경과 실행 정보만 제공하고, 캐릭터·카메라·입력은 여기서 붙인다.
 */
export default function GameCanvas({ space, lockQuality, onContextLost }: Props) {
  const world = useMemo(() => space.createWorld(), [space]);
  const quality = useGame((s) => s.quality);
  const coarse = useMemo(() => isCoarsePointer(), []);
  const high = quality === "high";
  const shadowSize = high ? (coarse ? 2048 : 4096) : 0;
  const Scene = space.Scene;

  return (
    <Canvas
      flat
      shadows={high ? "percentage" : false}
      dpr={high ? [1, coarse ? 1.5 : 1.75] : 1}
      camera={{ fov: 52, near: 0.3, far: 1700, position: [0, 8, 20] }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", (event) => {
          event.preventDefault();
          onContextLost();
        });
      }}
    >
      {!lockQuality && (
        <PerformanceMonitor
          onDecline={() => {
            useGame.getState().setQuality("low");
          }}
        />
      )}
      <Atmosphere preset={space.environment} shadowSize={shadowSize} />
      <Scene world={world} />
      <Player runtime={world.runtime} />
      <InteractionMarkers runtime={world.runtime} />
      <FollowCamera runtime={world.runtime} />
      <InputBridge />
    </Canvas>
  );
}
