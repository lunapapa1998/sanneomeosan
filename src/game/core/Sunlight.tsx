"use client";

import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * 18차(디자인 고도화): 햇살이 비쳐 드는 느낌. 모든 공간이 함께 쓴다.
 * - LightShafts: 해 쪽으로 비스듬히 뻗은 옅은 빛줄기. 서로 엇갈린 판 두 장을 겹쳐 그리고, 빛을 더하는 방식(가산 혼합)이라 아무것도 가리지 않는다.
 *   카메라가 빛줄기 안에 들어서면 사라지고, 멀어지면 옅어진다. 부딪히지 않고 그림자도 만들지 않는다.
 * - Motes: 볕 속에 천천히 떠다니는 꽃가루·먼지. 점 몇십 개라 가볍다.
 * 그림 파일이나 모델 없이 셰이더로만 그린다. 움직임 감소 설정이면 깜빡임과 떠다님을 멈춘다(빛은 그대로 보인다).
 */

/** 빛줄기의 숨결과 꽃가루의 떠다님에 쓰는 시계. 모듈에 두고 매 프레임 시각만 옮겨 적는다(React 상태가 아니다). */
const sunlightClock = { value: 0 };

export interface Shaft {
  /** 빛줄기가 땅에 닿는 자리. */
  x: number;
  y: number;
  z: number;
  /** 해 쪽으로 뻗은 길이와 너비. */
  length: number;
  width: number;
}

const SHAFT_VERTEX = /* glsl */ `
varying vec2 vUv;
varying float vDist;
varying float vSeed;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vec4 mv = viewMatrix * world;
  vDist = -mv.z;
  vSeed = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.71;
  gl_Position = projectionMatrix * mv;
}
`;

const SHAFT_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uStrength;
uniform float uTime;
uniform float uNear;
uniform float uNearSpan;
uniform float uFar;
varying vec2 vUv;
varying float vDist;
varying float vSeed;
void main() {
  // 가운데가 밝고 가장자리로 갈수록 사라진다. 땅 가까이와 하늘 쪽 끝도 부드럽게 사라진다.
  float across = pow(1.0 - abs(vUv.x * 2.0 - 1.0), 1.8);
  float along = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.5, 1.0, vUv.y));
  float breathe = 0.8 + 0.2 * sin(uTime * 0.45 + vSeed);
  float nearFade = smoothstep(uNear, uNear + uNearSpan, vDist);
  float farFade = 1.0 - smoothstep(uFar * 0.6, uFar, vDist);
  float a = across * along * breathe * nearFade * farFade * uStrength;
  gl_FragColor = vec4(uColor, a);
  #include <colorspace_fragment>
}
`;

export function LightShafts({
  shafts,
  sunDirection,
  color = "#FFF0C4",
  strength = 0.14,
  near = 2.5,
  nearSpan = 4,
  far = 80,
  still = false,
}: {
  shafts: readonly Shaft[];
  sunDirection: readonly [number, number, number];
  color?: string;
  strength?: number;
  /** 카메라가 이 거리보다 가까우면 사라진다. */
  near?: number;
  /** near 에서부터 이 거리만큼 멀어지는 동안 서서히 나타난다(낮은 구도에서 빛줄기가 화면을 덮지 않게 넉넉히). */
  nearSpan?: number;
  /** 이 거리 너머에서는 사라진다. */
  far?: number;
  still?: boolean;
}) {
  const mesh = useMemo(() => {
    // 판 두 장: 아래 끝(땅)이 원점, 위 끝이 +Y. 두 번째 판은 긴 축을 따라 직각으로 돌려 엇갈리게 한다.
    const a = new THREE.PlaneGeometry(1, 1, 1, 1);
    a.translate(0, 0.5, 0);
    const b = a.clone();
    b.rotateY(Math.PI / 2);
    const geometry = mergeGeometries([a, b]);
    a.dispose();
    b.dispose();
    const material = new THREE.ShaderMaterial({
      vertexShader: SHAFT_VERTEX,
      fragmentShader: SHAFT_FRAGMENT,
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uStrength: { value: strength },
        uTime: sunlightClock,
        uNear: { value: near },
        uNearSpan: { value: nearSpan },
        uFar: { value: far },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });
    const instanced = new THREE.InstancedMesh(geometry, material, Math.max(shafts.length, 1));
    instanced.count = shafts.length;
    const up = new THREE.Vector3(0, 1, 0);
    const sun = new THREE.Vector3(...sunDirection).normalize();
    const toSun = new THREE.Quaternion().setFromUnitVectors(up, sun);
    const spin = new THREE.Quaternion();
    const q = new THREE.Quaternion();
    const m = new THREE.Matrix4();
    shafts.forEach((s, i) => {
      // 빛줄기마다 긴 축을 따라 조금씩 돌려, 엇갈린 판이 같은 모양으로 늘어서지 않게 한다.
      spin.setFromAxisAngle(up, (i * 1.7) % Math.PI);
      q.copy(toSun).multiply(spin);
      m.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(s.width, s.length, s.width));
      instanced.setMatrixAt(i, m);
    });
    instanced.instanceMatrix.needsUpdate = true;
    instanced.frustumCulled = false;
    instanced.renderOrder = 5;
    return instanced;
  }, [shafts, sunDirection, color, strength, near, nearSpan, far]);

  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    },
    [mesh],
  );

  useFrame(({ clock }) => {
    if (!still) sunlightClock.value = clock.elapsedTime;
  });

  return <primitive object={mesh} />;
}

const MOTE_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uScale;
attribute float aSeed;
varying float vAlpha;
void main() {
  vec3 p = position;
  float t = uTime * 0.22 + aSeed * 6.2831;
  p.x += sin(t * 0.9 + aSeed * 3.0) * 0.55;
  p.y += sin(t * 0.63) * 0.45;
  p.z += cos(t * 0.77 + aSeed * 5.0) * 0.55;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float dist = -mv.z;
  gl_PointSize = uScale * (0.7 + aSeed * 0.8) / max(dist, 0.5);
  vAlpha = (0.55 + 0.45 * sin(t * 1.7 + aSeed * 9.0)) * smoothstep(1.2, 3.5, dist) * (1.0 - smoothstep(28.0, 46.0, dist));
  gl_Position = projectionMatrix * mv;
}
`;

const MOTE_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vAlpha;
void main() {
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.05, r) * vAlpha * uOpacity;
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor, a);
  #include <colorspace_fragment>
}
`;

export function Motes({
  areas,
  perArea = 14,
  color = "#FFF4CF",
  opacity = 0.85,
  size = 30,
  still = false,
}: {
  /** 떠다닐 자리(가운데)와 그 범위(반지름, 높이). */
  areas: readonly { x: number; y: number; z: number; radius: number; height: number }[];
  perArea?: number;
  color?: string;
  opacity?: number;
  /** 점의 크기(화면 화소, 1m 앞 기준). */
  size?: number;
  still?: boolean;
}) {
  const dpr = useThree((s) => s.viewport.dpr);
  const points = useMemo(() => {
    // 자리가 늘 같도록 정해진 순서의 난수를 쓴다(새로 고쳐도 같은 곳에 떠 있다).
    let seed = 20261130;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    const positions: number[] = [];
    const seeds: number[] = [];
    for (const area of areas) {
      for (let i = 0; i < perArea; i++) {
        const r = Math.sqrt(rand()) * area.radius;
        const angle = rand() * Math.PI * 2;
        positions.push(area.x + Math.cos(angle) * r, area.y + 0.3 + rand() * area.height, area.z + Math.sin(angle) * r);
        seeds.push(rand());
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("aSeed", new THREE.Float32BufferAttribute(seeds, 1));
    const material = new THREE.ShaderMaterial({
      vertexShader: MOTE_VERTEX,
      fragmentShader: MOTE_FRAGMENT,
      uniforms: {
        uTime: sunlightClock,
        // 점의 크기는 화면의 화소 밀도에 맞춘다(밀도가 바뀌면 새로 만든다).
        uScale: { value: size * dpr },
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: opacity },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const object = new THREE.Points(geometry, material);
    object.frustumCulled = false;
    object.renderOrder = 6;
    return object;
  }, [areas, perArea, color, opacity, size, dpr]);

  useEffect(
    () => () => {
      points.geometry.dispose();
      (points.material as THREE.Material).dispose();
    },
    [points],
  );

  useFrame(({ clock }) => {
    if (!still) sunlightClock.value = clock.elapsedTime;
  });

  return <primitive object={points} />;
}
