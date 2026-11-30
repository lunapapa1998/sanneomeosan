import { clamp, mulberry32 } from "@/game/core/math";
import type { ActivityInteractable, CircleCollider, Interactable, SpaceRuntime, XZ } from "@/game/core/types";
import { LIBRARY_TEXT as T } from "./content";
import { tableSeatId, windowSeatId } from "./seats";

/**
 * 남산도서관 열람실의 배치를 계산한다. 모델 파일 없이 상자와 숫자만으로 만든다.
 * 방위: 창은 북쪽(-z) 벽 전체, 들어오는 문은 남쪽(+z) 벽. 동쪽 = +x.
 * 이 파일은 three.js 없이 숫자만 다루므로 "글로 둘러보기"에서도 가볍게 불러올 수 있다.
 */

/** 방 크기(절반 길이). 3인칭 카메라에 벽 충돌이 없어서 넉넉하게 잡았다. */
export const ROOM = { halfW: 13, halfD: 9, height: 7.6 } as const;
/** 창의 치수. 가로대(transom)는 앉은 눈높이에서 풍경을 가르지 않도록 높이 올렸다. */
export const GLAZING = { sill: 0.5, head: 6.6, transom: 3.9, pier: 0.7, bays: 5 } as const;
export const WINDOW_Z = -ROOM.halfD;
export const BAY_WIDTH = (ROOM.halfW * 2 - GLAZING.pier * (GLAZING.bays + 1)) / GLAZING.bays;
/** 의자 좌판 높이, 책상 윗면 높이. */
export const SEAT_HEIGHT = 0.46;
export const DESK_TOP = 0.76;
/** 창가 자리 활동 이름. Overlay가 이 값으로 공부 패널을 띄운다. */
export const SEAT_ACTIVITY = "window-seat";
/** 오후의 낮은 해. 창 너머 왼쪽 위에서 들어와 바닥에 긴 빛을 만든다. */
export const SUN_DIRECTION: [number, number, number] = [-0.5, 0.5, -0.8];

export const PALETTE = {
  wood: "#BC9469",
  woodDark: "#7C5E45",
  woodPale: "#D3B48A",
  woodDeep: "#654B39",
  paper: "#F7F5EA",
  ink: "#24382E",
  pine: "#3F6B4F",
  plaster: "#EFE4CC",
  frame: "#31493B",
} as const;
const P = PALETTE;

const BOOK_COLORS = [
  "#A8604F",
  "#C58A5C",
  "#D6B56C",
  "#7E9A82",
  "#3F6B4F",
  "#56707F",
  "#8B7391",
  "#E4DAC2",
  "#7C5E45",
  "#B7A489",
  "#2F4A3C",
  "#C9B79A",
];

/** 상자 하나. 가구는 전부 상자의 모음이라 인스턴스 메시 한두 개로 그릴 수 있다. */
export interface BoxSpec {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  yaw: number;
  pitch: number;
  roll: number;
  color: string;
}

export interface BookSpec {
  x: number;
  y: number;
  z: number;
  /** 책등 너비(선반 방향), 높이, 깊이. */
  w: number;
  h: number;
  d: number;
  yaw: number;
  color: string;
  shade: number;
}

/** 유리 한 장(창 벽 위의 사각형). 햇빛 조각을 계산할 때 쓴다. */
export interface PaneSpec {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export interface PendantSpec {
  x: number;
  /** 갓 아랫면 높이. */
  y: number;
  z: number;
}

export interface PlantSpec {
  x: number;
  y: number;
  z: number;
  scale: number;
}

export interface LibraryWorld {
  runtime: SpaceRuntime;
  /** 낮은 가구와 창틀. */
  boxes: BoxSpec[];
  /** 키가 커서 카메라와 캐릭터 사이를 가릴 수 있는 것(벽 책장, 보, 사다리). */
  tallBoxes: BoxSpec[];
  books: BookSpec[];
  panes: PaneSpec[];
  pendants: PendantSpec[];
  plants: PlantSpec[];
}

type Add = (
  lx: number,
  ly: number,
  lz: number,
  sx: number,
  sy: number,
  sz: number,
  color: string,
  pitch?: number,
  roll?: number,
) => void;

/** (px, pz)에 놓이고 yaw만큼 돌아선 가구의 자기 좌표로 상자를 더한다. 가구의 앞쪽이 +z. */
function local(list: BoxSpec[], px: number, pz: number, yaw: number): Add {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  return (lx, ly, lz, sx, sy, sz, color, pitch = 0, roll = 0) => {
    list.push({ x: px + cos * lx + sin * lz, y: ly, z: pz - sin * lx + cos * lz, sx, sy, sz, yaw, pitch, roll, color });
  };
}

/** n번째 창 칸의 가운데 x. */
export function bayCenter(i: number): number {
  return -ROOM.halfW + GLAZING.pier + BAY_WIDTH / 2 + i * (BAY_WIDTH + GLAZING.pier);
}

function pierCenter(i: number): number {
  return -ROOM.halfW + GLAZING.pier / 2 + i * (BAY_WIDTH + GLAZING.pier);
}

/**
 * 의자. 등받이를 좌판 뒤쪽으로 넉넉히 물려서, 앉은 캐릭터의 배낭과 겹치지 않게 했다.
 * (x, z)는 앉는 사람의 엉덩이 자리이고 heading 쪽을 바라본다.
 */
function addChair(list: BoxSpec[], x: number, z: number, heading: number): void {
  const add = local(list, x, z, heading);
  add(0, SEAT_HEIGHT - 0.03, -0.09, 0.46, 0.06, 0.62, P.wood);
  for (const side of [-0.19, 0.19]) {
    add(side, 0.2, 0.17, 0.05, 0.4, 0.05, P.woodDark);
    add(side, 0.2, -0.36, 0.05, 0.4, 0.05, P.woodDark);
    add(side * 1.06, 0.76, -0.44, 0.045, 0.66, 0.045, P.woodDark, -0.1);
  }
  add(0, 1.02, -0.468, 0.46, 0.13, 0.04, P.woodPale, -0.1);
  add(0, 0.78, -0.444, 0.4, 0.06, 0.035, P.woodPale, -0.1);
}

/** 여섯 명이 마주 앉는 열람 책상. 긴 쪽이 창과 나란하다. */
function addTable(list: BoxSpec[], x: number, z: number): void {
  const add = local(list, x, z, 0);
  add(0, DESK_TOP - 0.03, 0, 3.6, 0.06, 1.3, P.woodPale);
  add(0, DESK_TOP - 0.11, 0, 3.3, 0.1, 1.0, P.wood);
  for (const sx of [-1.62, 1.62]) {
    for (const sz of [-0.5, 0.5]) add(sx, 0.35, sz, 0.09, 0.7, 0.09, P.woodDark);
  }
  // 마주 앉은 사람의 시선을 가려 주는 낮은 칸막이.
  add(0, DESK_TOP + 0.1, 0, 3.2, 0.2, 0.04, P.woodDark);
  for (const sx of [-1.15, 0, 1.15]) {
    addChair(list, x + sx, z + 0.98, Math.PI);
    addChair(list, x + sx, z - 0.98, 0);
  }
}

/** 펼쳐 둔 책 한 권. 책상 위에 놓는다. */
function addOpenBook(list: BoxSpec[], x: number, y: number, z: number, yaw: number, cover: string): void {
  const add = local(list, x, z, yaw);
  add(0, y + 0.008, 0, 0.44, 0.016, 0.3, cover);
  add(-0.108, y + 0.026, 0, 0.205, 0.022, 0.27, P.paper, 0, 0.07);
  add(0.108, y + 0.026, 0, 0.205, 0.022, 0.27, P.paper, 0, -0.07);
}

/** 덮어서 쌓아 둔 책 몇 권. */
function addBookStack(list: BoxSpec[], rng: () => number, x: number, y: number, z: number, count: number): void {
  let top = y;
  for (let i = 0; i < count; i++) {
    const h = 0.045 + rng() * 0.035;
    const add = local(list, x + (rng() - 0.5) * 0.03, z + (rng() - 0.5) * 0.03, (rng() - 0.5) * 0.5);
    add(0, top + h / 2, 0, 0.22 + rng() * 0.05, h, 0.3 + rng() * 0.05, BOOK_COLORS[Math.floor(rng() * BOOK_COLORS.length)]);
    top += h;
  }
}

interface ShelfRun {
  /** 선반 앞선이 시작하는 점. */
  x: number;
  z: number;
  /** 선반이 뻗는 방향. */
  ax: number;
  az: number;
  /** 책등이 향하는 방향(방 안쪽). */
  nx: number;
  nz: number;
  /** 책이 서는 높이. */
  y: number;
  length: number;
  maxH: number;
}

/** 선반 한 칸을 책으로 채운다. 같은 색이 몇 권씩 이어지고, 군데군데 비거나 눕힌 책이 있다. */
function fillShelf(books: BookSpec[], rng: () => number, run: ShelfRun): void {
  const yaw = Math.atan2(run.nx, run.nz);
  const put = (t: number, y: number, w: number, h: number, d: number, inset: number, color: string, turn = 0) => {
    const back = inset + d / 2;
    books.push({
      x: run.x + run.ax * t - run.nx * back,
      y: y + h / 2,
      z: run.z + run.az * t - run.nz * back,
      w,
      h,
      d,
      yaw: yaw + turn,
      color,
      shade: 0.9 + rng() * 0.2,
    });
  };
  let t = 0.05;
  while (t < run.length - 0.12) {
    const roll = rng();
    if (roll < 0.08) {
      t += 0.16 + rng() * 0.38;
      continue;
    }
    if (roll < 0.13 && run.length - t > 0.5) {
      // 눕혀서 쌓은 책.
      const count = 2 + Math.floor(rng() * 3);
      let y = run.y;
      for (let i = 0; i < count; i++) {
        const h = 0.05 + rng() * 0.035;
        put(t + 0.2, y, 0.3 + rng() * 0.06, h, 0.23 + rng() * 0.05, 0.03 + rng() * 0.03, BOOK_COLORS[Math.floor(rng() * BOOK_COLORS.length)], (rng() - 0.5) * 0.12);
        y += h;
      }
      t += 0.42;
      continue;
    }
    const color = BOOK_COLORS[Math.floor(rng() * BOOK_COLORS.length)];
    const series = 2 + Math.floor(rng() * 5);
    const baseH = run.maxH * (0.66 + rng() * 0.3);
    const inset = 0.03 + rng() * 0.05;
    for (let i = 0; i < series; i++) {
      const w = 0.085 + rng() * 0.11;
      if (t + w > run.length - 0.04) break;
      put(t + w / 2, run.y, w, baseH * (0.94 + rng() * 0.08), 0.25 + rng() * 0.06, inset + rng() * 0.012, color);
      t += w + 0.007;
    }
  }
}

/** 걸을 수 있는 범위. 벽 책장과 창가 책상 앞에서 멈춘다. */
const WALK = { x: 12.05, zMin: -6.95, zMax: 8.5 } as const;

/** 벽 책장: 양쪽 벽을 따라 선다. */
const WALL_SHELF = { depth: 0.5, z0: -6.6, bay: 2.5, bays: 6, tiers: 6, tierH: 0.7, base: 0.12, height: 4.4 } as const;
/** 낮은 책장: 입구 쪽에 네 줄. 낮아서 카메라를 가리지 않는다. */
const ISLAND = { xs: [-9, -4.8, 4.8, 9], z0: 4.3, length: 3.6, depth: 0.8, height: 1.34 } as const;
const TABLES: [number, number][] = [
  [-7.2, -3],
  [-7.2, 1.2],
  [7.2, -3],
  [7.2, 1.2],
];

export function createLibraryWorld(): LibraryWorld {
  const rng = mulberry32(20261201);
  const boxes: BoxSpec[] = [];
  const tallBoxes: BoxSpec[] = [];
  const books: BookSpec[] = [];
  const panes: PaneSpec[] = [];
  const colliders: CircleCollider[] = [];
  const room = local(boxes, 0, 0, 0);
  const tall = local(tallBoxes, 0, 0, 0);

  // ---------- 창틀 ----------
  const glassH = GLAZING.head - GLAZING.sill;
  const glassMid = (GLAZING.head + GLAZING.sill) / 2;
  for (let i = 0; i < GLAZING.bays; i++) {
    const c = bayCenter(i);
    const half = BAY_WIDTH / 2;
    room(c - half + 0.05, glassMid, WINDOW_Z, 0.1, glassH, 0.16, P.frame);
    room(c + half - 0.05, glassMid, WINDOW_Z, 0.1, glassH, 0.16, P.frame);
    room(c, GLAZING.head - 0.05, WINDOW_Z, BAY_WIDTH, 0.1, 0.16, P.frame);
    room(c, GLAZING.sill + 0.05, WINDOW_Z, BAY_WIDTH, 0.1, 0.2, P.frame);
    room(c, glassMid, WINDOW_Z, 0.07, glassH, 0.12, P.frame);
    room(c, GLAZING.transom, WINDOW_Z, BAY_WIDTH, 0.07, 0.12, P.frame);
    for (const [x0, x1] of [
      [c - half + 0.1, c - 0.035],
      [c + 0.035, c + half - 0.1],
    ]) {
      panes.push({ x0, x1, y0: GLAZING.sill + 0.1, y1: GLAZING.transom - 0.035 });
      panes.push({ x0, x1, y0: GLAZING.transom + 0.035, y1: GLAZING.head - 0.1 });
    }
  }

  // ---------- 창가의 긴 책상과 의자 ----------
  const counterZ = WINDOW_Z + 0.47;
  const seatZ = WINDOW_Z + 1.28;
  room(0, DESK_TOP - 0.03, counterZ, 24.6, 0.06, 0.78, P.woodPale);
  room(0, DESK_TOP - 0.1, counterZ + 0.3, 24.4, 0.08, 0.05, P.wood);
  for (let i = 1; i < GLAZING.bays; i++) room(pierCenter(i), 0.35, counterZ, 0.08, 0.7, 0.66, P.woodDark);
  for (const x of [-12.2, 12.2]) room(x, 0.35, counterZ, 0.08, 0.7, 0.66, P.woodDark);

  // 16차까지 앉을 수 있던 창가 세 자리. 그 앞에는 책을 펼쳐 둔다(17차에도 그대로).
  const windowSeats: { id: string; x: number }[] = [
    { id: "window-seat", x: bayCenter(2) + BAY_WIDTH / 4 },
    { id: "window-seat-west", x: bayCenter(0) + BAY_WIDTH / 4 },
    { id: "window-seat-east", x: bayCenter(4) - BAY_WIDTH / 4 },
  ];
  // 17차(지시 10-2): 창가의 모든 의자. 자리와 모양은 아래에서 그리는 의자 그대로다.
  const allWindowSeats: { id: string; x: number }[] = [];
  for (let i = 0; i < GLAZING.bays; i++) {
    for (const side of [-1, 1] as const) allWindowSeats.push({ id: windowSeatId(i, side), x: bayCenter(i) + (side * BAY_WIDTH) / 4 });
  }
  for (let i = 0; i < GLAZING.bays; i++) {
    for (const side of [-1, 1]) {
      const x = bayCenter(i) + (side * BAY_WIDTH) / 4;
      addChair(boxes, x, seatZ, Math.PI);
      // 앉을 수 있는 자리 앞은 비워 두고, 나머지 자리에는 누군가 읽다 둔 책을 놓는다.
      if (windowSeats.some((s) => Math.abs(s.x - x) < 0.1)) continue;
      const pick = rng();
      if (pick < 0.4) addOpenBook(boxes, x + (rng() - 0.5) * 0.2, DESK_TOP, counterZ + 0.02, (rng() - 0.5) * 0.3, BOOK_COLORS[Math.floor(rng() * 6)]);
      else if (pick < 0.7) addBookStack(boxes, rng, x + 0.3, DESK_TOP, counterZ - 0.05, 2 + Math.floor(rng() * 3));
    }
  }
  // 창가 자리마다 책 한 권을 펼쳐 둔다. 앉으면 바로 앞에 보인다.
  for (const s of windowSeats) {
    // 카메라가 캐릭터의 왼쪽 어깨 너머에 있으므로, 책은 몸에 가리지 않게 조금 왼쪽에 둔다.
    addOpenBook(boxes, s.x - 0.36, DESK_TOP, counterZ + 0.1, 0.1, "#A8604F");
    addBookStack(boxes, rng, s.x + 0.56, DESK_TOP, counterZ - 0.08, 3);
    room(s.x - 0.72, DESK_TOP + 0.008, counterZ + 0.14, 0.014, 0.014, 0.19, "#D6B56C");
  }

  // ---------- 열람 책상 ----------
  for (const [x, z] of TABLES) {
    addTable(boxes, x, z);
    addOpenBook(boxes, x - 1.1, DESK_TOP, z + 0.36, Math.PI + (rng() - 0.5) * 0.3, BOOK_COLORS[Math.floor(rng() * 6)]);
    addBookStack(boxes, rng, x + 0.5, DESK_TOP, z - 0.34, 2 + Math.floor(rng() * 3));
    addBookStack(boxes, rng, x + 1.3, DESK_TOP, z + 0.36, 2);
    for (const dx of [-1.35, -0.45, 0.45, 1.35]) colliders.push({ x: x + dx, z, r: 1.12 });
  }

  // ---------- 벽 책장 ----------
  const shelfLength = WALL_SHELF.bay * WALL_SHELF.bays;
  const shelfMidZ = WALL_SHELF.z0 + shelfLength / 2;
  for (const side of [-1, 1]) {
    const xc = side * (ROOM.halfW - WALL_SHELF.depth / 2);
    for (let k = 0; k <= WALL_SHELF.bays; k++) {
      tall(xc, WALL_SHELF.height / 2, WALL_SHELF.z0 + k * WALL_SHELF.bay, WALL_SHELF.depth, WALL_SHELF.height, 0.07, P.woodDark);
    }
    for (let i = 0; i <= WALL_SHELF.tiers; i++) {
      tall(xc, WALL_SHELF.base + i * WALL_SHELF.tierH, shelfMidZ, WALL_SHELF.depth - 0.04, 0.05, shelfLength, P.wood);
    }
    tall(xc - side * 0.03, WALL_SHELF.height + 0.02, shelfMidZ, WALL_SHELF.depth + 0.06, 0.08, shelfLength + 0.14, P.woodDark);
    tall(side * (ROOM.halfW - 0.03), WALL_SHELF.height / 2, shelfMidZ, 0.03, WALL_SHELF.height - 0.04, shelfLength, P.woodDeep);
    tall(xc, 0.05, shelfMidZ, WALL_SHELF.depth - 0.06, 0.1, shelfLength, P.woodDeep);
    for (let k = 0; k < WALL_SHELF.bays; k++) {
      for (let i = 0; i < WALL_SHELF.tiers; i++) {
        fillShelf(books, rng, {
          x: side * (ROOM.halfW - WALL_SHELF.depth),
          z: WALL_SHELF.z0 + k * WALL_SHELF.bay + 0.04,
          ax: 0,
          az: 1,
          nx: -side,
          nz: 0,
          y: WALL_SHELF.base + i * WALL_SHELF.tierH + 0.025,
          length: WALL_SHELF.bay - 0.08,
          maxH: 0.6,
        });
      }
    }
  }

  // 동쪽 책장에 기대 놓은 사다리.
  {
    const z = 3.45;
    const foot = ROOM.halfW - WALL_SHELF.depth - 1.0;
    const head = ROOM.halfW - WALL_SHELF.depth - 0.03;
    const rise = WALL_SHELF.height - 0.1;
    const lean = Math.atan2(head - foot, rise);
    const length = Math.hypot(head - foot, rise);
    for (const dz of [-0.26, 0.26]) tall((foot + head) / 2, rise / 2, z + dz, 0.06, length, 0.05, P.woodPale, 0, -lean);
    for (let i = 1; i <= 9; i++) {
      const t = i / 10;
      tall(foot + (head - foot) * t, rise * t, z, 0.045, 0.04, 0.52, P.woodPale, 0, -lean);
    }
    colliders.push({ x: foot + 0.1, z, r: 0.45 });
  }

  // ---------- 낮은 책장 ----------
  const islandMidZ = ISLAND.z0 + ISLAND.length / 2;
  const plants: PlantSpec[] = [];
  ISLAND.xs.forEach((x, index) => {
    room(x, ISLAND.height / 2, ISLAND.z0, ISLAND.depth, ISLAND.height, 0.06, P.woodDark);
    room(x, ISLAND.height / 2, ISLAND.z0 + ISLAND.length, ISLAND.depth, ISLAND.height, 0.06, P.woodDark);
    room(x, 0.1, islandMidZ, ISLAND.depth - 0.04, 0.05, ISLAND.length, P.wood);
    room(x, 0.7, islandMidZ, ISLAND.depth - 0.04, 0.05, ISLAND.length, P.wood);
    room(x, ISLAND.height - 0.03, islandMidZ, ISLAND.depth + 0.04, 0.06, ISLAND.length + 0.1, P.woodPale);
    room(x, 0.7, islandMidZ, 0.04, ISLAND.height - 0.1, ISLAND.length, P.woodDeep);
    for (const face of [-1, 1]) {
      for (const y of [0.125, 0.725]) {
        fillShelf(books, rng, {
          x: x + face * (ISLAND.depth / 2),
          z: ISLAND.z0 + 0.05,
          ax: 0,
          az: 1,
          nx: face,
          nz: 0,
          y,
          length: ISLAND.length - 0.1,
          maxH: 0.52,
        });
      }
    }
    // 책장 위: 표지가 보이게 놓은 책과 작은 화분.
    addBookStack(boxes, rng, x, ISLAND.height, ISLAND.z0 + 0.7 + rng() * 0.4, 2 + Math.floor(rng() * 2));
    if (index % 2 === 0) plants.push({ x, y: ISLAND.height, z: ISLAND.z0 + ISLAND.length - 0.6, scale: 0.55 });
    else addOpenBook(boxes, x, ISLAND.height, ISLAND.z0 + ISLAND.length - 0.8, Math.PI / 2, BOOK_COLORS[Math.floor(rng() * 6)]);
    for (let i = 0; i < 5; i++) colliders.push({ x, z: ISLAND.z0 + 0.3 + i * 0.75, r: 0.52 });
  });

  // ---------- 천장의 보와 등 ----------
  for (let i = 1; i < GLAZING.bays; i++) tall(pierCenter(i), ROOM.height - 0.19, 0, 0.3, 0.38, ROOM.halfD * 2, P.woodDark);
  const pendants: PendantSpec[] = TABLES.map(([x, z]) => ({ x, y: 3.5, z }));
  for (const p of pendants) tall(p.x, (ROOM.height + p.y + 0.36) / 2, p.z, 0.028, ROOM.height - p.y - 0.36, 0.028, P.ink);

  // ---------- 입구의 안내대와 화분 ----------
  const sign = { x: 3.3, z: 5.6 };
  {
    // 문으로 들어온 사람이 읽기 좋게 입구 쪽으로 비스듬히 돌려 세운다.
    const add = local(boxes, sign.x, sign.z, -0.6);
    add(0, 0.5, 0, 0.09, 1.0, 0.09, P.woodDark);
    add(0, 0.03, 0, 0.5, 0.06, 0.4, P.woodDark);
    add(0, 1.05, 0.02, 0.66, 0.04, 0.5, P.wood, 0.5);
    add(0, 1.075, 0.03, 0.54, 0.012, 0.38, P.paper, 0.5);
    colliders.push({ x: sign.x, z: sign.z, r: 0.36 });
  }
  for (const x of [-11.1, 11.1]) {
    plants.push({ x, y: 0, z: 7.7, scale: 1.7 });
    colliders.push({ x, z: 7.7, r: 0.45 });
  }

  // ---------- 상호작용 ----------
  const seat = (id: string, x: number): ActivityInteractable => ({
    id,
    kind: "activity",
    activity: SEAT_ACTIVITY,
    // 창가에 앉으면 책을 펴 든다.
    prop: "book",
    label: T.seat.label,
    // 앉아 있는 동안의 한 줄 안내(restingLine)는 두지 않는다. 오래 켜 두는 화면이라 풍경과 패널만 남긴다.
    exitLabel: T.seat.exitLabel,
    pose: "sit",
    x,
    z: seatZ,
    radius: 2.3,
    anchor: { x, y: SEAT_HEIGHT, z: seatZ, heading: Math.PI },
    // 어깨 너머로 창을 본다. 캐릭터는 화면 가운데에서 조금 오른쪽, 패널은 왼쪽 아래에 온다.
    // 머리가 큰 작은 여행자가 창밖 풍경을 가리지 않도록, 어깨 너머 위쪽에서 비스듬히 본다.
    shot: { offset: [1.3, 1.95, -3.3], look: [-0.9, 1.1, 12], fov: 50, yawRange: 0.7, pitchRange: 0.28 },
  });
  // 17차(지시 10-2): 열람 책상의 의자 스물네 개도 앉을 수 있다. 책상을 마주 보고 앉고, 어깨 너머로 책상과 맞은편을 본다.
  const tableSeat = (id: string, x: number, z: number, heading: number): ActivityInteractable => ({
    id,
    kind: "activity",
    activity: SEAT_ACTIVITY,
    prop: "book",
    label: T.seat.tableLabel,
    exitLabel: T.seat.exitLabel,
    pose: "sit",
    x,
    z,
    radius: 1.6,
    anchor: { x, y: SEAT_HEIGHT, z, heading },
    shot: { offset: [1.35, 1.75, -2.5], look: [-0.35, 0.85, 2.6], fov: 52, yawRange: 0.8, pitchRange: 0.3 },
  });
  const tableSeats: ActivityInteractable[] = TABLES.flatMap(([tx, tz], t) =>
    (["n", "s"] as const).flatMap((row) =>
      [-1.15, 0, 1.15].map((sx, k) => tableSeat(tableSeatId(t, row, k), tx + sx, row === "n" ? tz + 0.98 : tz - 0.98, row === "n" ? Math.PI : 0)),
    ),
  );
  const interactables: Interactable[] = [
    ...allWindowSeats.map((s) => seat(s.id, s.x)),
    ...tableSeats,
    {
      id: "library-sign",
      kind: "sign",
      label: T.sign.label,
      title: T.sign.title,
      body: [...T.sign.body],
      x: sign.x,
      z: sign.z,
      radius: 2.2,
    },
  ];

  const spawn = { x: 0, z: 6.9, heading: Math.PI };
  const runtime: SpaceRuntime = {
    // 날다람쥐는 창가의 긴 책상 위, 햇볕이 드는 자리에 엎드려 잔다(앉는 자리가 아닌 창 앞이다).
    squirrel: { x: bayCenter(3) + BAY_WIDTH / 4, y: DESK_TOP, z: WINDOW_Z + 0.47, heading: 0, rest: "sleep", callRange: 5 },
    // 바닥이 평평한 실내라 높이는 언제나 0이다.
    heightAt: () => 0,
    constrain(x: number, z: number, out: XZ): XZ {
      out.x = clamp(x, -WALK.x, WALK.x);
      out.z = clamp(z, WALK.zMin, WALK.zMax);
      return out;
    },
    colliders,
    interactables,
    spawn,
    anchors: {
      entrance: spawn,
      window: { x: windowSeats[0].x + 0.9, z: -6.1, heading: Math.PI },
      tables: { x: 0, z: -0.6, heading: Math.PI },
      shelves: { x: -10.9, z: 1.3, heading: -Math.PI / 2 },
    },
  };

  return { runtime, boxes, tallBoxes, books, panes, pendants, plants };
}
