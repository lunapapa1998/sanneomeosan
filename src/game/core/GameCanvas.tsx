"use client";

import { SnapshotTaker } from "@/components/Snapshot";
import { useEffect, useMemo, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { useJournal } from "@/lib/journal";
import { isCoarsePointer } from "@/lib/webgl";
import { ambience } from "./ambience";
import { Atmosphere } from "./Atmosphere";
import { FollowCamera } from "./FollowCamera";
import { InputBridge } from "./InputBridge";
import { InteractionMarkers } from "./InteractionMarkers";
import { Player } from "./Player";
import { RemoteTravelers, useTogetherRoom } from "./RemoteTravelers";
import { Squirrel } from "./Squirrel";
import { useGame } from "./store";
import type { SpaceId, SpaceModule } from "./types";

interface Props {
  space: SpaceModule;
  spaceId: SpaceId;
  /** 주소에 ?quality=high|low 를 붙이면 자동 조절을 끄고 고정한다(점검용). */
  lockQuality: boolean;
  onContextLost: () => void;
}

/**
 * 모든 공간이 공유하는 3D 무대.
 * 공간은 풍경과 실행 정보만 제공하고, 캐릭터·카메라·입력은 여기서 붙인다.
 */
export default function GameCanvas({ space, spaceId, lockQuality, onContextLost }: Props) {
  const world = useMemo(() => space.createWorld(), [space]);
  const quality = useGame((s) => s.quality);
  const override = useGame((s) => s.environment);
  // 화면 전체를 덮는 큰 화면이 떠 있는 동안에는 3D를 멈춰 배터리를 아낀다.
  const covered = useGame((s) => s.overlay !== null && s.overlay !== "spaces");
  const journalCompanion = useJournal((s) => s.companion);
  const coarse = useMemo(() => isCoarsePointer(), []);
  const high = quality === "high";
  const shadowSize = high ? (coarse ? 2048 : 4096) : 0;
  const Scene = space.Scene;
  // 동반 수단(흰지팡이·안내견)은 남산 너머의 길에서만 함께한다.
  const companion = spaceId === "beyond" ? journalCompanion : null;

  useTogetherRoom(spaceId);

  // 공간을 옮기면 이전 무대는 일부러 정리된다. 그때 생기는 "화면 연결 끊김" 신호는 고장이 아니다.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    useGame.getState().setActions(space.actions ?? {});
    ambience.setScene(space.ambience);
    return () => {
      space.onLeave?.();
      useGame.getState().setActions({});
    };
  }, [space]);

  return (
    <Canvas
      flat
      frameloop={covered ? "never" : "always"}
      shadows={high ? "percentage" : false}
      dpr={high ? [1, coarse ? 1.5 : 1.75] : 1}
      camera={{ fov: 52, near: 0.3, far: 1700, position: [0, 8, 20] }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", (event) => {
          event.preventDefault();
          if (alive.current && gl.domElement.isConnected) onContextLost();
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
      <Atmosphere preset={override ?? space.environment} shadowSize={shadowSize} />
      <Scene world={world} />
      <Player runtime={world.runtime} companion={companion} />
      <RemoteTravelers />
      {/* 날다람쥐는 이 기기에서만 그린다. 공간에 한 마리뿐이다. */}
      {world.runtime.squirrel && <Squirrel runtime={world.runtime} spaceId={spaceId} />}
      <InteractionMarkers runtime={world.runtime} />
      <SnapshotTaker />
      <FollowCamera runtime={world.runtime} />
      <InputBridge />
    </Canvas>
  );
}
