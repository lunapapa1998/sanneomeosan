import * as THREE from "three";
import { mulberry32 } from "@/game/core/math";
import { chamferBox, paint } from "@/game/core/shapes";
import { DESK_TOP, ISLAND, PALETTE as P, ROOM, WALL_SHELF, type BookSpec, type BookendSpec, type ChairSpec, type TableSpec } from "./world";

/**
 * 18차 디자인 보완(실제 조형 개선): 남산도서관의 책장, 책, 열람 책상, 의자의 모양.
 * world.ts 는 "어디에 무엇이 놓이는지"만 숫자로 정하고(three.js 없이), 여기서는 그 자리에 놓일 모양을 빚는다.
 * - 상자 몇 개로 된 시제품 느낌을 벗도록 모서리를 깎고(chamferBox), 부품을 겹친다(옆판·받침·위 장식·선반의 앞 테·등받이 살).
 * - 가구는 움직이지 않으므로 인스턴스 대신 재질별로 한 덩어리(Batch)로 굽는다. 책 천여 권도 그리기 호출 한 번이다.
 * - 색은 꼭짓점 색으로 굽는다. 그래서 책등의 띠, 청구기호 딱지, 종이색 책머리를 텍스처 없이 낼 수 있다.
 */

const _v = new THREE.Vector3();
const _c = new THREE.Color();
const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();
const _cross = new THREE.Vector3();
/** 책의 옆면이 보는 쪽(계산용). */
const _side = new THREE.Vector3();

/** 여러 조각을 한 도형으로 굽는 그릇. 위치와 꼭짓점 색만 모으고, 법선은 마지막에 면마다 계산한다. */
export class Batch {
  private pos: number[] = [];
  private col: number[] = [];

  /** 칠해진 도형(꼭짓점을 나눠 갖지 않고 color 속성이 있는 것)을 행렬로 옮기고 색을 곱해 붙인다. */
  add(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4 | null = null, tint: THREE.ColorRepresentation = "#ffffff"): void {
    const p = geometry.getAttribute("position");
    const k = geometry.getAttribute("color");
    _c.set(tint);
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i);
      if (matrix) _v.applyMatrix4(matrix);
      this.pos.push(_v.x, _v.y, _v.z);
      this.col.push(_c.r * (k ? k.getX(i) : 1), _c.g * (k ? k.getY(i) : 1), _c.b * (k ? k.getZ(i) : 1));
    }
  }

  addAll(parts: readonly THREE.BufferGeometry[], matrix: THREE.Matrix4 | null = null): void {
    for (const part of parts) this.add(part, matrix);
  }

  /** 둘레 순서의 네 점 a, b, c, d 로 된 사각형. 앞면이 n 쪽을 보도록 감는 방향을 맞춘다. 꼭짓점마다 색을 줄 수 있다. */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, n: THREE.Vector3, ca: THREE.Color, cb = ca, cc = cb, cd = cc): void {
    _e1.subVectors(b, a);
    _e2.subVectors(c, a);
    const facing = _cross.crossVectors(_e1, _e2).dot(n) >= 0;
    const verts = facing ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    const cols = facing ? [ca, cb, cc, ca, cc, cd] : [ca, cc, cb, ca, cd, cc];
    for (let i = 0; i < 6; i++) {
      this.pos.push(verts[i].x, verts[i].y, verts[i].z);
      this.col.push(cols[i].r, cols[i].g, cols[i].b);
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

// ---------- 조각 ----------

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _eu = new THREE.Euler();
const _p = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);
/** chamferBox 와 같은 명암: 윗면은 밝고 아랫면은 그늘진다. */
const woodShade = (_p: THREE.Vector3, n: THREE.Vector3) => 0.86 + n.y * 0.16 + n.x * 0.03;

function tint(g: THREE.BufferGeometry, color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const c = new THREE.Color(color);
  const k = g.getAttribute("color") as THREE.BufferAttribute;
  for (let i = 0; i < k.count; i++) k.setXYZ(i, k.getX(i) * c.r, k.getY(i) * c.g, k.getZ(i) * c.b);
  return g;
}

function place(g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  _eu.set(rx, ry, rz, "YXZ");
  _q.setFromEuler(_eu);
  g.applyMatrix4(_m.compose(_p.set(x, y, z), _q, ONE));
  return g;
}

/** 모서리를 깎은 판자. bevel 이 0이면 깎지 않은 상자(삼각형이 적어서 작은 부품에 쓴다). */
function slab(w: number, h: number, d: number, color: THREE.ColorRepresentation, x: number, y: number, z: number, bevel = 0.01, rx = 0): THREE.BufferGeometry {
  const g = bevel > 0 ? chamferBox(w, h, d, bevel) : paint(new THREE.BoxGeometry(w, h, d), woodShade);
  return place(tint(g, color), x, y, z, rx);
}

/** 아래로 갈수록 가늘어지는 네모 다리. top, bottom 은 윗단·아랫단의 너비. */
function leg(top: number, bottom: number, h: number, color: THREE.ColorRepresentation, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(top * Math.SQRT1_2, bottom * Math.SQRT1_2, h, 4, 1);
  // 네 모서리 원기둥을 45도 돌려 면이 앞을 보게 한다.
  g.rotateY(Math.PI / 4);
  return place(tint(paint(g, woodShade), color), x, y, z);
}

/** 가운데가 뒤로 물러나고 양 끝이 앞으로 휜 가로대(앉은 등을 감싸는 등받이). sag 는 양 끝이 나오는 만큼. */
function bent(w: number, h: number, d: number, sag: number, color: THREE.ColorRepresentation, x: number, y: number, z: number, rx = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d, 6, 1, 1);
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const u = (2 * pos.getX(i)) / w;
    pos.setZ(i, pos.getZ(i) + sag * u * u);
  }
  return place(tint(paint(g, woodShade), color), x, y, z, rx);
}

// ---------- 의자와 열람 책상 ----------

/** 의자 방석: 소나무색 가죽. 나무색 가운데에서 의자가 한눈에 읽히고, 확정 색(산넘어산 초록)과 어울린다. */
const CUSHION = "#4C6E5A";

/**
 * 의자 한 개의 조각(앉는 사람의 엉덩이 자리가 원점, 앞이 +z).
 * 좌판 윗면(방석 윗면)은 SEAT_HEIGHT(0.46) 그대로다. 등받이는 17차까지처럼 좌판 뒤로 넉넉히 물려 앉은 캐릭터의 배낭과 겹치지 않는다.
 */
function chairParts(): THREE.BufferGeometry[] {
  // 뒷다리에서 이어 올라가 뒤로 조금 눕는 등받이 기둥. y 높이에서 기둥 가운데의 z.
  const zAt = (y: number) => -0.375 - (0.095 * (y - 0.43)) / 0.64;
  const rake = -Math.atan2(0.095, 0.64);
  const parts = [
    // 좌판과 그 위의 방석(윗면 0.46).
    slab(0.46, 0.035, 0.6, P.wood, 0, 0.4125, -0.1, 0.012),
    slab(0.41, 0.03, 0.53, CUSHION, 0, 0.445, -0.09, 0.014),
    // 좌판 밑 테두리와 다리 사이의 가로대.
    slab(0.36, 0.05, 0.025, P.woodDark, 0, 0.37, 0.16, 0),
    slab(0.36, 0.05, 0.025, P.woodDark, 0, 0.37, -0.37, 0),
    slab(0.36, 0.028, 0.022, P.woodDark, 0, 0.19, 0.16, 0),
    // 등받이: 위아래 가로대는 등을 감싸듯 휘고, 그 사이에 세로 살 셋.
    bent(0.46, 0.11, 0.032, 0.02, P.woodPale, 0, 0.99, zAt(0.99), rake),
    bent(0.38, 0.045, 0.025, 0.015, P.woodPale, 0, 0.66, zAt(0.66), rake),
  ];
  for (const sx of [-0.1, 0, 0.1]) parts.push(slab(0.036, 0.27, 0.016, P.woodPale, sx, 0.82, zAt(0.82) + (sx ? 0.003 : 0), 0, rake));
  for (const side of [-1, 1]) {
    const x = side * 0.19;
    parts.push(
      slab(0.025, 0.05, 0.5, P.woodDark, x, 0.37, -0.105, 0),
      leg(0.045, 0.034, 0.395, P.woodDark, x, 0.1975, 0.16),
      leg(0.045, 0.036, 0.43, P.woodDark, x, 0.215, -0.37),
      slab(0.04, 0.65, 0.036, P.woodDark, x, 0.75, zAt(0.75), 0.008, rake),
      slab(0.022, 0.028, 0.5, P.woodDark, x, 0.13, -0.105, 0),
    );
  }
  return parts;
}

/** 열람 책상의 조각(가운데가 원점). 윗면은 DESK_TOP 그대로, 크기 3.6 × 1.3 도 17차와 같다. */
function tableParts(): THREE.BufferGeometry[] {
  const legH = DESK_TOP - 0.085;
  const parts = [
    // 깎은 상판과 그 밑의 한 단 들어간 턱: 가장자리가 두 겹으로 보인다.
    slab(3.6, 0.05, 1.3, P.woodPale, 0, DESK_TOP - 0.025, 0, 0.02),
    slab(3.48, 0.035, 1.18, P.wood, 0, DESK_TOP - 0.0675, 0, 0.01),
    // 바닥 가까이의 H자 가로대.
    slab(3.16, 0.05, 0.045, P.woodDark, 0, 0.15, 0, 0.008),
    // 마주 앉은 사람의 시선을 가려 주는 낮은 칸막이: 판과 그 위의 둥근 가로대.
    slab(3.1, 0.17, 0.03, P.woodDark, 0, DESK_TOP + 0.085, 0, 0.006),
    slab(3.2, 0.028, 0.066, P.woodPale, 0, DESK_TOP + 0.184, 0, 0.01),
  ];
  for (const sz of [-1, 1]) parts.push(slab(3.08, 0.1, 0.03, P.wood, 0, DESK_TOP - 0.135, sz * 0.52, 0));
  for (const sx of [-1, 1]) {
    parts.push(
      slab(0.03, 0.1, 0.98, P.wood, sx * 1.6, DESK_TOP - 0.135, 0, 0),
      slab(0.045, 0.05, 1.0, P.woodDark, sx * 1.6, 0.15, 0, 0.008),
      // 칸막이 양 끝의 기둥.
      slab(0.05, 0.22, 0.05, P.wood, sx * 1.575, DESK_TOP + 0.11, 0, 0.008),
    );
    for (const sz of [-1, 1]) parts.push(leg(0.085, 0.055, legH, P.woodDark, sx * 1.6, legH / 2, sz * 0.52));
  }
  return parts;
}

const _bl = new THREE.Color();
const _bh = new THREE.Color();
const _V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** 책 뒤의 어두운 판: 판자마다 밝기가 조금 다르고, 칸마다 위쪽(윗선반 밑)이 그늘진다. */
function backBoard(batch: Batch, x: number, za: number, zb: number, y0: number, y1: number, facing: THREE.Vector3, k: number): void {
  _bl.set(P.woodDeep).multiplyScalar(k * 0.95);
  _bh.set(P.woodDeep).multiplyScalar(k * 0.6);
  batch.quad(_V(x, y0, za), _V(x, y0, zb), _V(x, y1, zb), _V(x, y1, za), facing, _bl, _bl, _bh, _bh);
}

/** 입구 쪽의 낮은 책장 하나: 받침, 양면 선반과 앞 테, 가운데 뒤판, 옆판과 바깥 면의 두 겹 틀, 아래 테를 두른 상판. */
function buildIsland(batch: Batch, x0: number, rng: () => number): void {
  const I = ISLAND;
  const z0 = I.z0;
  const z1 = I.z0 + I.length;
  const zm = (z0 + z1) / 2;
  const half = I.depth / 2;
  batch.add(slab(I.depth - 0.14, 0.08, I.length - 0.1, P.woodDeep, x0, 0.04, zm, 0.008));
  for (const y of [0.1, 0.7]) {
    batch.add(slab(I.depth - 0.04, 0.05, I.length - 0.06, P.wood, x0, y, zm, 0.008));
    for (const f of [-1, 1]) batch.add(slab(0.02, 0.058, I.length - 0.06, P.woodPale, x0 + f * (half - 0.01), y + 0.002, zm, 0));
  }
  for (const f of [-1, 1]) {
    const facing = _V(f, 0, 0);
    for (const [y0, y1] of [
      [0.125, 0.675],
      [0.725, 1.25],
    ]) {
      const boards = 9;
      for (let b = 0; b < boards; b++) {
        backBoard(batch, x0 + f * 0.02, z0 + (b * I.length) / boards, z0 + ((b + 1) * I.length) / boards, y0, y1, facing, 0.9 + rng() * 0.14);
      }
    }
  }
  for (const [z, out] of [
    [z0, -1],
    [z1, 1],
  ]) {
    batch.add(slab(I.depth, 1.28, 0.07, P.woodDark, x0, 0.64, z, 0.012));
    // 옆판 바깥 면의 두 겹 틀(액자처럼 한 단씩 도드라진다).
    batch.add(slab(0.6, 0.96, 0.024, P.wood, x0, 0.62, z + out * 0.047, 0.01));
    batch.add(slab(0.46, 0.8, 0.016, P.woodPale, x0, 0.62, z + out * 0.067, 0.008));
  }
  batch.add(slab(I.depth + 0.04, 0.03, I.length + 0.02, P.woodDark, x0, 1.265, zm, 0.008));
  batch.add(slab(I.depth + 0.08, 0.06, I.length + 0.14, P.woodPale, x0, I.height - 0.03, zm, 0.018));
}

/** 의자 서른네 개, 열람 책상 넷, 낮은 책장 넷. 비쳐 보이는 처리를 하지 않는 낮은 가구라 한 덩어리로 굽는다. */
export function buildFurniture(chairs: readonly ChairSpec[], tables: readonly TableSpec[]): THREE.BufferGeometry {
  const batch = new Batch();
  const chair = chairParts();
  const table = tableParts();
  const m = new THREE.Matrix4();
  for (const c of chairs) batch.addAll(chair, m.makeRotationY(c.heading).setPosition(c.x, 0, c.z));
  for (const t of tables) batch.addAll(table, m.makeRotationY(0).setPosition(t.x, 0, t.z));
  const rng = mulberry32(4471);
  for (const x of ISLAND.xs) buildIsland(batch, x, rng);
  for (const g of [...chair, ...table]) g.dispose();
  return batch.build();
}

// ---------- 벽 책장 ----------

/** 책장 이름표를 끼우는 놋쇠 판과 사다리 난간. 글자는 넣지 않는다. */
const BRASS = "#B39558";

/**
 * 양쪽 벽의 큰 책장. 받침(조금 들인 걸레받이 자리), 두께 있는 선반 판과 밝은 앞 테, 칸막이와 그 앞의 기둥 띠,
 * 세 단으로 쌓은 위 장식(띠, 몰딩, 갓), 판자 결과 그늘이 있는 뒤판, 사다리를 거는 놋쇠 난간.
 * 키가 커서 캐릭터를 가릴 수 있으므로 비쳐 보이는 재질(seeThrough)로 그린다.
 */
export function buildWallShelves(): THREE.BufferGeometry {
  const S = WALL_SHELF;
  const batch = new Batch();
  const rng = mulberry32(9127);
  const length = S.bay * S.bays;
  const z0 = S.z0;
  const zm = z0 + length / 2;
  // 맨 위 판의 윗면. 그 위로 위 장식이 올라간다.
  const top = S.base + S.tiers * S.tierH + 0.025;
  for (const side of [-1, 1]) {
    /** 벽에서 fromWall 만큼 방 쪽으로 나온 곳의 x. */
    const X = (fromWall: number) => side * (ROOM.halfW - fromWall);
    const inward = _V(-side, 0, 0);
    batch.add(slab(0.42, 0.095, length + 0.1, P.woodDeep, X(0.23), 0.0475, zm, 0.008));
    for (let i = 0; i <= S.tiers; i++) {
      const y = S.base + i * S.tierH;
      batch.add(slab(0.46, 0.05, length, P.wood, X(0.25), y, zm, 0.008));
      batch.add(slab(0.022, 0.06, length, P.woodPale, X(0.489), y + 0.002, zm, 0));
    }
    for (let k = 0; k <= S.bays; k++) {
      const z = z0 + k * S.bay;
      const end = k === 0 || k === S.bays;
      const y0 = end ? 0 : 0.095;
      const h = top - y0;
      batch.add(slab(end ? 0.5 : 0.47, h, end ? 0.07 : 0.05, P.woodDark, X(end ? 0.25 : 0.255), y0 + h / 2, z, 0.01));
      batch.add(slab(0.03, h, end ? 0.11 : 0.085, P.wood, X(0.515), y0 + h / 2, z, 0.008));
      // 사다리 난간을 받치는 놋쇠 팔.
      batch.add(slab(0.08, 0.022, 0.022, BRASS, X(0.565), 4.18, z, 0));
    }
    for (let i = 0; i < S.tiers; i++) {
      const y0 = S.base + i * S.tierH + 0.025;
      const y1 = S.base + (i + 1) * S.tierH - 0.025;
      const boards = 48;
      for (let b = 0; b < boards; b++) backBoard(batch, X(0.02), z0 + (b * length) / boards, z0 + ((b + 1) * length) / boards, y0, y1, inward, 0.88 + rng() * 0.16);
    }
    // 위 장식: 띠, 밝은 몰딩, 앞으로 내민 갓.
    batch.add(slab(0.5, 0.16, length + 0.14, P.woodDark, X(0.27), top + 0.08, zm, 0.006));
    batch.add(slab(0.54, 0.045, length + 0.2, P.woodPale, X(0.28), top + 0.1825, zm, 0.01));
    batch.add(slab(0.6, 0.07, length + 0.28, P.woodDark, X(0.3), top + 0.24, zm, 0.02));
    for (let k = 0; k < S.bays; k++) batch.add(slab(0.008, 0.06, 0.16, BRASS, X(0.524), top + 0.08, z0 + (k + 0.5) * S.bay, 0));
    // 사다리 난간(둥근 놋쇠 막대).
    const rail = new THREE.CylinderGeometry(0.014, 0.014, length + 0.06, 6, 1);
    rail.rotateX(Math.PI / 2);
    batch.add(place(tint(paint(rail, (_p, n) => 0.85 + n.y * 0.2), BRASS), X(0.6), 4.18, zm));
  }
  return batch.build();
}

// ---------- 책 ----------

const PAPER = new THREE.Color("#EEE4CC");
const LABEL = new THREE.Color("#F5EFE0");
const GILT = new THREE.Color("#DDC48A");
const BOOKEND = "#345443";

type Mark = [from: number, to: number, color: THREE.Color];

/** 책등을 길이 방향으로 나눈 띠들(0..1). 빈 곳은 책 색이다. */
function spineMarks(trim: number, kind: BookSpec["kind"], light: THREE.Color, gilt: THREE.Color): Mark[] {
  if (kind === "face") return [
    [0.12, 0.15, gilt],
    [0.56, 0.8, light],
  ];
  const marks: Mark[] = [];
  if (trim & 1) marks.push([0.05, 0.13, LABEL]);
  if (trim & 4) marks.push([0.17, 0.2, gilt], [0.82, 0.85, gilt]);
  if (trim & 8) marks.push([0.58, 0.76, light]);
  if (trim & 2) marks.push([0.88, 0.92, gilt]);
  return marks.sort((a, b) => a[0] - b[0]);
}

/**
 * 책과 북엔드. 서 있는 책은 책등(무늬)·양 표지·종이색 책머리를, 눕힌 책은 책등·표지·종이색 책장을 그린다.
 * 선반이나 책상에 닿는 밑면과 뒤판에 붙는 뒷면은 보이지 않으므로 그리지 않는다.
 * 책등 아래쪽은 선반 그늘에 조금 어둡다(꼭짓점 색의 그러데이션).
 */
export function buildBooks(books: readonly BookSpec[], bookends: readonly BookendSpec[]): THREE.BufferGeometry {
  const batch = new Batch();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const at = new THREE.Vector3();
  const nx = new THREE.Vector3();
  const ny = new THREE.Vector3();
  const nz = new THREE.Vector3();
  const base = new THREE.Color();
  const light = new THREE.Color();
  const gilt = new THREE.Color();
  const cover = new THREE.Color();
  const pageTop = new THREE.Color();
  const paperSide = new THREE.Color();
  const lo = new THREE.Color();
  const hi = new THREE.Color();
  const W = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(m);
  // 아래쪽이 선반 그늘에 들어간 정도. f 는 바닥에서의 높이 비율.
  const ao = (f: number) => 0.78 + 0.22 * Math.min(1, f / 0.3);

  for (const b of books) {
    e.set(b.tilt, b.yaw, b.lean, "YXZ");
    q.setFromEuler(e);
    m.compose(at.set(b.x, b.y, b.z), q, ONE);
    nx.set(1, 0, 0).applyQuaternion(q);
    ny.set(0, 1, 0).applyQuaternion(q);
    nz.set(0, 0, 1).applyQuaternion(q);
    const hw = b.w / 2;
    const hh = b.h / 2;
    const hd = b.d / 2;
    base.set(b.color).multiplyScalar(b.shade);
    light.copy(base).lerp(PAPER, 0.42);
    gilt.copy(base).lerp(GILT, 0.78);
    cover.copy(base).multiplyScalar(0.9);
    paperSide.copy(PAPER).multiplyScalar(0.9);
    const marks = spineMarks(b.trim, b.kind, light, gilt);

    // 책등(또는 표지)을 띠로 나눠 그린다. 눕힌 책은 가로(x)로, 선 책은 세로(y)로 나눈다.
    const along = b.kind === "flat" ? "x" : "y";
    let f = 0;
    const strip = (f0: number, f1: number, color: THREE.Color) => {
      if (f1 - f0 < 1e-4) return;
      if (along === "y") {
        const y0 = -hh + b.h * f0;
        const y1 = -hh + b.h * f1;
        lo.copy(color).multiplyScalar(ao(f0));
        hi.copy(color).multiplyScalar(ao(f1));
        batch.quad(W(-hw, y0, hd), W(hw, y0, hd), W(hw, y1, hd), W(-hw, y1, hd), nz, lo, lo, hi, hi);
      } else {
        const x0 = -hw + b.w * f0;
        const x1 = -hw + b.w * f1;
        batch.quad(W(x0, -hh, hd), W(x1, -hh, hd), W(x1, hh, hd), W(x0, hh, hd), nz, color);
      }
    };
    for (const [m0, m1, color] of marks) {
      strip(f, m0, base);
      strip(m0, m1, color);
      f = m1;
    }
    strip(f, 1, base);

    if (b.kind === "flat") {
      // 눕힌 책: 윗면은 표지, 양옆과 뒤는 종이색 책장.
      lo.copy(base).multiplyScalar(1.02);
      batch.quad(W(-hw, hh, -hd), W(hw, hh, -hd), W(hw, hh, hd), W(-hw, hh, hd), ny, lo);
      for (const sx of [-1, 1]) {
        _side.copy(nx).multiplyScalar(sx);
        batch.quad(W(sx * hw, -hh, -hd), W(sx * hw, -hh, hd), W(sx * hw, hh, hd), W(sx * hw, hh, -hd), _side, paperSide);
      }
      _side.copy(nz).negate();
      batch.quad(W(-hw, -hh, -hd), W(hw, -hh, -hd), W(hw, hh, -hd), W(-hw, hh, -hd), _side, PAPER);
    } else {
      // 선 책: 윗면은 종이색 책머리(앞뒤 표지 색이 살짝 섞인다), 양옆은 표지.
      pageTop.copy(b.kind === "face" ? PAPER : light.copy(base).lerp(PAPER, 0.72));
      batch.quad(W(-hw, hh, -hd), W(hw, hh, -hd), W(hw, hh, hd), W(-hw, hh, hd), ny, pageTop);
      for (const sx of [-1, 1]) {
        _side.copy(nx).multiplyScalar(sx);
        // 표지가 보이게 세운 책은 한쪽 옆이 책등, 다른 쪽이 종이다.
        const c = b.kind === "face" && sx < 0 ? paperSide : cover;
        lo.copy(c).multiplyScalar(ao(0));
        batch.quad(W(sx * hw, -hh, -hd), W(sx * hw, -hh, hd), W(sx * hw, hh, hd), W(sx * hw, hh, -hd), _side, lo, lo, c, c);
      }
    }
  }

  // 북엔드: 세운 판과 책 밑으로 들어가는 얇은 밑판.
  const plate = slab(0.012, 0.18, 0.13, BOOKEND, 0, 0.09, 0, 0.004);
  const foot = [-1, 1].map((toward) => slab(0.1, 0.005, 0.13, BOOKEND, toward * 0.05, 0.0025, 0, 0));
  for (const end of bookends) {
    q.setFromAxisAngle(_V(0, 1, 0), end.yaw);
    m.compose(at.set(end.x, end.y, end.z), q, ONE);
    batch.add(plate, m);
    batch.add(foot[end.toward < 0 ? 0 : 1], m);
  }
  plate.dispose();
  for (const g of foot) g.dispose();
  return batch.build();
}
