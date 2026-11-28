"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { PHOTO } from "./world";

/**
 * 난간 너머의 원경: 실제 서울의 밤.
 * 기획자(서울路 로컬 에디터)가 남산에서 직접 찍은 사진 한 장을 먼 곳에 평평하게 세운다.
 * - 비율과 색을 그대로 둔다(늘이거나 둥글게 말지 않고, 색 보정과 화면 톤 매핑도 거치지 않는다).
 * - 360도 사진이 아니므로 좌우 끝과 위쪽은 밤하늘로 서서히 스며들게만 한다.
 * - 사진 아래로는 사진의 가장 어두운 색을 이어 붙여, 비탈 너머가 비어 보이지 않게 한다.
 * 사진을 읽지 못하면 아무것도 그리지 않는다(다른 그림으로 대신하지 않는다).
 */

/** 사진 아래에 이어 붙이는 어두운 면의 높이(사진 높이에 대한 비율). */
const SKIRT = 0.6;

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uReady;
  uniform float uSkirt;
  varying vec2 vUv;
  void main() {
    // 면의 아래 uSkirt 만큼은 이어 붙인 어두운 면이고, 그 위가 사진이다.
    float v = vUv.y * (1.0 + uSkirt) - uSkirt;
    vec3 photo = texture2D(uMap, vec2(vUv.x, clamp(v, 0.002, 0.998))).rgb;
    vec3 ground = vec3(0.0012, 0.0008, 0.0018);
    vec3 color = mix(ground, photo, smoothstep(-0.01, 0.07, v));
    float side = smoothstep(0.0, 0.1, vUv.x) * smoothstep(0.0, 0.1, 1.0 - vUv.x);
    float top = smoothstep(0.0, 0.2, 1.0 - v);
    gl_FragColor = vec4(color, side * top * uReady);
    #include <colorspace_fragment>
  }
`;

export function Backdrop() {
  const { mesh, uniforms } = useMemo(() => {
    const uniforms = { uMap: { value: null as THREE.Texture | null }, uReady: { value: 0 }, uSkirt: { value: SKIRT } };
    const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, fog: false });
    const height = PHOTO.height * (1 + SKIRT);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(PHOTO.width, height), material);
    // 광장을 마주 보게 돌려 세운다. 사진의 지평선이 눈높이에 오도록 높이를 맞춘다.
    mesh.position.set(PHOTO.x, PHOTO.bottom - PHOTO.height * SKIRT + height / 2, PHOTO.z);
    mesh.rotation.y = Math.PI;
    mesh.frustumCulled = false;
    return { mesh, uniforms };
  }, []);

  useEffect(() => {
    let alive = true;
    let loaded: THREE.Texture | null = null;
    new THREE.TextureLoader().load(PHOTO.src, (texture) => {
      if (!alive) {
        texture.dispose();
        return;
      }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.generateMipmaps = false;
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      loaded = texture;
      uniforms.uMap.value = texture;
      uniforms.uReady.value = 1;
    });
    return () => {
      alive = false;
      loaded?.dispose();
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    };
  }, [mesh, uniforms]);

  return <primitive object={mesh} />;
}
