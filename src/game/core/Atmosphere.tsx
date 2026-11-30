"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { prefersReducedMotion } from "@/lib/webgl";
import type { EnvironmentPreset } from "./types";

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
}
`;

const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform float uCloud;
uniform vec3 uCloudColor;
uniform float uTime;
varying vec3 vDir;

// 18차: 하늘에 천천히 흐르는 구름. 값 잡음을 네 겹 겹쳐 둥글고 부드러운 덩어리를 만든다(그림 파일 없음).
float skyHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float skyNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = skyHash(i);
  float b = skyHash(i + vec2(1.0, 0.0));
  float c = skyHash(i + vec2(0.0, 1.0));
  float d = skyHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float skyFbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * skyNoise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 dir = normalize(vDir);
  float h = dir.y;
  vec3 c = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
  c = mix(c, uTop, smoothstep(0.16, 0.8, h));
  float s = max(dot(dir, uSunDir), 0.0);
  if (uCloud > 0.0 && h > 0.0) {
    // 하늘을 높이 걸린 평면으로 보고 그 위에 구름을 그린다. 지평선 가까이에서는 옅게 사라진다.
    vec2 uv = dir.xz / (h + 0.16) * 0.55 + vec2(uTime * 0.006, uTime * 0.0022);
    float n = skyFbm(uv);
    float cover = smoothstep(1.0 - uCloud * 0.62, 1.12 - uCloud * 0.5, n);
    float fade = smoothstep(0.015, 0.2, h);
    // 아래쪽은 살짝 어둡고, 해 쪽은 밝게 비친다.
    float lit = smoothstep(0.42, 0.95, skyFbm(uv + vec2(0.03, 0.05)));
    vec3 cloud = mix(uCloudColor * 0.84 + uHorizon * 0.08, uCloudColor, lit);
    cloud += uSun * pow(s, 6.0) * 0.18;
    c = mix(c, cloud, cover * fade * 0.92);
  }
  c += uSun * (pow(s, 260.0) * 0.85 + pow(s, 10.0) * 0.2);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}
`;

/**
 * 구름이 흐르는 시계(18차). 하늘은 한 번에 하나뿐이라 모듈에 둔다(React 상태가 아니다. 나무의 흔들림 시계와 같은 방식).
 * 처음부터 같은 모양으로 시작하지 않도록 조금 앞에서 시작한다.
 */
const skyClock = { value: 37 };

function SkyDome({ preset, sunDir }: { preset: EnvironmentPreset; sunDir: THREE.Vector3 }) {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        fog: false,
        uniforms: {
          uTop: { value: new THREE.Color(preset.skyTop) },
          uMid: { value: new THREE.Color(preset.skyMid) },
          uHorizon: { value: new THREE.Color(preset.skyHorizon) },
          uSun: { value: new THREE.Color(preset.sunColor) },
          uSunDir: { value: sunDir },
          uCloud: { value: preset.clouds ?? 0 },
          uCloudColor: { value: new THREE.Color(preset.cloudColor ?? "#FFFFFF") },
          uTime: skyClock,
        },
      }),
    [preset, sunDir],
  );
  // 움직임 감소 설정이면 구름이 흐르지 않는다(멈춘 구름은 그대로 보인다).
  const still = useMemo(() => prefersReducedMotion(), []);

  useFrame(({ camera, clock }) => {
    mesh.current?.position.copy(camera.position);
    if (!still) skyClock.value = 37 + clock.elapsedTime;
  });

  return (
    <mesh ref={mesh} material={material} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[500, 24, 12]} />
    </mesh>
  );
}

/** 공간의 시간대에 맞는 하늘·안개·빛. */
export function Atmosphere({ preset, shadowSize }: { preset: EnvironmentPreset; shadowSize: number }) {
  const sunDir = useMemo(() => new THREE.Vector3(...preset.sunDirection).normalize(), [preset]);
  const sunPosition = useMemo(() => sunDir.clone().multiplyScalar(170), [sunDir]);
  const e = preset.shadowExtent;

  return (
    <>
      <color attach="background" args={[preset.skyHorizon]} />
      <fog attach="fog" args={[preset.fogColor, preset.fogNear, preset.fogFar]} />
      <SkyDome preset={preset} sunDir={sunDir} />
      <hemisphereLight args={[preset.hemiSky, preset.hemiGround, preset.hemiIntensity]} />
      <directionalLight
        key={shadowSize}
        position={sunPosition}
        color={preset.sunColor}
        intensity={preset.sunIntensity}
        castShadow={shadowSize > 0}
        shadow-mapSize={[shadowSize || 512, shadowSize || 512]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.06}
        // 18차: 그림자 가장자리를 부드럽게, 그림자 속도 조금 밝게(공간마다 정한다. 없으면 예전 그대로).
        shadow-radius={preset.shadowSoftness ?? 1}
        shadow-intensity={preset.shadowStrength ?? 1}
      >
        <orthographicCamera attach="shadow-camera" args={[-e, e, e, -e, 1, 420]} />
      </directionalLight>
    </>
  );
}
