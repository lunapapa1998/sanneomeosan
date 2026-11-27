export type WebGLStatus = "checking" | "ok" | "unsupported";

/**
 * 3D 공간을 그릴 수 있는 환경인지 확인한다.
 * 주소에 ?webgl=off 를 붙이면 대체 화면을 강제로 볼 수 있다(점검용).
 */
export function detectWebGL(): Exclude<WebGLStatus, "checking"> {
  try {
    if (new URLSearchParams(window.location.search).get("webgl") === "off") return "unsupported";
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) return "unsupported";
    // 확인용 컨텍스트는 바로 돌려준다.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return "ok";
  } catch {
    return "unsupported";
  }
}

export function isCoarsePointer(): boolean {
  try {
    return window.matchMedia("(pointer: coarse)").matches;
  } catch {
    return false;
  }
}

export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}
