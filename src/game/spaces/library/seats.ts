/**
 * 남산도서관의 모든 의자(17차 지시 10-2). 창가의 긴 책상 의자 열 개와 열람 책상 넷의 의자 스물네 개.
 * 의자의 자리와 모양은 16차까지와 같다(배치와 디자인을 바꾸지 않았다). 의자마다 고유한 이름을 붙인다.
 * 16차까지 앉을 수 있던 창가 세 자리는 예전 이름을 그대로 쓴다(window-seat, window-seat-west, window-seat-east).
 *
 * 이 파일은 3D 모델을 만들지 않고 이름만 정한다. 아래 메뉴(quick.ts)와 공간(world.ts)이 함께 쓴다.
 */

/** 창의 칸 수와, 열람 책상의 수·한쪽의 의자 수(world.ts 의 GLAZING.bays, TABLES 와 같은 값). */
export const BAYS = 5;
export const TABLE_COUNT = 4;
export const CHAIRS_PER_SIDE = 3;

/** 창가 의자의 이름. side 는 -1(칸의 왼쪽), 1(오른쪽). */
export function windowSeatId(bay: number, side: -1 | 1): string {
  if (bay === 2 && side === 1) return "window-seat";
  if (bay === 0 && side === 1) return "window-seat-west";
  if (bay === 4 && side === -1) return "window-seat-east";
  return `window-seat-${bay}-${side < 0 ? "l" : "r"}`;
}

/** 열람 책상 의자의 이름. row 는 책상의 앞(n, +z 쪽)·뒤(s, -z 쪽), k 는 0..2. */
export function tableSeatId(table: number, row: "n" | "s", k: number): string {
  return `table-${table}-${row}-${k}`;
}

export const WINDOW_SEAT_IDS: string[] = Array.from({ length: BAYS }, (_, bay) => [windowSeatId(bay, -1), windowSeatId(bay, 1)]).flat();
export const TABLE_SEAT_IDS: string[] = Array.from({ length: TABLE_COUNT }, (_, t) =>
  (["n", "s"] as const).flatMap((row) => Array.from({ length: CHAIRS_PER_SIDE }, (_, k) => tableSeatId(t, row, k))),
).flat();
/** 도서관의 모든 의자(34개). */
export const LIBRARY_SEAT_IDS: string[] = [...WINDOW_SEAT_IDS, ...TABLE_SEAT_IDS];

/** 분을 두 자리로(08분). 한 시간이 넘으면 "1시간 05분". */
function span(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60000));
  if (m >= 60) return `${Math.floor(m / 60)}시간 ${String(m % 60).padStart(2, "0")}분`;
  return `${String(m).padStart(2, "0")}분`;
}

/** 17차(지시 10-3): 머리 위에 띄울 글. 앉아 있지 않으면 null. 화면(SeatNotes)과 점검이 함께 쓴다. */
export function seatNoteLines(now: number, seatedAt: number | null, focusAt: number | null, breakAt: number | null): string[] | null {
  if (!seatedAt) return null;
  const lines = [`착석 ${span(now - seatedAt)}`];
  if (focusAt) lines.push(breakAt ? "잠시 쉬는 중" : `몰입 ${span(now - focusAt)}`);
  return lines;
}
