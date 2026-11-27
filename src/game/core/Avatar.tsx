"use client";

import { useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { lerp } from "./math";

/**
 * 산넘어산의 여행자. 눈이 없는 미니멀 아바타.
 * 모든 방문객이 같은 얼굴을 쓰고, 옷 색만 고른다.
 * 앞쪽은 +z 방향.
 */

export interface AvatarMotion {
  /** 걸음 주기(라디안, 계속 증가). */
  phase: number;
  /** 0 = 서 있음, 1 = 걷는 중. */
  moving: number;
  /** 0 = 서 있음, 1 = 앉음. */
  sit: number;
  /** 0 = 서 있음, 1 = 누움. */
  lie: number;
  /** 누울 때 등이 세워진 각도. 다리는 이만큼 접혀 수평으로 놓인다. */
  recline: number;
}

/** 흰지팡이. 본체는 언제나 흰색이고 손잡이와 끝부분의 색만 고른다. */
export interface CaneColors {
  handle: string;
  tip: string;
}

/** 엉덩이 높이. 앉을 때 좌판에 맞추는 기준. */
export const AVATAR_HIP = 0.7;

const SKIN = "#E6CEB2";
const HAIR = "#5F6156";
const PANTS = "#76806F";
const SHOES = "#414F47";
const PACK = "#8A7560";
const PACK_FLAP = "#A58E73";

const SIT_THIGH = -1.36;
const SIT_SHIN = 1.36;

function Flat({ color }: { color: string }) {
  return <meshLambertMaterial color={color} flatShading />;
}

function Cane({ colors, swing }: { colors: CaneColors; swing: RefObject<THREE.Group | null> }) {
  return (
    <group position={[-0.02, -0.55, 0]} rotation={[-0.25, 0, 0]}>
      <group ref={swing}>
        <mesh position={[0, -0.55, 0]} castShadow>
          <cylinderGeometry args={[0.016, 0.014, 0.92, 6, 1]} />
          <Flat color="#F7F7F2" />
        </mesh>
        <mesh position={[0, 0.0, 0]}>
          <cylinderGeometry args={[0.024, 0.022, 0.22, 6, 1]} />
          <Flat color={colors.handle} />
        </mesh>
        <mesh position={[0, -1.05, 0]}>
          <cylinderGeometry args={[0.02, 0.026, 0.1, 6, 1]} />
          <Flat color={colors.tip} />
        </mesh>
      </group>
    </group>
  );
}

export function Avatar({ outfit, motion, cane }: { outfit: string; motion: RefObject<AvatarMotion>; cane?: CaneColors | null }) {
  const caneSwing = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const torso = useRef<THREE.Mesh>(null);
  const head = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const shinL = useRef<THREE.Group>(null);
  const shinR = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    const m = motion.current;
    if (!m) return;
    const t = clock.elapsedTime;
    const walk = Math.min(m.moving, 1.3) * (1 - m.lie);
    const sit = m.sit;
    const lie = m.lie;
    const sin = Math.sin(m.phase);
    const cos = Math.cos(m.phase);
    const swing = sin * 0.62 * walk;

    if (legL.current) legL.current.rotation.x = lerp(lerp(swing, SIT_THIGH, sit), -m.recline, lie);
    if (legR.current) legR.current.rotation.x = lerp(lerp(-swing, SIT_THIGH, sit), -m.recline, lie);
    if (shinL.current) shinL.current.rotation.x = lerp(Math.max(0, -cos) * 0.85 * walk, SIT_SHIN, sit);
    if (shinR.current) shinR.current.rotation.x = lerp(Math.max(0, cos) * 0.85 * walk, SIT_SHIN, sit);

    if (armL.current) {
      armL.current.rotation.x = lerp(-swing * 0.85, -0.42, sit);
      armL.current.rotation.z = lerp(0.1, 0.16, sit);
    }
    if (armR.current) {
      // 흰지팡이를 든 팔은 앞으로 내밀고, 걸을 때 지팡이 끝이 좌우로 길을 살핀다.
      const rest = cane ? -0.55 : swing * 0.85;
      armR.current.rotation.x = lerp(rest, -0.42, sit);
      armR.current.rotation.z = lerp(-0.1, -0.16, sit) - lie * 0.12;
    }
    if (caneSwing.current) caneSwing.current.rotation.z = Math.sin(m.phase) * 0.26 * walk;
    if (armL.current) armL.current.rotation.z += lie * 0.12;
    if (body.current) {
      body.current.position.y = Math.abs(sin) * 0.035 * walk;
      body.current.rotation.x = lerp(0.07 * walk, -0.05, sit);
    }
    if (torso.current) torso.current.scale.y = 1 + Math.sin(t * 1.7) * 0.012;
    if (head.current) {
      head.current.rotation.x = Math.sin(t * 0.6) * 0.025 - sit * 0.06;
      head.current.rotation.y = Math.sin(t * 0.23) * 0.06 * (1 - walk * 0.8);
    }
  });

  return (
    <group>
      <group ref={body}>
        {/* 몸통 */}
        <mesh ref={torso} position={[0, 0.98, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.31, 0.66, 7, 1]} />
          <Flat color={outfit} />
        </mesh>
        <mesh position={[0, 1.34, 0]}>
          <cylinderGeometry args={[0.075, 0.09, 0.12, 6, 1]} />
          <Flat color={SKIN} />
        </mesh>

        {/* 머리: 눈·코·입 없이 형태만 */}
        <group ref={head} position={[0, 1.6, 0]}>
          <mesh scale={[1, 1.06, 1]} castShadow>
            <icosahedronGeometry args={[0.27, 1]} />
            <Flat color={SKIN} />
          </mesh>
          <mesh position={[0, 0.025, -0.015]} rotation={[-0.42, 0, 0]} castShadow>
            <sphereGeometry args={[0.29, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.54]} />
            <Flat color={HAIR} />
          </mesh>
        </group>

        {/* 배낭: 뒤에서 보는 시간이 가장 길기 때문에 등에 표정을 준다 */}
        <mesh position={[0, 1.0, -0.27]} castShadow>
          <boxGeometry args={[0.34, 0.42, 0.17]} />
          <Flat color={PACK} />
        </mesh>
        <mesh position={[0, 1.2, -0.275]}>
          <boxGeometry args={[0.36, 0.11, 0.19]} />
          <Flat color={PACK_FLAP} />
        </mesh>

        {/* 팔 */}
        <group ref={armL} position={[0.27, 1.24, 0]}>
          <mesh position={[0.02, -0.25, 0]} castShadow>
            <cylinderGeometry args={[0.072, 0.062, 0.5, 6, 1]} />
            <Flat color={outfit} />
          </mesh>
          <mesh position={[0.02, -0.55, 0]}>
            <icosahedronGeometry args={[0.075, 0]} />
            <Flat color={SKIN} />
          </mesh>
        </group>
        <group ref={armR} position={[-0.27, 1.24, 0]}>
          <mesh position={[-0.02, -0.25, 0]} castShadow>
            <cylinderGeometry args={[0.072, 0.062, 0.5, 6, 1]} />
            <Flat color={outfit} />
          </mesh>
          <mesh position={[-0.02, -0.55, 0]}>
            <icosahedronGeometry args={[0.075, 0]} />
            <Flat color={SKIN} />
          </mesh>
          {cane && <Cane colors={cane} swing={caneSwing} />}
        </group>
      </group>

      {/* 다리 */}
      {[
        { side: 1, leg: legL, shin: shinL },
        { side: -1, leg: legR, shin: shinR },
      ].map(({ side, leg, shin }) => (
        <group key={side} ref={leg} position={[0.115 * side, AVATAR_HIP, 0]}>
          <mesh position={[0, -0.16, 0]} castShadow>
            <cylinderGeometry args={[0.1, 0.09, 0.36, 6, 1]} />
            <Flat color={PANTS} />
          </mesh>
          <group ref={shin} position={[0, -0.32, 0]}>
            <mesh position={[0, -0.15, 0]} castShadow>
              <cylinderGeometry args={[0.085, 0.075, 0.32, 6, 1]} />
              <Flat color={PANTS} />
            </mesh>
            <mesh position={[0, -0.33, 0.05]} castShadow>
              <boxGeometry args={[0.15, 0.1, 0.27]} />
              <Flat color={SHOES} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}
