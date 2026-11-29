"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import type { FindSpec } from "./world";

/**
 * 숲길의 작은 발견(14차): 걷다가 눈에 띄면 들여다볼 수 있는 작은 것들.
 * 울타리 위의 작은 새, 이끼 낀 그루터기, 길가의 들꽃. 기본 도형으로만 만든다.
 * 찾으라고 시키지 않고, 찾아도 점수나 기록이 생기지 않는다. 가까이 가면 읽을 수 있는 짧은 글만 있다.
 */

const lambert = (color: string) => <meshLambertMaterial color={color} flatShading />;

/** 울타리 기둥 위의 작은 새. 가끔 고개를 까딱인다. */
function Bird({ find }: { find: FindSpec }) {
  const head = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    // 3초에 한 번쯤 짧게 고개를 돌리고, 몸은 숨 쉬듯 아주 조금 오르내린다.
    const turn = Math.max(0, Math.sin(t * 2.1)) ** 6;
    if (head.current) head.current.rotation.y = turn * 0.9 * Math.sin(t * 0.7);
    if (body.current) body.current.position.y = Math.sin(t * 3.2) * 0.004;
  });
  return (
    <group position={[find.x, find.y + 0.98, find.z]} rotation={[0, find.heading, 0]}>
      <group ref={body}>
        <mesh scale={[0.075, 0.07, 0.1]} castShadow>
          <sphereGeometry args={[1, 10, 8]} />
          {lambert("#8A7461")}
        </mesh>
        <mesh position={[0, -0.012, 0.03]} scale={[0.058, 0.05, 0.07]}>
          <sphereGeometry args={[1, 8, 6]} />
          {lambert("#EFE6D2")}
        </mesh>
        {/* 꼬리 */}
        <mesh position={[0, 0.012, -0.12]} rotation={[0.35, 0, 0]}>
          <boxGeometry args={[0.035, 0.012, 0.11]} />
          {lambert("#6B5847")}
        </mesh>
        <group ref={head} position={[0, 0.07, 0.07]}>
          <mesh scale={0.05}>
            <sphereGeometry args={[1, 10, 8]} />
            {lambert("#8A7461")}
          </mesh>
          <mesh position={[0, -0.004, 0.058]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.012, 0.035, 5]} />
            {lambert("#D9A441")}
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[0.032 * side, 0.01, 0.03]} scale={0.009}>
              <sphereGeometry args={[1, 6, 5]} />
              <meshBasicMaterial color="#2B2622" />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}

/** 이끼가 앉은 그루터기와 밑동의 버섯. */
function Stump({ find }: { find: FindSpec }) {
  return (
    <group position={[find.x, find.y, find.z]} rotation={[0, find.heading, 0]}>
      <mesh position={[0, 0.15, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.27, 0.33, 0.34, 9]} />
        {lambert("#6F5540")}
      </mesh>
      <mesh position={[0, 0.325, 0]}>
        <cylinderGeometry args={[0.25, 0.25, 0.02, 9]} />
        {lambert("#C9A77C")}
      </mesh>
      {/* 이끼 */}
      {[
        [0.16, 0.3, 0.12, 0.13],
        [-0.2, 0.2, 0.14, 0.11],
        [-0.05, 0.33, -0.16, 0.1],
      ].map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]} scale={[r, r * 0.45, r]}>
          <sphereGeometry args={[1, 7, 5]} />
          {lambert(i % 2 ? "#6E9462" : "#86AC6E")}
        </mesh>
      ))}
      {/* 버섯 */}
      {[
        [0.36, 0.11, 0.05],
        [0.44, 0.08, 0.16],
        [0.3, 0.07, 0.24],
      ].map(([x, h, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, h / 2, 0]}>
            <cylinderGeometry args={[0.014, 0.018, h, 6]} />
            {lambert("#F1E6D0")}
          </mesh>
          <mesh position={[0, h, 0]} scale={[1, 0.6, 1]}>
            <sphereGeometry args={[0.045 + i * 0.006, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2]} />
            {lambert(i === 1 ? "#C98F5E" : "#D9B38C")}
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** 풀 사이에 모여 핀 들꽃. */
function Flowers({ find }: { find: FindSpec }) {
  const blooms = [
    [0, 0, 0.34, "#F4F0E7"],
    [0.22, 0.1, 0.28, "#F2C94C"],
    [-0.2, 0.14, 0.31, "#B7A7D8"],
    [0.1, -0.22, 0.26, "#F4F0E7"],
    [-0.14, -0.16, 0.36, "#F2C94C"],
    [0.3, -0.1, 0.3, "#B7A7D8"],
    [-0.32, -0.02, 0.27, "#F4F0E7"],
    [0.05, 0.27, 0.33, "#F29BB4"],
    [-0.05, -0.33, 0.29, "#F29BB4"],
  ] as const;
  return (
    <group position={[find.x, find.y, find.z]} rotation={[0, find.heading, 0]}>
      {blooms.map(([x, z, h, color], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, h / 2, 0]}>
            <cylinderGeometry args={[0.008, 0.01, h, 5]} />
            {lambert("#5E8C55")}
          </mesh>
          <mesh position={[0, h, 0]} scale={[1, 0.55, 1]}>
            <sphereGeometry args={[0.045, 7, 5]} />
            {lambert(color)}
          </mesh>
          <mesh position={[0, h + 0.012, 0]} scale={0.016}>
            <sphereGeometry args={[1, 6, 4]} />
            {lambert("#E0B34A")}
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function Finds({ finds }: { finds: FindSpec[] }) {
  return (
    <group>
      {finds.map((find) => (find.kind === "bird" ? <Bird key={find.id} find={find} /> : find.kind === "stump" ? <Stump key={find.id} find={find} /> : <Flowers key={find.id} find={find} />))}
    </group>
  );
}
