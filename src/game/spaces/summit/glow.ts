import * as THREE from "three";
import { bakeFaceColors } from "@/game/core/instancing";

/**
 * 밤 풍경의 불빛을 그리는 도구.
 * 도시의 불빛, 별, 가로등의 빛무리는 모두 3D 위치를 가진 작은 빛점(Points)이다.
 * 점 하나가 꼭짓점 하나라서 수천 개를 그려도 가볍다.
 */

/** 반짝임에 쓰는 시계. 장면에서 매 프레임 한 번만 값을 넣는다(움직임 줄이기 설정이면 멈춰 둔다). */
export const nightClock = { value: 0 };
/** 화면 세로 절반의 실제 픽셀 수. 점 크기를 세계 단위로 맞추는 데 쓴다. */
export const pointScale = { value: 450 };
/** 아주 먼 점도 이 크기 밑으로는 작아지지 않는다(깜빡거림 방지). */
export const pointFloor = { value: 1.6 };

export interface LightPoint {
  x: number;
  y: number;
  z: number;
  /** 세계 단위의 지름. */
  size: number;
  color: THREE.Color;
  /** 밝기 0..1. */
  power?: number;
}

const VERTEX = /* glsl */ `
attribute float aSize;
attribute float aPhase;
uniform float uTime;
uniform float uPx;
uniform float uFloor;
uniform float uTwinkle;
varying vec3 vColor;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float px = aSize * projectionMatrix[1][1] * uPx / max(0.5, -mv.z);
  // 한 점보다 작아질 만큼 멀면 크기 대신 밝기를 줄인다.
  float fade = clamp(px / uFloor, 0.3, 1.0);
  float wave = sin(uTime * (0.7 + fract(aPhase * 7.31) * 1.9) + aPhase * 6.2831);
  vColor = color * fade * (1.0 - uTwinkle * (0.5 + 0.5 * wave));
  gl_PointSize = max(px, uFloor);
}
`;

const FRAGMENT = /* glsl */ `
uniform float uSoft;
varying vec3 vColor;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, uSoft, d);
  gl_FragColor = vec4(vColor * a, 1.0);
  #include <colorspace_fragment>
}
`;

/**
 * 빛점 묶음을 만든다.
 * twinkle: 반짝이는 정도(0이면 고정), soft: 0에 가까울수록 가장자리가 부드럽게 번진다(빛무리용).
 */
export function buildLightPoints(
  list: readonly LightPoint[],
  options: { twinkle?: number; soft?: number; seed?: number } = {},
): THREE.Points {
  const n = list.length;
  const position = new Float32Array(n * 3);
  const color = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const phase = new Float32Array(n);
  let s = (options.seed ?? 1) * 0.618;
  for (let i = 0; i < n; i++) {
    const p = list[i];
    position[i * 3] = p.x;
    position[i * 3 + 1] = p.y;
    position[i * 3 + 2] = p.z;
    const k = p.power ?? 1;
    color[i * 3] = p.color.r * k;
    color[i * 3 + 1] = p.color.g * k;
    color[i * 3 + 2] = p.color.b * k;
    size[i] = p.size;
    s = (s * 1.3247 + 0.7548) % 1;
    phase[i] = s;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  geometry.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  geometry.computeBoundingSphere();
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uTime: nightClock,
      uPx: pointScale,
      uFloor: pointFloor,
      uTwinkle: { value: options.twinkle ?? 0 },
      uSoft: { value: options.soft ?? 0.35 },
    },
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const points = new THREE.Points(geometry, material);
  // 불빛은 다른 반투명한 것들(빛 웅덩이 등)보다 나중에 그린다.
  points.renderOrder = 5;
  return points;
}

/**
 * 조명 계산 없이 색을 미리 칠해 두는 조각을 만든다(타워, 도시의 윤곽).
 * 밤에는 장면의 빛이 약해서, 멀리 있는 것의 색을 직접 정해 주어야 윤곽이 또렷하다.
 */
export function bakedPiece(
  geometry: THREE.BufferGeometry,
  pick: (center: THREE.Vector3, normal: THREE.Vector3, out: THREE.Color) => void,
): THREE.BufferGeometry {
  const baked = bakeFaceColors(geometry, pick);
  // 합칠 때 속성 구성이 같아야 하므로 쓰지 않는 것은 지운다.
  baked.deleteAttribute("uv");
  baked.deleteAttribute("normal");
  return baked;
}

export function disposeObject(object: THREE.Object3D): void {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(material)) material.forEach((m) => m.dispose());
    else material?.dispose();
    if ((child as THREE.InstancedMesh).isInstancedMesh) (child as THREE.InstancedMesh).dispose();
  });
}
