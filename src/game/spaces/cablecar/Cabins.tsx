"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { enhanceFoliage } from "@/game/core/instancing";
import { CabinFrame } from "@/features/shared/props3d";
import { sharedContentOn } from "@/lib/travel";
import { Batch, flat, useSeasonPaint } from "./build";
import { stepRide, type RideParts } from "./ride";
import { SEASON_LOOK, type Season } from "./seasons";
import { useCablecar } from "./state";
import { CABIN, HANG, type CablecarWorld } from "./world";

/**
 * 로우폴리 케이블카 두 대. 한 대는 방문자가 타고, 다른 한 대는 맞은편 줄에서 반대로 움직인다.
 * 3인칭 카메라에는 벽 충돌이 없어서, 창은 유리 없이 크게 뚫고 기둥은 가늘게 했다.
 * 객차 안에서 카메라에 아주 가까운 부분은 점점이 비쳐 보이게 한다.
 */

const HW = CABIN.halfWidth;
const HL = CABIN.halfLength;
/** 문짝의 경첩 자리. */
const HINGE_X = HW - 0.06;
const HINGE_Z = HL - 0.03;

function buildCabin() {
  const body = new Batch();
  const trim = new Batch();
  const frame = new Batch();
  const floor = new Batch();
  const roof = new Batch();
  const lamp = new Batch();

  // 바닥과 아랫몸
  floor.box(HW * 2 - 0.1, 0.12, HL * 2 - 0.1, 0, -0.06, 0);
  body.box(HW * 2, 0.36, HL * 2, 0, -0.3, 0);
  trim.box(HW * 2 + 0.05, 0.08, HL * 2 + 0.05, 0, -0.13, 0);
  // 허리 높이의 옆벽과 손잡이
  for (const x of [-HW + 0.04, HW - 0.04]) {
    body.box(0.08, CABIN.wall, HL * 2, x, CABIN.wall / 2, 0);
    trim.box(0.13, 0.07, HL * 2 + 0.04, x, CABIN.wall + 0.035, 0);
    // 가는 기둥 여섯 개가 지붕을 받친다.
    for (const z of [-HL + 0.04, 0, HL - 0.04]) {
      trim.box(0.07, CABIN.roof - CABIN.wall, 0.07, x, (CABIN.roof + CABIN.wall) / 2, z);
    }
  }
  // 지붕과 실내등
  trim.box(HW * 2 + 0.26, 0.1, HL * 2 + 0.26, 0, CABIN.roof + 0.05, 0);
  roof.box(HW * 2 + 0.1, 0.16, HL * 2 + 0.1, 0, CABIN.roof + 0.18, 0);
  roof.box(HW * 2 - 0.5, 0.12, HL * 2 - 0.5, 0, CABIN.roof + 0.32, 0);
  lamp.box(0.34, 0.05, 0.34, 0, CABIN.roof - 0.03, 0);
  // 줄에 매다는 팔과 손잡이
  frame.box(0.62, 0.18, 0.9, 0, CABIN.roof + 0.46, 0);
  frame.box(0.16, HANG - CABIN.roof - 0.4, 0.22, 0, (HANG + CABIN.roof + 0.4) / 2, 0);
  frame.box(0.34, 0.3, 1.5, 0, HANG, 0);
  frame.cyl(0.16, 0.16, 0.14, 8, 0, HANG + 0.12, -0.5, 0, 0, Math.PI / 2);
  frame.cyl(0.16, 0.16, 0.14, 8, 0, HANG + 0.12, 0.5, 0, 0, Math.PI / 2);

  // 문짝: 경첩에서 가운데 쪽으로 뻗는다. 두 가지 방향만 있으면 네 짝을 다 만들 수 있다.
  const leafWidth = HINGE_X - 0.02;
  const gateToMinusX = new THREE.BoxGeometry(leafWidth, CABIN.wall - 0.05, 0.06).translate(-leafWidth / 2, CABIN.wall / 2 + 0.02, 0);
  const gateToPlusX = new THREE.BoxGeometry(leafWidth, CABIN.wall - 0.05, 0.06).translate(leafWidth / 2, CABIN.wall / 2 + 0.02, 0);

  const bodyMat = flat("#C8452F");
  const trimMat = flat("#F3E7CE");
  const frameMat = flat("#39424A");
  const floorMat = flat("#8C6A4F");
  const roofMat = flat("#F1E7D2");
  const lampMat = flat("#FFE6BA", { emissive: "#FFC676", emissiveIntensity: 0.9 });
  for (const material of [bodyMat, trimMat, frameMat, roofMat]) enhanceFoliage(material, { fadeNear: 0.45, fadeFar: 1.1 });

  const pieces: { geometry: THREE.BufferGeometry; material: THREE.Material; receive: boolean }[] = [
    { geometry: body.build(), material: bodyMat, receive: false },
    { geometry: trim.build(), material: trimMat, receive: false },
    { geometry: frame.build(), material: frameMat, receive: false },
    { geometry: floor.build(), material: floorMat, receive: true },
    { geometry: roof.build(), material: roofMat, receive: false },
    { geometry: lamp.build(), material: lampMat, receive: false },
  ];

  const paint = (season: Season) => {
    roofMat.color.set(SEASON_LOOK[season].cabinRoof);
  };
  const dispose = () => {
    for (const piece of pieces) {
      piece.geometry.dispose();
      piece.material.dispose();
    }
    gateToMinusX.dispose();
    gateToPlusX.dispose();
  };
  return { pieces, bodyMat, gateToMinusX, gateToPlusX, paint, dispose };
}

type CabinAssets = ReturnType<typeof buildCabin>;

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
}: {
  assets: CabinAssets;
  cabinRef: RefObject<THREE.Group | null>;
  gateRefs?: RefObject<(THREE.Group | null)[]>;
  /** 방문자가 타는 객차에만 여행자들의 사진 액자를 건다. */
  framed?: boolean;
}) {
  return (
    // 바깥 그룹의 원점은 줄을 잡은 자리다. 여기를 축으로 살짝 흔들린다.
    <group ref={cabinRef}>
      <group position={[0, -HANG, 0]}>
        {assets.pieces.map((piece, i) => (
          <mesh key={i} geometry={piece.geometry} material={piece.material} castShadow receiveShadow={piece.receive} />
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
            <mesh geometry={gate.plus ? assets.gateToMinusX : assets.gateToPlusX} material={assets.bodyMat} castShadow />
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
      <Cabin assets={assets} cabinRef={cabinB} />
    </group>
  );
}
