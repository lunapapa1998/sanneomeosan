"use client";

import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import { useJournal } from "@/lib/journal";
import { NAMSAN_SPACE_IDS } from "@/lib/traveler";
import { damp, lerp, wrapAngle } from "./math";
import { callSquirrel, closeSquirrelTalk, hasGreeted, openSquirrelTalk, useSquirrel } from "./squirrelState";
import { live, useGame } from "./store";
import type { SpaceId, SpaceRuntime } from "./types";

/** 이 거리 안으로 여행자가 처음 들어오면 한 번 다가간다(공간이 따로 정하지 않았을 때). */
const NOTICE = 7.5;
/** 다가가서 멈추는 거리. */
const STOP = 1.9;
/** 이만큼 가까우면 여행자가 날다람쥐를 부를 수 있다(공간이 따로 정하지 않았을 때). */
const REACH = 2.6;
/** 이야기하다가 이만큼 멀어지면 대화를 접고 제자리로 돌아간다. */
const LEAVE = 7;
const SPEED = 3.4;
/** 작은 여행자 곁에서 잘 보이도록 키운 크기. */
const SIZE = 1.3;

const FUR = "#8E6F52";
const FUR_DARK = "#6F5540";
const BELLY = "#F1E6D0";
const EYE = "#2B2622";

type Mode = "home" | "approach" | "talk" | "return";

function Fur({ color }: { color: string }) {
  return <meshLambertMaterial color={color} />;
}

/**
 * 날다람쥐 한 마리. 기본 도형으로만 만든다.
 * 쉴 때는 제자리에 엎드려 자거나 앉아 있고, 움직일 때는 앞뒤 다리 사이의 날개막을 펴고 미끄러지듯 난다.
 * 모든 움직임은 이 기기 안에서 계산한다. 서버로 보내는 것이 없으므로 다른 여행자에게는 보이지 않는다.
 */
export function Squirrel({ runtime, spaceId }: { runtime: SpaceRuntime; spaceId: SpaceId }) {
  const home = runtime.squirrel;
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const wings = useRef<THREE.Group>(null);
  const eyes = useRef<THREE.Group>(null);
  const tail = useRef<THREE.Group>(null);
  const s = useRef({
    mode: "home" as Mode,
    x: home?.x ?? 0,
    y: 0,
    z: home?.z ?? 0,
    heading: home?.heading ?? 0,
    /** 0 = 쉬는 자세, 1 = 나는 자세. */
    glide: 0,
    /** 0 = 자는 중, 1 = 깨어 앉음. */
    awake: 0,
    /** 공간에 들어온 뒤 흐른 시간. 들어서자마자 달려들지 않게 한다. */
    age: 0,
    /** 한 번 나는 거리(출발할 때 잰다). 높이의 포물선에 쓴다. */
    span: 1,
    near: false,
  });

  useEffect(() => {
    if (!home) return;
    useSquirrel.setState((state) => ({ count: state.count + 1, spaceId, open: false, near: false, called: false }));
    return () => {
      useSquirrel.setState((state) => ({ count: Math.max(0, state.count - 1), open: false, near: false, called: false }));
    };
  }, [home, spaceId]);

  useFrame(({ clock }, rawDt) => {
    if (!home || !root.current) return;
    const dt = Math.min(rawDt, 0.05);
    const t = clock.elapsedTime;
    const me = s.current;
    const game = useGame.getState();
    const talk = useSquirrel.getState();
    me.age += dt;

    const homeY = home.y ?? runtime.heightAt(home.x, home.z);
    const px = live.playerX;
    const pz = live.playerZ;
    const toHome = Math.hypot(px - home.x, pz - home.z);
    const toMe = Math.hypot(px - me.x, pz - me.z);
    const free = game.phase === "playing" && !game.activity && !game.overlay && !game.menuOpen && !game.sign && !game.uiHidden;

    const context = () => {
      const journal = useJournal.getState();
      return { visitedAll: NAMSAN_SPACE_IDS.every((id) => journal.visited.includes(id)), wearingDonkatsu: game.profile.hat === "donkatsu" };
    };

    /** 목표 지점으로 난다. 닿으면 true. */
    const flyTo = (tx: number, tz: number, groundFrom: number, groundTo: number): boolean => {
      const dx = tx - me.x;
      const dz = tz - me.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.12) return true;
      // 먼 길은 조금 더 빨리 난다(전망대의 정자에서 광장까지).
      const step = Math.min(dist, Math.max(SPEED, me.span / 2.6) * dt);
      me.x += (dx / dist) * step;
      me.z += (dz / dist) * step;
      me.heading = Math.atan2(dx, dz);
      // 남은 거리로 포물선을 그린다: 가운데에서 가장 높다.
      const k = Math.min(1, dist / Math.max(me.span, 0.001));
      me.y = lerp(groundTo, groundFrom, k) + Math.sin(k * Math.PI) * Math.min(1.1, 0.35 + me.span * 0.12);
      return false;
    };

    if (me.mode === "home") {
      me.x = home.x;
      me.z = home.z;
      me.y = homeY;
      me.heading += wrapAngle(home.heading - me.heading) * damp(6, dt);
      const firstMeeting = free && !hasGreeted(spaceId) && me.age > 2.5 && toHome < (home.range ?? NOTICE);
      if (talk.called || firstMeeting) {
        if (toHome <= STOP + 1.2) {
          // 이미 곁에 있다. 제자리에서 깨어나 이야기한다.
          me.mode = "talk";
          openSquirrelTalk(spaceId, context());
        } else {
          me.mode = "approach";
          me.span = Math.max(0.5, toHome - STOP);
          if (talk.called) useSquirrel.setState({ called: false });
        }
      }
    } else if (me.mode === "approach") {
      // 여행자 앞, 걸어오는 쪽에서 조금 떨어진 자리로 간다.
      const dx = me.x - px;
      const dz = me.z - pz;
      const l = Math.hypot(dx, dz) || 1;
      const tx = px + (dx / l) * STOP;
      const tz = pz + (dz / l) * STOP;
      const arrived = flyTo(tx, tz, homeY, runtime.heightAt(tx, tz));
      if (!free) {
        // 여행자가 다른 일을 시작했다. 말을 걸지 않고 돌아간다.
        me.mode = "return";
        me.span = Math.max(0.5, Math.hypot(home.x - me.x, home.z - me.z));
      } else if (arrived) {
        me.y = runtime.heightAt(me.x, me.z);
        me.mode = "talk";
        openSquirrelTalk(spaceId, context());
      }
    } else if (me.mode === "talk") {
      me.heading += wrapAngle(Math.atan2(px - me.x, pz - me.z) - me.heading) * damp(8, dt);
      if (!talk.open || toMe > LEAVE) {
        closeSquirrelTalk();
        me.mode = "return";
        me.span = Math.max(0.5, Math.hypot(home.x - me.x, home.z - me.z));
      }
    } else {
      const from = runtime.heightAt(me.x, me.z);
      if (flyTo(home.x, home.z, from, homeY) || me.span <= 0.5) me.mode = "home";
    }

    // 부를 수 있는 거리에 있을 때에만 "이야기하기" 버튼이 뜬다. 값이 바뀔 때에만 알린다.
    const near = free && !talk.open && !talk.called && me.mode === "home" && hasGreeted(spaceId) && toHome < (home.callRange ?? REACH);
    if (near !== me.near) {
      me.near = near;
      useSquirrel.setState({ near });
    }

    const flying = me.mode === "approach" || me.mode === "return";
    me.glide = lerp(me.glide, flying ? 1 : 0, damp(7, dt));
    const wantAwake = me.mode !== "home" || home.rest !== "sleep" ? 1 : 0;
    me.awake = lerp(me.awake, wantAwake, damp(4, dt));

    root.current.position.set(me.x, me.y, me.z);
    root.current.rotation.y = me.heading;
    if (body.current) {
      // 잘 때는 앞으로 엎드리고, 날 때는 몸을 눕혀 앞으로 뻗는다.
      const lying = Math.max(1 - me.awake, me.glide);
      body.current.rotation.x = lying * 1.32;
      body.current.position.y = lerp(0, 0.1, lying);
      const breath = 1 + Math.sin(t * (me.awake < 0.5 ? 1.4 : 2.4)) * (me.awake < 0.5 ? 0.035 : 0.015);
      body.current.scale.set(1, breath, 1);
    }
    if (wings.current) wings.current.scale.x = Math.max(0.001, me.glide);
    if (eyes.current) eyes.current.scale.y = lerp(0.12, 1, me.awake);
    if (tail.current) tail.current.rotation.x = lerp(-0.9, 0.5, me.glide) + Math.sin(t * 2) * 0.05;
  });

  if (!home) return null;

  return (
    <group
      ref={root}
      onClick={(event) => {
        // 날다람쥐를 직접 눌러도 부를 수 있다(부를 수 있는 거리에 있을 때만).
        event.stopPropagation();
        if (s.current.near) callSquirrel();
      }}
      scale={SIZE}
    >
      <group ref={body}>
        {/* 몸과 배 */}
        <mesh position={[0, 0.2, 0]} castShadow>
          <capsuleGeometry args={[0.115, 0.13, 6, 14]} />
          <Fur color={FUR} />
        </mesh>
        <mesh position={[0, 0.19, 0.06]} scale={[0.82, 1, 0.6]}>
          <capsuleGeometry args={[0.1, 0.1, 6, 12]} />
          <Fur color={BELLY} />
        </mesh>
        {/* 머리: 크고 둥글게 */}
        <group position={[0, 0.43, 0.035]}>
          <mesh castShadow>
            <sphereGeometry args={[0.135, 20, 16]} />
            <Fur color={FUR} />
          </mesh>
          <mesh position={[0, -0.035, 0.075]} scale={[1, 0.72, 0.7]}>
            <sphereGeometry args={[0.085, 14, 10]} />
            <Fur color={BELLY} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[0.085 * side, 0.115, -0.01]} scale={[1, 1.1, 0.5]}>
              <sphereGeometry args={[0.04, 10, 8]} />
              <Fur color={FUR_DARK} />
            </mesh>
          ))}
          {/* 눈: 날다람쥐답게 크고 까맣다. 잘 때는 가늘게 감긴다. */}
          <group ref={eyes} position={[0, 0.02, 0.105]}>
            {[-1, 1].map((side) => (
              <mesh key={side} position={[0.058 * side, 0, 0]} scale={[1, 1, 0.5]}>
                <sphereGeometry args={[0.033, 12, 10]} />
                <meshBasicMaterial color={EYE} />
              </mesh>
            ))}
          </group>
          <mesh position={[0, -0.03, 0.134]}>
            <sphereGeometry args={[0.014, 8, 6]} />
            <meshBasicMaterial color="#B8776B" />
          </mesh>
        </group>
        {/* 앞발과 뒷발 */}
        {[-1, 1].map((side) => (
          <group key={side}>
            <mesh position={[0.1 * side, 0.27, 0.07]} rotation={[0.6, 0, -0.5 * side]}>
              <capsuleGeometry args={[0.028, 0.07, 4, 8]} />
              <Fur color={FUR_DARK} />
            </mesh>
            <mesh position={[0.085 * side, 0.045, 0.06]} scale={[1, 0.6, 1.5]}>
              <sphereGeometry args={[0.042, 10, 8]} />
              <Fur color={FUR_DARK} />
            </mesh>
          </group>
        ))}
        {/* 날개막: 날 때만 양옆으로 펴진다. */}
        <group ref={wings} scale={[0.001, 1, 1]}>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[0.2 * side, 0.2, 0.01]}>
              <boxGeometry args={[0.24, 0.3, 0.012]} />
              <Fur color={BELLY} />
            </mesh>
          ))}
        </group>
        {/* 꼬리: 넓고 납작하다. */}
        <group ref={tail} position={[0, 0.1, -0.1]}>
          <mesh position={[0, 0.16, -0.03]} scale={[1.25, 1, 0.42]} castShadow>
            <capsuleGeometry args={[0.07, 0.2, 6, 12]} />
            <Fur color={FUR_DARK} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
