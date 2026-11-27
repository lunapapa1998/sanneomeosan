"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { buildInstanced } from "@/game/core/instancing";
import { lerp, mulberry32, smoothstep } from "@/game/core/math";
import { Batch, flat, useSeasonPaint } from "./build";
import { SEASON_ENV, SEASON_LOOK, SUN_DIRECTION, type Season } from "./seasons";
import { FLOOR_Y, SUMMIT_Y, TOWER, type CablecarWorld } from "./world";

/**
 * 걸어서 닿지 않는 풍경: 산 아래 서울, 강, 먼 산, 구름, 꼭대기의 타워.
 * 서울 전체를 본뜬 것이 아니라, 노을 속에 펼쳐진 도시의 인상만 상자 수백 개로 옮겼다.
 * 도시와 바닥은 장면의 빛과 안개를 그대로 받으므로 계절(빛)이 바뀌면 함께 달라진다.
 * 안개 너머의 먼 산과 구름만 색을 직접 칠한다.
 */

const SUN = new THREE.Vector3(...SUN_DIRECTION).normalize();
const CITY = ["#CFC8BF", "#BDB9B4", "#D8CDBF", "#AEB2B8", "#C7BCB0", "#B9A99C"].map((c) => new THREE.Color(c));
/** 강이 흐르는 자리(산 아래쪽 멀리). */
const RIVER = { x: -40, z: 560, angle: 0.24, halfWidth: 34 };

function jitterGeometry(geometry: THREE.BufferGeometry, amount: number, seed: number): void {
  // 같은 자리에 있는 꼭짓점은 같은 만큼 움직여야 면이 벌어지지 않는다.
  const pos = geometry.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed) * 43758.5453;
    const k = 1 + ((h - Math.floor(h)) * 2 - 1) * amount;
    pos.setXYZ(i, x * k, y, z * k);
  }
  pos.needsUpdate = true;
}

function buildBackdrop(world: CablecarWorld) {
  const rng = mulberry32(5150);
  const objects: THREE.Object3D[] = [];
  const disposables: { dispose(): void }[] = [];
  const color = new THREE.Color();
  const tmp = new THREE.Color();

  // ---------- 도시 바닥과 강 ----------
  const floorGeo = new THREE.CircleGeometry(1500, 48);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = flat("#BBAA96");
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = FLOOR_Y - 0.12;
  objects.push(floor);

  const riverGeo = new THREE.PlaneGeometry(2400, RIVER.halfWidth * 2);
  riverGeo.rotateX(-Math.PI / 2);
  const riverMat = new THREE.MeshBasicMaterial({ color: "#FBD3A2" });
  const river = new THREE.Mesh(riverGeo, riverMat);
  river.position.set(RIVER.x, FLOOR_Y + 0.2, RIVER.z);
  river.rotation.y = RIVER.angle;
  objects.push(river);
  disposables.push(floorGeo, floorMat, riverGeo, riverMat);

  // ---------- 건물 ----------
  const riverCos = Math.cos(RIVER.angle);
  const riverSin = Math.sin(RIVER.angle);
  const dry = world.buildings.filter((b) => {
    // 강 위에 선 건물은 뺀다.
    const across = (b.x - RIVER.x) * riverSin + (b.z - RIVER.z) * riverCos;
    return Math.abs(across) > RIVER.halfWidth + Math.max(b.w, b.d) * 0.6;
  });
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  boxGeo.translate(0, 0.5, 0);
  const cityMat = new THREE.MeshLambertMaterial({ flatShading: true });
  const city = buildInstanced(boxGeo, cityMat, dry, (b, _i, d) => {
    d.position.set(b.x, FLOOR_Y - 0.5, b.z);
    d.rotation.set(0, b.spin, 0);
    d.scale.set(b.w, b.h + 0.5, b.d);
  });
  objects.push(city);
  disposables.push(boxGeo, cityMat, city);

  // 이른 저녁의 불빛. 안개에 묻히지 않게 따로 그린다.
  const lightGeo = new THREE.BufferGeometry();
  lightGeo.setAttribute("position", new THREE.BufferAttribute(world.cityLights, 3));
  const lightMat = new THREE.PointsMaterial({ color: "#FFDCA6", size: 3, sizeAttenuation: false, fog: false });
  const lights = new THREE.Points(lightGeo, lightMat);
  objects.push(lights);
  disposables.push(lightGeo, lightMat);

  // ---------- 타워 ----------
  // 남산 꼭대기의 타워. 둘레길에서 보이는 타워와 같은 생김새로 맞췄다.
  const towerBody = new Batch().at(TOWER.x, SUMMIT_Y - 1.2, TOWER.z);
  towerBody
    .cyl(6.2, 7.2, 4.2, 8, 0, 2.1, 0)
    .cyl(1.7, 2.4, 20, 8, 0, 14, 0)
    .cyl(4.7, 2, 3, 10, 0, 25.4, 0)
    .cyl(4.2, 4.7, 1.5, 10, 0, 29.9, 0)
    .cyl(0.75, 1.2, 8.6, 6, 0, 34.9, 0)
    .cyl(0.27, 0.38, 4.2, 5, 0, 45.6, 0);
  const towerGlass = new Batch().at(TOWER.x, SUMMIT_Y - 1.2, TOWER.z).cyl(4.75, 4.75, 2.1, 10, 0, 28, 0);
  const towerRed = new Batch().at(TOWER.x, SUMMIT_Y - 1.2, TOWER.z);
  towerRed.cyl(0.38, 0.54, 4.3, 5, 0, 41.35, 0).cyl(0.14, 0.27, 3.6, 5, 0, 49.5, 0);
  const towerParts: [Batch, THREE.Material][] = [
    [towerBody, flat("#E6E2D6")],
    [towerGlass, flat("#F3D9A6", { emissive: "#F5C77A", emissiveIntensity: 0.55 })],
    [towerRed, flat("#D9705E")],
  ];
  for (const [batch, material] of towerParts) {
    const geometry = batch.build();
    objects.push(new THREE.Mesh(geometry, material));
    disposables.push(geometry, material);
  }

  // ---------- 먼 산 ----------
  // 안개가 끝나는 거리 바깥이라 빛을 받지 않는다. 밑동은 지평선 색, 위로 갈수록 실루엣 색.
  const ridgeGeos: THREE.BufferGeometry[] = [];
  const RIDGES = 15;
  for (let i = 0; i < RIDGES; i++) {
    const angle = (i / RIDGES) * Math.PI * 2 + rng() * 0.28;
    const dist = lerp(960, 1160, rng());
    const g = new THREE.ConeGeometry(1, 1, 7, 2);
    jitterGeometry(g, 0.1, i * 3.3);
    g.translate(0, 0.5, 0);
    g.scale(lerp(260, 460, rng()), lerp(62, 138, rng()), lerp(200, 340, rng()));
    g.rotateY(rng() * Math.PI);
    g.translate(Math.sin(angle) * dist, FLOOR_Y - 14, Math.cos(angle) * dist);
    ridgeGeos.push(g.toNonIndexed());
    g.dispose();
  }
  const ridgeBatch = new Batch();
  for (const g of ridgeGeos) ridgeBatch.add(g, 0, 0, 0);
  const ridgeGeo = ridgeBatch.build();
  const ridgePos = ridgeGeo.getAttribute("position");
  const ridgeColor = new THREE.BufferAttribute(new Float32Array(ridgePos.count * 3), 3);
  ridgeGeo.setAttribute("color", ridgeColor);
  // 면마다: 높이(0..1에 가깝게), 해를 받는 정도, 봉우리별 색 섞임.
  const ridgeFaces = new Float32Array(ridgePos.count);
  {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (let i = 0; i < ridgePos.count; i += 3) {
      a.fromBufferAttribute(ridgePos, i);
      b.fromBufferAttribute(ridgePos, i + 1);
      c.fromBufferAttribute(ridgePos, i + 2);
      const cy = (a.y + b.y + c.y) / 3;
      n.subVectors(b, a).cross(c.sub(a)).normalize();
      ridgeFaces[i] = smoothstep(FLOOR_Y, FLOOR_Y + 105, cy);
      ridgeFaces[i + 1] = lerp(0.95, 1.05, Math.max(0, n.dot(SUN)));
      ridgeFaces[i + 2] = Math.abs(Math.sin(a.x * 0.013 + a.z * 0.007));
    }
  }
  const ridgeMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  objects.push(new THREE.Mesh(ridgeGeo, ridgeMat));
  disposables.push(ridgeGeo, ridgeMat);

  // ---------- 구름 ----------
  const cloudGeo = new THREE.IcosahedronGeometry(1, 0);
  const cloudPos = cloudGeo.getAttribute("position");
  const cloudColor = new THREE.BufferAttribute(new Float32Array(cloudPos.count * 3), 3);
  cloudGeo.setAttribute("color", cloudColor);
  cloudGeo.computeVertexNormals();
  const cloudNormal = cloudGeo.getAttribute("normal");
  const cloudMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const puffs: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[] = [];
  for (let i = 0; i < 9; i++) {
    // 절반은 해가 지는 쪽에 모아 노을이 구름에 걸리게 한다.
    const angle = i < 5 ? Math.atan2(SUN.x, SUN.z) + (rng() - 0.5) * 1.9 : rng() * Math.PI * 2;
    const dist = lerp(560, 900, rng());
    const cx = Math.sin(angle) * dist;
    const cz = Math.cos(angle) * dist;
    const cy = lerp(150, 330, rng());
    const size = lerp(36, 74, rng());
    const count = 3 + Math.floor(rng() * 3);
    for (let q = 0; q < count; q++) {
      puffs.push({
        x: cx + (q - count / 2) * size * 0.9 + (rng() - 0.5) * 12,
        y: cy + (rng() - 0.5) * size * 0.2,
        z: cz + (rng() - 0.5) * size * 0.7,
        sx: size * lerp(0.8, 1.3, rng()),
        sy: size * lerp(0.22, 0.34, rng()),
        sz: size * lerp(0.6, 0.9, rng()),
      });
    }
  }
  const clouds = buildInstanced(cloudGeo, cloudMat, puffs, (p, _i, d) => {
    d.position.set(p.x, p.y, p.z);
    d.scale.set(p.sx, p.sy, p.sz);
  });
  disposables.push(cloudGeo, cloudMat, clouds);

  const paint = (season: Season) => {
    const look = SEASON_LOOK[season];
    floorMat.color.set(look.cityGround);
    riverMat.color.set(look.river);

    tmp.set(look.cityTint);
    for (let i = 0; i < dry.length; i++) {
      color.copy(CITY[Math.floor(dry[i].tone * CITY.length) % CITY.length]).multiply(tmp);
      city.setColorAt(i, color);
    }
    if (city.instanceColor) city.instanceColor.needsUpdate = true;

    const horizon = tmp.set(SEASON_ENV[season].skyHorizon);
    const low = new THREE.Color(look.ridge);
    const high = new THREE.Color(look.ridgeTop);
    for (let i = 0; i < ridgePos.count; i += 3) {
      color.copy(low).lerp(high, ridgeFaces[i + 2] * ridgeFaces[i]);
      // 아주 먼 산이라 꼭대기도 노을빛 안개에 반쯤 묻힌다.
      color.lerpColors(horizon, color, 0.16 + 0.5 * smoothstep(0, 0.75, ridgeFaces[i])).multiplyScalar(ridgeFaces[i + 1]);
      for (let q = 0; q < 3; q++) ridgeColor.setXYZ(i + q, color.r, color.g, color.b);
    }
    ridgeColor.needsUpdate = true;

    // 구름: 아랫면은 노을빛, 윗면은 차분한 색. 해를 보는 면은 조금 더 밝다.
    const top = new THREE.Color(look.cloudTop);
    const under = new THREE.Color(look.cloudUnder);
    for (let i = 0; i < cloudPos.count; i++) {
      const ny = cloudNormal.getY(i);
      const lit = Math.max(0, cloudNormal.getX(i) * SUN.x + cloudNormal.getZ(i) * SUN.z);
      color.copy(top).lerp(under, smoothstep(0.35, -0.6, ny)).multiplyScalar(0.97 + lit * 0.08);
      cloudColor.setXYZ(i, color.r, color.g, color.b);
    }
    cloudColor.needsUpdate = true;
  };

  return { objects, clouds, paint, dispose: () => disposables.forEach((d) => d.dispose()) };
}

export function Backdrop({ world, reducedMotion }: { world: CablecarWorld; reducedMotion: boolean }) {
  const built = useMemo(() => buildBackdrop(world), [world]);
  const cloudGroup = useRef<THREE.Group>(null);
  useSeasonPaint(built.paint);
  useEffect(() => built.dispose, [built]);

  useFrame((_, dt) => {
    // 구름이 아주 천천히 흐른다.
    if (!reducedMotion && cloudGroup.current) cloudGroup.current.rotation.y += dt * 0.003;
  });

  return (
    <group>
      {built.objects.map((object, i) => (
        <primitive key={i} object={object} />
      ))}
      <group ref={cloudGroup}>
        <primitive object={built.clouds} />
      </group>
    </group>
  );
}
