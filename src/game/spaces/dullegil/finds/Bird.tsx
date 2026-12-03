"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import { clamp, damp, lerp, smoothstep, wrapAngle } from "@/game/core/math";
import { live } from "@/game/core/store";
import type { FindSpec } from "../world";
import { BIRD, birdGeometries, birdMaterials } from "./birdModel";

/**
 * 울타리 기둥 위의 작은 새(18차 디자인 보완: 모양과 몸짓).
 * 안내 글 그대로 "가까이 가도 날아가지 않고 고개만 갸웃"한다. 날아가거나 자리를 떠나지 않는다.
 *
 * 몸짓(모두 이 기기에서만 움직이고, 매 프레임의 값은 React 상태가 아니라 ref 에 둔다):
 * - 혼자 있을 때: 고개를 짧게 끊어 두리번거리고(새처럼 빠르게 돌린 뒤 멈춘다), 가끔 제자리에서 콩 뛰어 방향을 바꾸고,
 *   꼬리를 까딱이고, 이따금 고개를 등 뒤로 돌려 날개깃을 고른다. 숨 쉬듯 몸이 아주 조금 부풀었다 가라앉는다.
 * - 여행자가 다가오면: 여행자 쪽으로 고개를 돌리고 좌우로 번갈아 갸웃한다. 몸도 몇 번에 나눠 콩콩 뛰며 여행자 쪽으로 돌아선다.
 * - 움직임 줄이기를 켠 기기에서는 뛰기·깃 고르기·꼬리 까딱이·숨쉬기를 멈추고, 다가온 여행자 쪽으로 천천히 고개만 돌린다.
 */

/** 울타리 기둥 윗면의 높이(기둥이 선 땅 높이 기준). 울타리(Props.tsx)의 기둥: 높이 1.02, 0.46 올리고 0.06 내려 세운다. */
const POST_TOP = 0.91;
/** 여행자가 이만큼 가까이 오면(미터) 그쪽을 본다. 새를 읽을 수 있는 거리(3.4m)보다 조금 넓다. */
const NOTICE = 5.5;
const HOP = 0.26;
const PREEN = 1.9;
const FLICK = 0.22;

interface Mind {
  /** 몸이 기둥 위에서 돌아선 정도(울타리 방향 기준). */
  yaw: number;
  hopFrom: number;
  hopTo: number;
  hopAt: number;
  nextHop: number;
  /** 머리의 지금 각도(좌우, 위아래, 갸웃)와 목표. */
  hy: number;
  hp: number;
  hr: number;
  ty: number;
  tp: number;
  tr: number;
  nextGlance: number;
  preenAt: number;
  preenSide: number;
  nextPreen: number;
  flickAt: number;
  nextFlick: number;
  tilt: number;
  nextTilt: number;
}

function newMind(): Mind {
  return { yaw: 0, hopFrom: 0, hopTo: 0, hopAt: -1, nextHop: 2.5, hy: 0, hp: 0, hr: 0, ty: 0, tp: 0, tr: 0, nextGlance: 0.8, preenAt: -1, preenSide: 1, nextPreen: 6, flickAt: -10, nextFlick: 1.5, tilt: 0.4, nextTilt: 0 };
}

export function Bird({ find, still }: { find: FindSpec; still: boolean }) {
  const geo = useMemo(() => birdGeometries(), []);
  const mat = useMemo(() => birdMaterials(), []);
  const hop = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const tail = useRef<THREE.Group>(null);
  const wingR = useRef<THREE.Group>(null);
  const wingL = useRef<THREE.Group>(null);
  const mind = useRef<Mind>(newMind());
  const eyes = useRef<THREE.Group>(null);
  /** 2026-12-03 리디자인: 3~5초마다 눈을 깜빡인다(공통 움직임 규칙). */
  const blinkAt = useRef({ next: 3, start: -10 });

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const dt = Math.min(delta, 0.1);
    const m = mind.current;
    const dx = live.playerX - find.x;
    const dz = live.playerZ - find.z;
    const dist = Math.hypot(dx, dz);
    const near = dist < NOTICE && dist > 0.05;
    // 여행자가 있는 쪽(지금 몸이 향한 쪽 기준).
    const toward = wrapAngle(Math.atan2(dx, dz) - find.heading - m.yaw);

    // --- 콩 뛰어 돌아서기 ---
    if (!still && m.hopAt < 0 && m.preenAt < 0 && t > m.nextHop) {
      m.yaw = wrapAngle(m.yaw);
      let turn: number;
      if (near && Math.abs(toward) > 0.55) turn = clamp(toward, -1.3, 1.3) * 0.85;
      else if (near) turn = (Math.random() - 0.5) * 0.35;
      // 혼자일 때는 길 쪽을 크게 벗어나지 않게 돈다.
      else turn = clamp(m.yaw + (Math.random() - 0.5) * 1.6, -1.15, 1.15) - m.yaw;
      m.hopFrom = m.yaw;
      m.hopTo = m.yaw + turn;
      m.hopAt = t;
      m.flickAt = t + HOP;
      m.nextHop = t + (near ? 1.5 + Math.random() * 2.2 : 3 + Math.random() * 4.5);
    }
    let lift = 0;
    let squash = 0;
    let flap = 0;
    if (m.hopAt >= 0) {
      const p = (t - m.hopAt) / HOP;
      if (p < 1) {
        lift = Math.sin(Math.PI * p) * 0.032;
        flap = Math.sin(Math.PI * p) * 0.3;
        m.yaw = lerp(m.hopFrom, m.hopTo, smoothstep(0, 1, p));
      } else if (p < 1.7) {
        // 내려앉을 때 몸이 살짝 눌렸다가 돌아온다.
        m.yaw = m.hopTo;
        squash = Math.sin((Math.PI * (p - 1)) / 0.7) * 0.07;
      } else {
        m.yaw = m.hopTo;
        m.hopAt = -1;
      }
    }

    // --- 깃 고르기(혼자일 때만) ---
    if (!still && !near && m.preenAt < 0 && m.hopAt < 0 && t > m.nextPreen) {
      m.preenAt = t;
      m.preenSide = Math.random() < 0.5 ? -1 : 1;
      m.nextPreen = t + 9 + Math.random() * 9;
    }
    let preen = 0;
    if (m.preenAt >= 0) {
      const p = (t - m.preenAt) / PREEN;
      // 여행자가 다가오면 깃 고르기를 멈추고 고개를 든다.
      if (p >= 1 || near) m.preenAt = -1;
      else preen = smoothstep(0, 0.18, p) * (1 - smoothstep(0.82, 1, p));
    }

    // --- 고개 ---
    if (preen > 0) {
      m.ty = m.preenSide * 2.15;
      m.tp = 0.5 + Math.sin(t * 24) * 0.14;
      m.tr = m.preenSide * 0.3;
    } else if (near) {
      if (t > m.nextTilt) {
        // 갸웃: 좌우로 번갈아 기울이고, 가끔은 똑바로 본다.
        m.tilt = Math.abs(m.tilt) > 0.1 ? (Math.random() < 0.25 ? 0.04 : -Math.sign(m.tilt) * (0.34 + Math.random() * 0.14)) : Math.random() < 0.5 ? 0.42 : -0.42;
        m.nextTilt = t + 0.8 + Math.random() * 1.4;
      }
      m.ty = clamp(toward, -1.75, 1.75);
      m.tp = -0.14;
      m.tr = still ? 0.3 : m.tilt;
    } else if (still) {
      m.ty = 0;
      m.tp = 0;
      m.tr = 0;
    } else if (t > m.nextGlance) {
      // 두리번: 새는 고개를 빠르게 돌린 뒤 잠깐 멈춘다.
      m.ty = (Math.random() - 0.5) * 2.2;
      m.tp = (Math.random() - 0.4) * 0.45;
      m.tr = Math.random() < 0.35 ? (Math.random() - 0.5) * 0.7 : 0;
      m.nextGlance = t + 0.45 + Math.random() * 1.6;
    }
    const k = still ? damp(2.2, dt) : damp(preen > 0 ? 9 : 17, dt);
    m.hy += (m.ty - m.hy) * k;
    m.hp += (m.tp - m.hp) * k;
    m.hr += (m.tr - m.hr) * k;

    // --- 꼬리 까딱이 ---
    if (!still && t > m.nextFlick) {
      m.flickAt = t;
      m.nextFlick = t + 2.2 + Math.random() * 4;
    }
    const fp = (t - m.flickAt) / FLICK;
    const flick = !still && fp >= 0 && fp < 1 ? Math.sin(Math.PI * fp) : 0;

    // 대기: 3.5% 남짓 들썩이는 숨쉬기(2026-12-03 리디자인 지시서의 3~5%).
    const breath = still ? 0 : Math.sin(t * 4.4) * 0.035;
    const bl = blinkAt.current;
    if (!still && t > bl.next) {
      bl.start = t;
      bl.next = t + 3 + Math.random() * 2;
    }
    const sinceBlink = t - bl.start;
    if (eyes.current) eyes.current.scale.y = sinceBlink >= 0 && sinceBlink < 0.16 ? Math.max(0.08, 1 - Math.sin((sinceBlink / 0.16) * Math.PI)) : 1;
    if (hop.current) {
      hop.current.position.y = lift;
      hop.current.rotation.y = m.yaw;
    }
    if (body.current) body.current.scale.set(1 + breath * 0.5 + squash * 0.5, 1 + breath - squash, 1 + breath * 0.5 + squash * 0.5);
    if (head.current) head.current.rotation.set(m.hp, m.hy, m.hr, "YXZ");
    if (tail.current) {
      tail.current.rotation.x = BIRD.tailAngle + flick * 0.5 + (still ? 0 : Math.sin(t * 4.4 + 0.6) * 0.025);
      tail.current.rotation.y = still ? 0 : Math.sin(t * 1.3) * 0.06;
    }
    // 날개: 깃을 고르는 쪽이 살짝 들리고, 뛸 때는 두 날개가 조금 벌어진다(왼쪽은 거울이라 반대로 돌린다).
    if (wingR.current) wingR.current.rotation.z = flap + (m.preenSide > 0 ? preen * 0.38 : 0);
    if (wingL.current) wingL.current.rotation.z = -(flap + (m.preenSide < 0 ? preen * 0.38 : 0));
  });

  return (
    <group position={[find.x, find.y + POST_TOP, find.z]} rotation={[0, find.heading, 0]} scale={BIRD.scale}>
      <group ref={hop}>
        <group ref={body}>
          <mesh geometry={geo.body} material={mat.feather} castShadow />
          <group ref={tail} position={[...BIRD.tail]} rotation={[BIRD.tailAngle, 0, 0]}>
            <mesh geometry={geo.tail} material={mat.feather} castShadow />
          </group>
          <group ref={wingR} position={[...BIRD.shoulder]}>
            <mesh geometry={geo.wing} material={mat.feather} castShadow />
          </group>
          <group ref={wingL} position={[-BIRD.shoulder[0], BIRD.shoulder[1], BIRD.shoulder[2]]}>
            <group scale={[-1, 1, 1]}>
              <mesh geometry={geo.wing} material={mat.feather} castShadow />
            </group>
          </group>
          <group ref={head} position={[...BIRD.neck]}>
            <mesh geometry={geo.head} material={mat.feather} castShadow />
            {/* 눈은 몸 공 가운데 높이라, 이 묶음의 세로를 줄이면 그 높이를 축으로 감긴다. */}
            <group ref={eyes}>
              <mesh geometry={geo.eyes} material={mat.eye} />
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
