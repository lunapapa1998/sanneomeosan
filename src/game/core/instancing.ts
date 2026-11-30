import * as THREE from "three";

/** 같은 모양을 여러 번 그릴 때 쓰는 인스턴스 메시를 만든다. 모든 공간이 함께 쓴다. */
export function buildInstanced<T>(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  items: readonly T[],
  place: (item: T, index: number, dummy: THREE.Object3D, color: THREE.Color) => void,
  options: { castShadow?: boolean; receiveShadow?: boolean } = {},
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(items.length, 1));
  mesh.count = items.length;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < items.length; i++) {
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    color.set("#ffffff");
    place(items[i], i, dummy, color);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = options.castShadow ?? false;
  mesh.receiveShadow = options.receiveShadow ?? false;
  mesh.computeBoundingSphere();
  return mesh;
}

/**
 * 비쳐 보이는 거리의 배율. 평소 1이고, 누워서 하늘을 보는 것처럼 카메라가 고정된 구도에서는
 * 0에 가깝게 내려 나무가 점무늬 없이 온전히 보이게 한다(FollowCamera가 조절).
 */
export const foliageFade = { value: 1 };

/**
 * 길가에 선 판(안내판, 게시대)이 카메라 바로 앞을 가릴 때 비쳐 보이게 한다.
 * 3인칭 카메라는 사물을 피하지 않으므로, 맞은편의 판을 바라보면 등 뒤의 판이 화면을 덮는다. 그때만 사라지고 조금 떨어지면 그대로 보인다.
 * 사물을 처음 그리기 전에(useLayoutEffect) 한 번 부른다.
 */
export function fadeNearCamera(root: THREE.Object3D, near = 2, far = 3.4): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      enhanceFoliage(material, { fadeNear: near, fadeFar: far });
      material.needsUpdate = true;
    }
  });
}

/** 흔들림에 쓰는 시계. 장면에서 매 프레임 한 번만 더해 준다. */
export const swayClock = { value: 0 };

/**
 * 나무·덤불 재질에 두 가지를 더한다.
 * - sway: 바람에 살짝 흔들리는 움직임
 * - fade: 카메라에 아주 가까워지면 점점이 비쳐 보이게 해서, 나뭇잎이 화면을 가리지 않게 한다
 *   (3인칭 카메라가 나무 속으로 들어가는 문제의 해법. 카메라를 튕겨 내지 않아 움직임이 부드럽다.)
 */
export function enhanceFoliage(
  material: THREE.Material,
  options: {
    sway?: number;
    fade?: boolean;
    fadeNear?: number;
    fadeFar?: number;
    /**
     * 18차(디자인 고도화): 잎 덩어리 하나하나에 위아래 명암을 더한다. 아랫면은 그늘지고 윗면은 볕을 받아,
     * 각진 로우폴리를 그대로 두면서도 덩어리가 둥글고 풍성해 보인다. 모양의 높이(원래 좌표 y)가 from 이면 bottom 배, to 이면 top 배.
     */
    shade?: { bottom: number; top: number; from: number; to: number };
  },
): void {
  const sway = options.sway ?? 0;
  const fade = options.fade ?? true;
  const near = (options.fadeNear ?? 2.2).toFixed(2);
  const far = (options.fadeFar ?? 5.6).toFixed(2);
  const s = sway.toFixed(4);
  const s2 = (sway * 0.7).toFixed(4);
  const shade = options.shade;
  const shadeKey = shade ? `${shade.bottom}-${shade.top}-${shade.from}-${shade.to}` : "none";
  material.onBeforeCompile = (shader) => {
    if (shade) {
      const f = (n: number) => n.toFixed(3);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying float vShadeY;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n  vShadeY = position.y;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vShadeY;")
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
  diffuseColor.rgb *= mix(${f(shade.bottom)}, ${f(shade.top)}, smoothstep(${f(shade.from)}, ${f(shade.to)}, vShadeY));`,
        );
    }
    if (sway > 0) {
      shader.uniforms.uSwayTime = swayClock;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uSwayTime;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
#ifdef USE_INSTANCING
  float swayPhase = uSwayTime * 1.1 + instanceMatrix[3][0] * 0.31 + instanceMatrix[3][2] * 0.23;
  transformed.x += sin(swayPhase) * ${s} * (0.5 + position.y);
  transformed.z += cos(swayPhase * 0.83) * ${s2} * (0.5 + position.y);
#endif`,
        );
    }
    if (fade) {
      shader.uniforms.uFoliageFade = foliageFade;
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uFoliageFade;").replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
  {
    float nearFade = smoothstep(${near} * uFoliageFade, ${far} * uFoliageFade + 0.001, length(vViewPosition));
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (nearFade < grain) discard;
  }`,
      );
    }
  };
  // 옵션이 다른 재질끼리 셰이더가 섞이지 않게 구분한다.
  material.customProgramCacheKey = () => `foliage:${s}:${fade ? `${near}-${far}` : "solid"}:${shadeKey}`;
}

/**
 * 멀리 있는 배경용: 조명 계산 없이 면마다 밝기를 미리 칠해 둔다.
 * 안개에 잠긴 듯한 옅은 색을 정확히 유지하기 위한 방법.
 */
export function bakeFaceColors(
  source: THREE.BufferGeometry,
  pick: (center: THREE.Vector3, normal: THREE.Vector3, out: THREE.Color) => void,
): THREE.BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source;
  const pos = geometry.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  const center = new THREE.Vector3();
  const color = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    center.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    n.subVectors(b, a).cross(c.sub(a)).normalize();
    pick(center, n, color);
    for (let q = 0; q < 3; q++) {
      colors[(i + q) * 3] = color.r;
      colors[(i + q) * 3 + 1] = color.g;
      colors[(i + q) * 3 + 2] = color.b;
    }
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}
