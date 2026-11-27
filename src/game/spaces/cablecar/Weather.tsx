"use client";

import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mulberry32 } from "@/game/core/math";
import { useSeasonPaint } from "./build";
import { SEASON_LOOK, type Season } from "./seasons";

/**
 * 계절마다 공중에 날리는 것: 봄의 꽃잎, 가을의 낙엽, 겨울의 눈. 여름에는 없다.
 * 점 1000개를 한 번에 그리고, 위치는 셰이더가 계산한다(매 프레임 자바스크립트로 옮기지 않는다).
 * 카메라를 둘러싼 상자 안에서 되풀이되므로, 케이블카를 타고 가도 언제나 주변에 날린다.
 */

const MAX = 1000;
const BOX: [number, number, number] = [56, 34, 56];

const VERTEX = /* glsl */ `
uniform float uTime;
uniform vec3 uBox;
uniform float uFall;
uniform float uDrift;
uniform float uSize;
uniform float uPixels;
uniform vec3 uColorA;
uniform vec3 uColorB;
attribute vec3 aSeed;
varying vec3 vColor;
void main() {
  vec3 p = position;
  p.y -= uTime * uFall * (0.65 + aSeed.x * 0.7);
  p.x += sin(uTime * (0.35 + aSeed.y * 0.5) + aSeed.z * 6.283) * uDrift;
  p.z += cos(uTime * (0.3 + aSeed.z * 0.5) + aSeed.x * 6.283) * uDrift;
  p = mod(p - cameraPosition, uBox) - 0.5 * uBox + cameraPosition;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float size = uSize * (0.7 + aSeed.y * 0.6) * uPixels * projectionMatrix[1][1] / max(0.6, -mv.z);
  gl_PointSize = clamp(size, 1.5, 14.0);
  vColor = mix(uColorA, uColorB, aSeed.z);
}
`;

const FRAGMENT = /* glsl */ `
uniform float uRound;
varying vec3 vColor;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  // 꽃잎과 낙엽은 마름모, 눈은 동그라미.
  float d = mix(abs(c.x) + abs(c.y), length(c), uRound);
  if (d > 0.5) discard;
  gl_FragColor = vec4(vColor, 1.0);
  #include <colorspace_fragment>
}
`;

function buildWeather(calm: boolean) {
  const rng = mulberry32(808);
  const positions = new Float32Array(MAX * 3);
  const seeds = new Float32Array(MAX * 3);
  for (let i = 0; i < MAX; i++) {
    positions[i * 3] = rng() * BOX[0];
    positions[i * 3 + 1] = rng() * BOX[1];
    positions[i * 3 + 2] = rng() * BOX[2];
    seeds[i * 3] = rng();
    seeds[i * 3 + 1] = rng();
    seeds[i * 3 + 2] = rng();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 3));
  const uniforms = {
    uTime: { value: 0 },
    uBox: { value: new THREE.Vector3(...BOX) },
    uFall: { value: 1 },
    uDrift: { value: 1 },
    uSize: { value: 0.1 },
    uPixels: { value: 400 },
    uColorA: { value: new THREE.Color("#ffffff") },
    uColorB: { value: new THREE.Color("#ffffff") },
    uRound: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms });
  const points = new THREE.Points(geometry, material);
  // 위치를 셰이더가 옮기므로 화면 밖 판정을 하지 않는다.
  points.frustumCulled = false;
  points.visible = false;

  const paint = (season: Season) => {
    const p = SEASON_LOOK[season].particles;
    points.visible = p !== null;
    if (!p) return;
    // 움직임을 줄여 달라고 한 기기에서는 수를 절반으로 줄인다.
    geometry.setDrawRange(0, Math.min(MAX, Math.round(p.count * (calm ? 0.5 : 1))));
    uniforms.uFall.value = p.fall;
    uniforms.uDrift.value = p.drift;
    uniforms.uSize.value = p.size;
    uniforms.uColorA.value.set(p.colorA);
    uniforms.uColorB.value.set(p.colorB);
    uniforms.uRound.value = p.round;
  };
  const tick = (dt: number, pixels: number) => {
    // 같은 기기에서는 떨어지는 속도도 늦춘다.
    uniforms.uTime.value += dt * (calm ? 0.3 : 1);
    uniforms.uPixels.value = pixels;
  };
  const dispose = () => {
    geometry.dispose();
    material.dispose();
  };
  return { points, paint, tick, dispose };
}

export function Weather({ reducedMotion }: { reducedMotion: boolean }) {
  const built = useMemo(() => buildWeather(reducedMotion), [reducedMotion]);
  useSeasonPaint(built.paint);
  useEffect(() => built.dispose, [built]);

  useFrame((state, dt) => {
    built.tick(Math.min(dt, 0.05), state.gl.domElement.height * 0.5);
  });

  return <primitive object={built.points} />;
}
