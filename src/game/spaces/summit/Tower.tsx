"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clamp, mulberry32 } from "@/game/core/math";
import { bakedPiece, buildLightPoints, disposeObject, type LightPoint } from "./glow";
import { MOON_DIR, TOWER } from "./world";

/**
 * 광장 서쪽 언덕의 타워. 남산의 타워를 떠올리게 하는 로우폴리 탑이다.
 * 콘크리트 기둥 → 전망 데크 → 붉은색·흰색 안테나.
 * 밤에는 장면의 빛이 약하므로, 아래에서 올려 비춘 조명과 달빛을 면마다 미리 칠해 둔다.
 * (조명 계산이 없어 가볍고, 어느 기기에서나 같은 밝기로 보인다.)
 */

const MOON = new THREE.Vector3(...MOON_DIR).normalize();
// 선형 색 공간에서 더하는 빛. 순서대로 밤하늘의 은은한 빛, 달빛, 아래에서 올려 비추는 따뜻한 조명.
const AMBIENT = new THREE.Color(0.1, 0.13, 0.22);
const MOONLIGHT = new THREE.Color(0.16, 0.19, 0.27);
const UPLIGHT = new THREE.Color(1.0, 0.82, 0.55);
const WHITE_WASH = new THREE.Color(0.5, 0.52, 0.58);

const light = new THREE.Color();

/** 면의 바탕색에 밤의 빛을 입힌다. up은 올려 비춘 조명이 닿는 정도, wash는 안테나를 비추는 흰 조명. */
function lit(out: THREE.Color, base: THREE.Color, normal: THREE.Vector3, up: number, wash = 0): void {
  const moon = Math.max(0, normal.dot(MOON));
  light.setRGB(
    AMBIENT.r + MOONLIGHT.r * moon + UPLIGHT.r * up + WHITE_WASH.r * wash,
    AMBIENT.g + MOONLIGHT.g * moon + UPLIGHT.g * up + WHITE_WASH.g * wash,
    AMBIENT.b + MOONLIGHT.b * moon + UPLIGHT.b * up + WHITE_WASH.b * wash,
  );
  out.copy(base).multiply(light);
}

function buildTower(): THREE.Object3D[] {
  const rng = mulberry32(1969);
  const parts: THREE.BufferGeometry[] = [];

  /** 아래쪽 높이 y0에서 시작하는 원기둥 조각. */
  const piece = (
    radiusTop: number,
    radiusBottom: number,
    y0: number,
    height: number,
    sides: number,
    pick: (center: THREE.Vector3, normal: THREE.Vector3, out: THREE.Color) => void,
    open = false,
  ) => {
    const g = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, sides, 1, open);
    g.translate(0, y0 + height / 2, 0);
    parts.push(bakedPiece(g, pick));
  };
  const flat = (hex: string, up: number, wash = 0) => {
    const base = new THREE.Color(hex);
    return (_c: THREE.Vector3, n: THREE.Vector3, o: THREE.Color) => {
      lit(o, base, n, up, wash);
      o.multiplyScalar(0.97 + rng() * 0.06);
    };
  };
  /** 불 켜진 창이 띠처럼 둘러진 면. 면의 방향으로 켜진 창과 꺼진 창을 나눈다. */
  const windows = (sides: number, onHex: string, offHex: string, every: number, power: number) => {
    const on = new THREE.Color(onHex);
    const off = new THREE.Color(offHex);
    return (_c: THREE.Vector3, n: THREE.Vector3, o: THREE.Color) => {
      const index = Math.round(((Math.atan2(n.x, n.z) + Math.PI) / (Math.PI * 2)) * sides);
      if (index % every === 0) o.copy(off);
      else o.copy(on).multiplyScalar(power * (0.9 + ((index * 37) % 10) * 0.012));
    };
  };

  // --- 아래층 건물 ---
  piece(6.3, 6.6, 0, 3.0, 14, flat("#8C93A6", 0.1));
  piece(6.42, 6.5, 1.2, 0.95, 14, windows(14, "#FFD592", "#39425A", 3, 0.82), true);
  piece(6.9, 6.9, 3.0, 0.28, 14, flat("#B9BDC9", 0.3));

  // --- 콘크리트 기둥: 발치가 가장 밝고 위로 갈수록 달빛만 남는다 ---
  const SHAFT_Y0 = 3.28;
  const SHAFT_H = 12;
  const concrete = new THREE.Color("#DAD6CA");
  piece(1.9, 2.7, SHAFT_Y0, SHAFT_H, 10, (c, n, o) => {
    const t = clamp((c.y - SHAFT_Y0) / SHAFT_H, 0, 1);
    lit(o, concrete, n, 0.1 + 0.78 * Math.pow(1 - t, 1.5));
    o.multiplyScalar(0.97 + rng() * 0.06);
  });

  // --- 전망 데크 ---
  const DECK_Y = SHAFT_Y0 + SHAFT_H;
  // 데크 아랫면은 기둥을 타고 올라온 빛을 받는다.
  piece(4.7, 2.0, DECK_Y, 2.2, 12, flat("#D2D0C6", 0.34));
  // 색이 있는 빛의 띠. 타워의 얼굴이다.
  piece(4.72, 4.72, DECK_Y + 2.2, 1.25, 12, windows(12, "#8FE6F5", "#8FE6F5", 99, 0.95));
  piece(5.0, 5.0, DECK_Y + 3.45, 0.32, 12, flat("#E8E6DC", 0.22));
  piece(4.55, 4.55, DECK_Y + 3.77, 1.1, 12, windows(12, "#FFDFA6", "#3B4560", 4, 0.72));
  piece(3.5, 4.6, DECK_Y + 4.87, 0.9, 12, flat("#C9CCD4", 0.05));
  piece(2.2, 2.7, DECK_Y + 5.77, 3.0, 10, flat("#D6D4CB", 0.06, 0.25));
  piece(2.5, 2.5, DECK_Y + 8.77, 0.3, 10, flat("#E8E6DC", 0.04, 0.3));

  // --- 안테나: 붉은색과 흰색을 번갈아 칠한 띠 ---
  const MAST_Y = DECK_Y + 9.07;
  piece(1.0, 1.6, MAST_Y, 3.2, 8, flat("#D0D0CC", 0.02, 0.4));
  const RED = "#DB5A4B";
  const WHITE = "#EFEDE4";
  piece(0.62, 0.8, MAST_Y + 3.2, 2.3, 6, flat(RED, 0, 0.75));
  piece(0.5, 0.62, MAST_Y + 5.5, 2.3, 6, flat(WHITE, 0, 0.6));
  piece(0.38, 0.5, MAST_Y + 7.8, 2.3, 6, flat(RED, 0, 0.7));
  piece(0.26, 0.38, MAST_Y + 10.1, 2.0, 6, flat(WHITE, 0, 0.55));
  piece(0.08, 0.24, MAST_Y + 12.1, 2.6, 5, flat(RED, 0, 0.7));
  const TIP_Y = MAST_Y + 14.7;

  const body = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  for (const p of parts) p.dispose();

  // 빛의 띠 둘레로 번지는 빛. 겹쳐 그려서 은은하게 퍼지는 느낌을 낸다.
  const halo = (radius: number, height: number, opacity: number) => {
    const g = new THREE.CylinderGeometry(radius, radius, height, 12, 1, true);
    g.translate(0, DECK_Y + 2.82, 0);
    const m = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({
        color: "#7FDDF0",
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      }),
    );
    m.renderOrder = 3;
    return m;
  };

  // 항공 장애등(붉은 점)과 기둥 발치의 투광등.
  const RED_LIGHT = new THREE.Color("#FF5A4A");
  const FLOOD = new THREE.Color("#FFE3B0");
  const beacons: LightPoint[] = [
    { x: 0, y: TIP_Y + 0.15, z: 0, size: 2.6, color: RED_LIGHT },
    { x: 0, y: MAST_Y + 7.8, z: 0.55, size: 1.7, color: RED_LIGHT, power: 0.8 },
    { x: 0.5, y: MAST_Y + 3.2, z: -0.5, size: 1.7, color: RED_LIGHT, power: 0.8 },
  ];
  const floods: LightPoint[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4;
    floods.push({ x: Math.sin(a) * 4.6, y: 3.5, z: Math.cos(a) * 4.6, size: 1.5, color: FLOOD, power: 0.85 });
  }

  return [
    body,
    halo(5.15, 1.7, 0.2),
    halo(5.9, 2.7, 0.08),
    buildLightPoints(beacons, { twinkle: 0.55, soft: 0.05, seed: 3 }),
    buildLightPoints(floods, { soft: 0.05, seed: 5 }),
  ];
}

export function Tower() {
  const parts = useMemo(() => buildTower(), []);

  useEffect(() => () => parts.forEach(disposeObject), [parts]);

  return (
    <group position={[TOWER.x, TOWER.y, TOWER.z]} scale={TOWER.scale}>
      {parts.map((p, i) => (
        <primitive key={i} object={p} />
      ))}
    </group>
  );
}
