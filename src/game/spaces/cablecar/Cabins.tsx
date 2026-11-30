"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { CabinFrame } from "@/features/shared/props3d";
import { live } from "@/game/core/store";
import { sharedContentOn } from "@/lib/travel";
import { useSeasonPaint } from "./build";
import { buildCabin, HINGE_X, HINGE_Z, type CabinAssets } from "./cabinModel";
import { stepRide, type RideParts } from "./ride";
import { useCablecar } from "./state";
import { CABIN, HANG, type CablecarWorld } from "./world";

/**
 * 로우폴리 케이블카 두 대. 한 대는 방문자가 타고, 다른 한 대는 맞은편 줄에서 반대로 움직인다.
 * 18차 디자인 보완: 모양은 cabinModel.ts 에 있다(깎은 팔각 몸통, 사방의 비치는 유리와 창틀, 두 짝 문, 둥근 지붕, 옆으로 휜 매달기 팔).
 * 유리는 깊이를 쓰지 않는 반투명이라 3인칭 카메라가 객차 너머를 볼 때도, 안에서 볼 때도 풍경을 가리지 않는다.
 * 객차 안에서 카메라에 아주 가까운 부분은 점점이 비쳐 보이게 한다.
 */

const HW = CABIN.halfWidth;

/** 문짝 네 개의 자리: [아래 승강장 쪽 +x, -x, 위 승강장 쪽 +x, -x]. ride.ts의 순서와 같다. */
const GATES: { x: number; z: number; plus: boolean }[] = [
  { x: HINGE_X, z: HINGE_Z, plus: true },
  { x: -HINGE_X, z: HINGE_Z, plus: false },
  { x: HINGE_X, z: -HINGE_Z, plus: true },
  { x: -HINGE_X, z: -HINGE_Z, plus: false },
];

function Cabin({
  assets,
  cabinRef,
  gateRefs,
  framed,
  mirrored,
}: {
  assets: CabinAssets;
  cabinRef: RefObject<THREE.Group | null>;
  gateRefs?: RefObject<(THREE.Group | null)[]>;
  /** 방문자가 타는 객차에만 여행자들의 사진 액자를 건다. */
  framed?: boolean;
  /** 맞은편 줄의 객차는 반 바퀴 돌려, 매달기 팔이 그 줄의 바깥쪽(서쪽)으로 비켜 오르게 한다(철탑의 버팀대를 피한다). */
  mirrored?: boolean;
}) {
  return (
    // 바깥 그룹의 원점은 줄을 잡은 자리다. 여기를 축으로 살짝 흔들린다.
    <group ref={cabinRef}>
      <group position={[0, -HANG, 0]} rotation={[0, mirrored ? Math.PI : 0, 0]}>
        {assets.pieces.map((piece, i) => (
          <mesh key={i} geometry={piece.geometry} material={piece.material} castShadow={piece.cast} receiveShadow={piece.receive} />
        ))}
        {/* 허리 높이 벽의 안쪽에 건다. 창은 그대로 뚫려 있어 풍경을 가리지 않는다. */}
        {framed && sharedContentOn() && <CabinFrame position={[-HW + 0.1, CABIN.wall * 0.5 + 0.02, 0]} rotationY={Math.PI / 2} />}
        {GATES.map((gate, i) => (
          <group
            key={i}
            position={[gate.x, 0, gate.z]}
            ref={(node) => {
              if (gateRefs?.current) gateRefs.current[i] = node;
            }}
          >
            <mesh geometry={(gate.plus ? assets.toMinusX : assets.toPlusX).solid} material={assets.shellMat} castShadow />
            <mesh geometry={(gate.plus ? assets.toMinusX : assets.toPlusX).glass} material={assets.glassMat} />
          </group>
        ))}
      </group>
    </group>
  );
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable;
}

export function Cabins({
  world,
  wheelLower,
  wheelUpper,
  reducedMotion,
}: {
  world: CablecarWorld;
  wheelLower: RefObject<THREE.Mesh | null>;
  wheelUpper: RefObject<THREE.Mesh | null>;
  reducedMotion: boolean;
}) {
  const assets = useMemo(() => buildCabin(), []);
  const cabinA = useRef<THREE.Group>(null);
  const cabinB = useRef<THREE.Group>(null);
  const gates = useRef<(THREE.Group | null)[]>([null, null, null, null]);
  const parts = useRef<RideParts>({ cabinA: null, cabinB: null, gates: [], wheels: [null, null] });

  useSeasonPaint(assets.paint);
  useEffect(() => assets.dispose, [assets]);

  // 도착한 뒤에는 E 키로도 내릴 수 있다(공통 조작과 같은 키).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "KeyE" || e.repeat || isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      // 18차 후속(지시 16): 순간 담기를 하는 동안에는 E 키로 내리지 않는다(촬영 중에 객차에서 내려지지 않게).
      if (live.snapOpen) return;
      useCablecar.getState().requestExit();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useFrame((state, dt) => {
    const p = parts.current;
    p.cabinA = cabinA.current;
    p.cabinB = cabinB.current;
    p.gates = gates.current;
    p.wheels[0] = wheelLower.current;
    p.wheels[1] = wheelUpper.current;
    const portrait = state.size.width < state.size.height * 0.8;
    stepRide(world.rig, p, dt, state.clock.elapsedTime, reducedMotion, portrait);
  });

  return (
    <group>
      <Cabin assets={assets} cabinRef={cabinA} gateRefs={gates} framed />
      <Cabin assets={assets} cabinRef={cabinB} mirrored />
    </group>
  );
}
