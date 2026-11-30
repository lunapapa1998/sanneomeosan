"use client";

import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { prefersReducedMotion } from "@/lib/webgl";
import { Bird } from "./finds/Bird";
import { flowersGeometryOnce, flowersMaterialOnce, flowerWind } from "./finds/flowers";
import { stumpGeometryOnce, stumpMaterialOnce } from "./finds/stump";
import type { FindSpec } from "./world";

/**
 * 숲길의 작은 발견(14차): 걷다가 눈에 띄면 들여다볼 수 있는 작은 것들.
 * 울타리 위의 작은 새, 이끼 낀 그루터기, 길가의 들꽃. 모델 파일 없이 기본 도형과 코드로만 만든다.
 * 찾으라고 시키지 않고, 찾아도 점수나 기록이 생기지 않는다. 가까이 가면 읽을 수 있는 짧은 글만 있다.
 * 18차 디자인 보완: 세 가지의 모양을 finds/ 폴더에서 새로 빚었다(자리·크기·글은 그대로).
 */

/** 이끼가 앉은 그루터기와 밑동의 버섯(한 덩어리, 면마다 각진 색). */
function Stump({ find }: { find: FindSpec }) {
  const geometry = useMemo(() => stumpGeometryOnce(), []);
  const material = useMemo(() => stumpMaterialOnce(), []);
  return (
    <group position={[find.x, find.y, find.z]} rotation={[0, find.heading, 0]}>
      <mesh geometry={geometry} material={material} castShadow receiveShadow />
    </group>
  );
}

/** 풀 사이에 모여 핀 들꽃(아홉 송이, 한 덩어리). 바람에 아주 조금 흔들린다. */
function Flowers({ find, still }: { find: FindSpec; still: boolean }) {
  const geometry = useMemo(() => flowersGeometryOnce(), []);
  const material = useMemo(() => flowersMaterialOnce(), []);
  useFrame((_, delta) => {
    if (!still) flowerWind.value += Math.min(delta, 0.1);
  });
  return (
    <group position={[find.x, find.y, find.z]} rotation={[0, find.heading, 0]}>
      <mesh geometry={geometry} material={material} />
    </group>
  );
}

export function Finds({ finds }: { finds: FindSpec[] }) {
  // 움직임 줄이기를 켠 기기에서는 새가 뛰거나 깃을 고르지 않고, 들꽃도 흔들리지 않는다(숲의 침대·하늘의 새와 같은 기준).
  const still = useMemo(() => prefersReducedMotion(), []);
  return (
    <group>
      {finds.map((find) =>
        find.kind === "bird" ? <Bird key={find.id} find={find} still={still} /> : find.kind === "stump" ? <Stump key={find.id} find={find} /> : <Flowers key={find.id} find={find} still={still} />,
      )}
    </group>
  );
}
