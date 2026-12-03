"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { prefersReducedMotion } from "@/lib/webgl";
import { damp, lerp, wrapAngle } from "./math";
import { DOG, dogGeometries, dogMaterials } from "./npc/dogModel";
import { live } from "./store";
import type { SpaceRuntime } from "./types";

/**
 * 안내견. 이동을 함께하는 동반자로 표현한다.
 * 수집하거나 능력치를 겨루는 대상이 아니므로 종류는 하나이고 꾸미기 요소도 없다.
 * 방문자의 왼쪽에서 반걸음 앞서 걷는다.
 * 18차 디자인 보완: 상자 몇 개였던 모양을 일하는 개의 모습으로 다듬었다(모양은 npc/dogModel.ts).
 * 걸을 때는 다리가 두 마디로 접히는 차분한 걸음, 서 있을 때는 숨쉬기와 가끔 방문자를 올려다보는 눈길, 느긋한 꼬리.
 */
export function GuideDog({ runtime }: { runtime: SpaceRuntime }) {
  const group = useRef<THREE.Group>(null);
  const trunk = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const earL = useRef<THREE.Group>(null);
  const earR = useRef<THREE.Group>(null);
  const legs = useRef<(THREE.Group | null)[]>([]);
  const lowers = useRef<(THREE.Group | null)[]>([]);
  const tail = useRef<THREE.Group>(null);
  const tailTip = useRef<THREE.Group>(null);
  const eyes = useRef<THREE.Group>(null);
  const restFace = useRef<THREE.Group>(null);
  const state = useRef({ ready: false, x: 0, z: 0, heading: 0, phase: 0, still: 0, glanceAt: 6, glanceStart: -10, gaze: 0, blinkAt: 3, blinkStart: -10, resting: false, restAt: -10 });
  const geo = useMemo(() => dogGeometries(), []);
  const mat = useMemo(() => dogMaterials(), []);
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = clock.elapsedTime;
    const s = state.current;
    const h = live.heading;
    // 왼쪽으로 0.62, 앞으로 0.4
    const tx = live.playerX + Math.cos(h) * 0.62 + Math.sin(h) * 0.4;
    const tz = live.playerZ - Math.sin(h) * 0.62 + Math.cos(h) * 0.4;
    if (!s.ready) {
      s.ready = true;
      s.x = tx;
      s.z = tz;
      s.heading = h;
    }
    const k = damp(8, dt);
    const moved = Math.hypot(tx - s.x, tz - s.z);
    s.x = lerp(s.x, tx, k);
    s.z = lerp(s.z, tz, k);
    s.heading += wrapAngle(h - s.heading) * damp(7, dt);
    s.phase += Math.min(moved * 9, 14 * dt * (live.moving > 0.05 ? 1 : 0));
    const walk = Math.min(1, live.moving);
    if (group.current) {
      group.current.position.set(s.x, runtime.heightAt(s.x, s.z), s.z);
      group.current.rotation.y = s.heading;
    }
    // 걸음: 대각선의 두 다리가 함께 움직이는 차분한 속보. 다리를 앞으로 내딛는 동안 아래 마디를 접어 발을 든다.
    for (let i = 0; i < 4; i++) {
      const phase = s.phase + (i % 2 === 0 ? 0 : Math.PI) + (i > 1 ? Math.PI : 0);
      const leg = legs.current[i];
      if (leg) leg.rotation.x = Math.sin(phase) * 0.45 * walk;
      const lower = lowers.current[i];
      if (lower) lower.rotation.x = Math.max(0, -Math.cos(phase)) * (i < 2 ? 0.75 : 0.5) * walk;
    }
    // 서 있는 동안: 숨쉬기, 그리고 몇 초에 한 번 방문자를 올려다보는 눈길(방문자는 개의 오른쪽 뒤에 있다).
    s.still = walk < 0.1 ? s.still + dt : 0;
    if (!reducedMotion && s.still > 2.5 && t > s.glanceAt) {
      s.glanceStart = t;
      s.glanceAt = t + 7 + Math.random() * 5;
    }
    const sinceGlance = t - s.glanceStart;
    const glancing = s.still > 0 && sinceGlance >= 0 && sinceGlance < 1.8;
    s.gaze = lerp(s.gaze, glancing ? 1 : 0, damp(3.5, dt));
    if (trunk.current) {
      const bob = (1 - Math.cos(s.phase * 2)) * 0.006 * walk;
      // 대기: 3% 남짓 들썩이는 숨쉬기(2026-12-03 리디자인 지시서).
      const breath = reducedMotion ? 0 : Math.sin(t * 2.1) * 0.03 * (1 - walk);
      trunk.current.position.y = bob;
      trunk.current.scale.set(1 + breath, 1 + breath, 1);
    }
    // 2026-12-03 리디자인: 쉬는 중(멈춘 지 3초 뒤)에는 시안 얼굴(감은 눈 + 혀), 걷는 중에는 눈 뜬 차분한 얼굴(입 다묾).
    // 앉은 자세는 만들지 않는다(기획자 결정). 얼굴이 바뀔 때 고개를 기울이고 꼬리를 크게 흔든다.
    const resting = s.still > 3 && !glancing;
    if (resting !== s.resting) {
      s.resting = resting;
      s.restAt = t;
    }
    if (!reducedMotion && t > s.blinkAt) {
      s.blinkStart = t;
      s.blinkAt = t + 3 + Math.random() * 2;
    }
    const sinceBlink = t - s.blinkStart;
    const blink = sinceBlink >= 0 && sinceBlink < 0.16 ? Math.sin((sinceBlink / 0.16) * Math.PI) : 0;
    if (eyes.current) {
      eyes.current.visible = !resting;
      eyes.current.scale.y = Math.max(0.08, 1 - blink);
    }
    if (restFace.current) restFace.current.visible = resting;
    const sinceRest = t - s.restAt;
    const restTilt = !reducedMotion && sinceRest < 0.9 ? Math.sin((sinceRest / 0.9) * Math.PI) * 0.18 : 0;
    if (head.current) {
      head.current.rotation.z = restTilt;
      // 걸을 때는 고개가 걸음에 맞춰 살짝 끄덕이고, 눈길을 줄 때는 방문자 쪽으로 고개를 들어 돌린다.
      head.current.rotation.x = Math.sin(s.phase * 2 + 0.6) * 0.035 * walk - 0.18 * s.gaze;
      head.current.rotation.y = -0.5 * s.gaze;
    }
    for (const [ear, side] of [
      [earL.current, -1],
      [earR.current, 1],
    ] as const) {
      if (!ear) continue;
      ear.rotation.x = Math.sin(s.phase * 2 + side) * 0.12 * walk;
      ear.rotation.z = side * (0.06 + 0.05 * walk * Math.abs(Math.sin(s.phase)));
    }
    if (tail.current) {
      // 느긋하게 흔드는 굵은 꼬리. 걸을 때 조금 더 흔든다.
      const wag = reducedMotion ? 0 : Math.sin(t * (sinceRest < 1.2 ? 9 : 2.4)) * (0.16 + 0.12 * walk + (sinceRest < 1.2 ? 0.3 * (1 - sinceRest / 1.2) : 0));
      tail.current.rotation.z = wag;
      if (tailTip.current) tailTip.current.rotation.z = reducedMotion ? 0 : Math.sin(t * 2.4 - 0.8) * 0.2;
    }
  });

  return (
    <group ref={group} dispose={null}>
      <group ref={trunk}>
        {/* 몸통·목·하네스·손잡이 */}
        <mesh geometry={geo.body} material={mat.coat} castShadow />
        <group ref={head} position={DOG.head}>
          <mesh geometry={geo.head} material={mat.coat} castShadow />
          {/* 눈은 머리 중앙 높이(깜빡일 때 이 높이를 축으로 납작해진다). */}
          <group ref={eyes}>
            <mesh geometry={geo.eyes} material={mat.eye} />
          </group>
          <group ref={restFace} visible={false}>
            <mesh geometry={geo.eyesRest} material={mat.eye} />
            <mesh geometry={geo.mouthRest} material={mat.eye} position={DOG.mouth} />
          </group>
          {([-1, 1] as const).map((side) => (
            <group key={side} ref={side < 0 ? earL : earR} position={[side * DOG.ear[0], DOG.ear[1], DOG.ear[2]]}>
              <mesh geometry={side < 0 ? geo.earL : geo.earR} material={mat.coat} />
            </group>
          ))}
        </group>
        {/* 꼬리: 풍성한 털 덩어리. 뒤로 비스듬히 들고 끝이 살짝 위로. */}
        <group ref={tail} position={DOG.tail} rotation={[-0.85, 0, 0]}>
          <mesh geometry={geo.tailBase} material={mat.coat} />
          <group ref={tailTip} position={[0, DOG.tailBase, 0]} rotation={[0.4, 0, 0]}>
            <mesh geometry={geo.tailTip} material={mat.coat} />
          </group>
        </group>
        {/* 다리: 위 마디(어깨·엉덩이를 축으로 흔든다)와 아래 마디(무릎에서 접힌다). */}
        {DOG.legs.map((spot, i) => {
          const front = i < 2;
          return (
            <group
              key={i}
              position={spot}
              ref={(g) => {
                legs.current[i] = g;
              }}
            >
              <mesh geometry={front ? geo.frontUpper : geo.rearUpper} material={mat.coat} castShadow />
              <group
                position={front ? DOG.frontKnee : DOG.rearKnee}
                ref={(g) => {
                  lowers.current[i] = g;
                }}
              >
                <mesh geometry={front ? geo.frontLower : geo.rearLower} material={mat.coat} castShadow />
              </group>
            </group>
          );
        })}
      </group>
    </group>
  );
}
