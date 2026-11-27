"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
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
varying vec3 vDir;
void main() {
  vec3 dir = normalize(vDir);
  float h = dir.y;
  vec3 c = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
  c = mix(c, uTop, smoothstep(0.16, 0.8, h));
  float s = max(dot(dir, uSunDir), 0.0);
  c += uSun * (pow(s, 260.0) * 0.85 + pow(s, 10.0) * 0.2);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}
`;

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
        },
      }),
    [preset, sunDir],
  );

  useFrame(({ camera }) => {
    mesh.current?.position.copy(camera.position);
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
      >
        <orthographicCamera attach="shadow-camera" args={[-e, e, e, -e, 1, 420]} />
      </directionalLight>
    </>
  );
}
