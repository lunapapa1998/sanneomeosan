"use client";

import { defineSpace } from "./space";
import type { AmbienceScene, EnvironmentPreset, SpaceModule, SpaceRuntime } from "./types";

const NEUTRAL: EnvironmentPreset = {
  skyTop: "#9FC4DA",
  skyMid: "#CFE2E6",
  skyHorizon: "#E9EDDF",
  sunColor: "#FFF0D0",
  sunDirection: [0.5, 0.8, 0.3],
  sunIntensity: 1.6,
  hemiSky: "#DCEBF2",
  hemiGround: "#93A77C",
  hemiIntensity: 1.4,
  fogColor: "#E9EDDF",
  fogNear: 30,
  fogFar: 120,
  shadowExtent: 30,
};

/**
 * 아직 만들지 않은 공간의 자리 표시. 둥근 빈터 하나만 있다.
 * 공간을 실제로 만들 때 이 파일 대신 그 공간 폴더의 index.tsx 를 채운다.
 */
export function createPlaceholderSpace(ambience: AmbienceScene = "silent"): SpaceModule {
  const RADIUS = 14;
  const runtime: SpaceRuntime = {
    heightAt: () => 0,
    constrain: (x, z, out) => {
      const d = Math.hypot(x, z);
      const k = d > RADIUS ? RADIUS / d : 1;
      out.x = x * k;
      out.z = z * k;
      return out;
    },
    colliders: [],
    interactables: [],
    spawn: { x: 0, z: 6, heading: Math.PI },
  };
  function Scene() {
    return (
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[RADIUS + 4, 24]} />
        <meshLambertMaterial color="#A9C28C" flatShading />
      </mesh>
    );
  }
  return defineSpace({ createWorld: () => ({ runtime }), Scene, environment: NEUTRAL, ambience });
}
