import * as THREE from "three";

/**
 * 캐릭터의 위치(세계 좌표). 장면이 매 프레임 한 번 갱신한다.
 * 재질마다 따로 두지 않고 하나를 함께 쓴다.
 */
export const focusPoint = { value: new THREE.Vector3() };

/**
 * 실내에서는 3인칭 카메라와 캐릭터 사이에 키 큰 책장이 끼어드는 일이 잦다.
 * 카메라를 튕겨 내는 대신, 캐릭터를 가리는 부분에만 점점이 구멍을 내서 안이 들여다보이게 한다.
 * - 카메라보다 캐릭터에 가까운 조각은 건드리지 않는다(캐릭터 뒤의 책장은 그대로 보인다).
 * - 카메라에 바짝 붙은 조각도 흐려서, 카메라가 책장 속에 들어가도 화면이 막히지 않는다.
 * 둘레길의 나뭇잎(enhanceFoliage)과 같은 점묘 방식이라 화면의 결이 같다.
 */
export function seeThrough(material: THREE.Material, options: { near?: number; far?: number; hole?: number } = {}): void {
  const near = (options.near ?? 1.1).toFixed(2);
  const far = (options.far ?? 2.6).toFixed(2);
  const hole = options.hole ?? 0.17;
  const inner = hole.toFixed(3);
  const outer = (hole * 1.7).toFixed(3);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFocus = focusPoint;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uFocus;")
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
  {
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float fragDist = length(vViewPosition);
    float keep = smoothstep(${near}, ${far}, fragDist);
    vec3 focus = (viewMatrix * vec4(uFocus, 1.0)).xyz;
    if (focus.z < -0.5 && fragDist < length(focus) - 0.45) {
      vec2 fragDir = -vViewPosition.xy / max(vViewPosition.z, 0.001);
      vec2 focusDir = focus.xy / -focus.z;
      keep = min(keep, smoothstep(${inner}, ${outer}, distance(fragDir, focusDir)));
    }
    if (keep < grain) discard;
  }`,
      );
  };
  material.customProgramCacheKey = () => `library-see-through:${near}:${far}:${inner}`;
}
