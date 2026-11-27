/**
 * 키보드·조이스틱·드래그 입력이 모이는 곳.
 * 매 프레임 읽는 값이라 React 상태가 아닌 평범한 객체로 둔다.
 */
export const input = {
  keys: new Set<string>(),
  /** 가상 조이스틱. 오른쪽 +x, 앞쪽 +y, 크기 0..1. */
  joyX: 0,
  joyY: 0,
  /** 아직 카메라에 반영되지 않은 드래그 양(픽셀). */
  lookDX: 0,
  lookDY: 0,
  /** 아직 반영되지 않은 확대·축소 양. */
  zoom: 0,
  /** 마지막으로 직접 시점을 돌린 시각(초). */
  lastLookAt: -100,
};

const MOVE_KEYS = {
  forward: ["KeyW", "ArrowUp"],
  back: ["KeyS", "ArrowDown"],
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
};

function held(codes: string[]): boolean {
  for (const c of codes) if (input.keys.has(c)) return true;
  return false;
}

/** 키보드와 조이스틱을 합친 이동 의도. 크기는 1을 넘지 않는다. */
export function readMove(out: { x: number; y: number }): { x: number; y: number } {
  let x = input.joyX + (held(MOVE_KEYS.right) ? 1 : 0) - (held(MOVE_KEYS.left) ? 1 : 0);
  let y = input.joyY + (held(MOVE_KEYS.forward) ? 1 : 0) - (held(MOVE_KEYS.back) ? 1 : 0);
  const len = Math.hypot(x, y);
  if (len > 1) {
    x /= len;
    y /= len;
  }
  out.x = x;
  out.y = y;
  return out;
}

export function isRunning(): boolean {
  return input.keys.has("ShiftLeft") || input.keys.has("ShiftRight");
}

export function resetInput(): void {
  input.keys.clear();
  input.joyX = 0;
  input.joyY = 0;
  input.lookDX = 0;
  input.lookDY = 0;
  input.zoom = 0;
}
