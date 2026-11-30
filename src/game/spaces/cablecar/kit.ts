import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * 18차 디자인 보완(실제 조형 개선): 케이블카 공간의 조형 도구.
 * build.ts 의 Batch 는 재질 하나에 한 가지 색만 칠할 수 있어서, 색이 여럿인 객차를 만들려면 색마다 메시를 나눠야 했다.
 * Kit 은 꼭짓점마다 색을 칠해 두어 빨간 몸체·아이보리 테·검은 손잡이처럼 색이 여럿인 부품도 한 메시(그리기 한 번)로 합친다.
 * - 모든 조각을 꼭짓점을 나눠 갖지 않는 도형으로 바꿔 합친다. 면마다 각진 명암이 나와 로우폴리의 정체성이 그대로다.
 * - 칠한 색은 재질의 색에 곱해진다. 재질을 흰색으로 두면 칠한 색이 그대로 나오고, 계절마다 색을 바꾸는 지붕은
 *   재질의 색을 바꾸고 꼭짓점에는 밝기만 칠한다.
 * - 윗면은 조금 밝게, 아랫면은 그늘지게 미리 칠해 둔다. 조명만으로는 작은 부품의 위아래가 잘 갈리지 않아서다.
 * - 유리처럼 비치는 것은 Kit(true) 로 만들어 꼭짓점마다 투명도까지 칠한다.
 */

export type XZ = readonly [number, number];
export type P3 = readonly [number, number, number];

export interface PaintOptions {
  /** 투명도(0..1). Kit(true) 일 때만 쓴다. 함수면 꼭짓점의 위치(Kit 좌표)로 정한다. */
  alpha?: number | ((p: THREE.Vector3) => number);
  /** 면 방향에 따른 밝기를 칠하지 않는다(유리처럼 고르게 보여야 하는 것). */
  even?: boolean;
  /** 밝기 배율(1이 기본). */
  tone?: number;
}

const UP = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _c = new THREE.Color();

/** 면이 하늘을 볼수록 밝고, 땅을 볼수록 어둡다. */
function shadeOf(ny: number): number {
  return ny >= 0 ? 0.94 + 0.08 * ny : 0.94 + 0.2 * ny;
}

export class Kit {
  private parts: THREE.BufferGeometry[] = [];
  private readonly base = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly quaternion = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly unit = new THREE.Vector3(1, 1, 1);

  constructor(private readonly withAlpha = false) {}

  /** 이후에 넣는 도형들의 기준 위치와 방향(y축 회전). */
  at(x = 0, y = 0, z = 0, heading = 0): this {
    this.base.makeRotationY(heading).setPosition(x, y, z);
    return this;
  }

  add(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, options: PaintOptions = {}): this {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    // 이어 붙일 때 속성이 서로 달라 실패하지 않게, 위치만 남기고 법선과 색은 새로 채운다.
    for (const name of Object.keys(g.attributes)) if (name !== "position") g.deleteAttribute(name);
    g.clearGroups();
    this.euler.set(rx, ry, rz, "YXZ");
    this.quaternion.setFromEuler(this.euler);
    this.local.compose(this.position.set(x, y, z), this.quaternion, this.unit);
    g.applyMatrix4(this.local).applyMatrix4(this.base);
    g.computeVertexNormals();
    const pos = g.getAttribute("position");
    const nor = g.getAttribute("normal");
    const size = this.withAlpha ? 4 : 3;
    const colors = new Float32Array(pos.count * size);
    _c.set(color);
    const tone = options.tone ?? 1;
    for (let i = 0; i < pos.count; i++) {
      _n.fromBufferAttribute(nor, i);
      const k = (options.even ? 1 : shadeOf(_n.y)) * tone;
      colors[i * size] = _c.r * k;
      colors[i * size + 1] = _c.g * k;
      colors[i * size + 2] = _c.b * k;
      if (this.withAlpha) {
        const a = options.alpha;
        colors[i * size + 3] = typeof a === "function" ? a(_p.fromBufferAttribute(pos, i)) : (a ?? 1);
      }
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, size));
    this.parts.push(g);
    return this;
  }

  box(w: number, h: number, d: number, color: THREE.ColorRepresentation, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, options?: PaintOptions): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, ry, rx, rz, options);
  }

  cyl(top: number, bottom: number, h: number, sides: number, color: THREE.ColorRepresentation, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, options?: PaintOptions): this {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, sides, 1), color, x, y, z, ry, rx, rz, options);
  }

  /** 두 점을 잇는 둥근 막대(손잡이, 매달린 팔). */
  rod(a: P3, b: P3, radius: number, sides: number, color: THREE.ColorRepresentation, options?: PaintOptions): this {
    const from = new THREE.Vector3(...a);
    const dir = new THREE.Vector3(...b).sub(from);
    const length = dir.length();
    const g = new THREE.CylinderGeometry(radius, radius, length, sides, 1);
    g.translate(0, length / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
    g.translate(from.x, from.y, from.z);
    return this.add(g, color, 0, 0, 0, 0, 0, 0, options);
  }

  /** 얇은 판(유리, 반사). 기본은 +z 를 본다. */
  plane(w: number, h: number, color: THREE.ColorRepresentation, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, options?: PaintOptions): this {
    return this.add(new THREE.PlaneGeometry(w, h), color, x, y, z, ry, rx, rz, options);
  }

  /** 삼각형 수(성능 기록용). */
  get triangles(): number {
    let n = 0;
    for (const part of this.parts) n += part.getAttribute("position").count / 3;
    return n;
  }

  build(): THREE.BufferGeometry {
    if (this.parts.length === 0) return new THREE.BufferGeometry();
    const merged = mergeGeometries(this.parts, false) ?? new THREE.BufferGeometry();
    for (const part of this.parts) part.dispose();
    this.parts = [];
    merged.computeBoundingSphere();
    return merged;
  }
}

/** 모서리를 45도로 깎은 직사각형(팔각형)의 둘레. 위에서 볼 때 +x+z 모서리에서 시작해 돈다. */
export function octagon(hx: number, hz: number, c: number): XZ[] {
  return [
    [hx - c, hz],
    [hx, hz - c],
    [hx, -hz + c],
    [hx - c, -hz],
    [-hx + c, -hz],
    [-hx, -hz + c],
    [-hx, hz - c],
    [-hx + c, hz],
  ];
}

export interface Ring {
  y: number;
  pts: readonly XZ[];
}

/**
 * 고리 여러 개를 아래에서 위로 이어 붙인 통(원점이 가운데). 각 고리의 점 수가 같아야 한다.
 * 고리마다 크기를 달리하면 아래가 좁아지는 몸통, 위가 둥글게 줄어드는 지붕이 된다.
 * 면의 앞뒤는 바깥(위·아래 뚜껑은 위·아래)을 보도록 맞춘다.
 */
export function loft(rings: readonly Ring[], caps: { bottom?: boolean; top?: boolean } = {}): THREE.BufferGeometry {
  const out: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const want = new THREE.Vector3();
  const tri = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, dir: THREE.Vector3) => {
    e1.subVectors(q, p);
    e2.subVectors(r, p);
    const flip = e1.cross(e2).dot(dir) < 0;
    const [m, n] = flip ? [r, q] : [q, r];
    out.push(p.x, p.y, p.z, m.x, m.y, m.z, n.x, n.y, n.z);
  };
  for (let k = 0; k < rings.length - 1; k++) {
    const lo = rings[k];
    const hi = rings[k + 1];
    const count = lo.pts.length;
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      const p0 = new THREE.Vector3(lo.pts[i][0], lo.y, lo.pts[i][1]);
      const p1 = new THREE.Vector3(lo.pts[j][0], lo.y, lo.pts[j][1]);
      const q0 = new THREE.Vector3(hi.pts[i][0], hi.y, hi.pts[i][1]);
      const q1 = new THREE.Vector3(hi.pts[j][0], hi.y, hi.pts[j][1]);
      want.set((p0.x + p1.x + q0.x + q1.x) / 4, 0, (p0.z + p1.z + q0.z + q1.z) / 4);
      tri(p0, p1, q1, want);
      tri(p0, q1, q0, want);
    }
  }
  const cap = (ring: Ring, dirY: number) => {
    want.set(0, dirY, 0);
    const center = new THREE.Vector3(0, ring.y, 0);
    for (let i = 0; i < ring.pts.length; i++) {
      const j = (i + 1) % ring.pts.length;
      a.set(ring.pts[i][0], ring.y, ring.pts[i][1]);
      b.set(ring.pts[j][0], ring.y, ring.pts[j][1]);
      c.copy(center);
      tri(c, a, b, want);
    }
  };
  if (caps.bottom) cap(rings[0], -1);
  if (caps.top) cap(rings[rings.length - 1], 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
  return g;
}

/** 위아래 두께만 있는 팔각 판(처마, 천장, 밑판). */
export function octSlab(hx: number, hz: number, c: number, y0: number, y1: number): THREE.BufferGeometry {
  const pts = octagon(hx, hz, c);
  return loft(
    [
      { y: y0, pts },
      { y: y1, pts },
    ],
    { bottom: true, top: true },
  );
}

/**
 * 둘레의 한 구간(a→b)을 따라 세우는 벽 조각. inset 은 둘레에서 안쪽으로 들어간 거리(음수면 바깥으로 튀어나온다),
 * thick 은 두께. 구간 끝을 조금 늘려 모서리에서 틈이 보이지 않게 한다.
 */
export function wallRun(kit: Kit, a: XZ, b: XZ, y0: number, y1: number, inset: number, thick: number, color: THREE.ColorRepresentation, options?: PaintOptions): void {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const length = Math.hypot(dx, dz);
  const mx = (a[0] + b[0]) / 2;
  const mz = (a[1] + b[1]) / 2;
  let nx = -dz / length;
  let nz = dx / length;
  // 안쪽(원점 쪽)을 보게 한다.
  if (nx * mx + nz * mz > 0) {
    nx = -nx;
    nz = -nz;
  }
  const off = inset + thick / 2;
  kit.box(thick, y1 - y0, length + 0.012, color, mx + nx * off, (y0 + y1) / 2, mz + nz * off, Math.atan2(dx, dz), 0, 0, options);
}

/**
 * 18차 디자인 보완(승강장·철탑): 두 점 사이에 눕힌 각재(보, 가새, 난간대). 폭은 수평 방향, 높이는 보가 놓인 수직면 방향이다.
 * 기울어진 가새도 상자의 윗면이 하늘 쪽을 보게 놓여서, 면마다 밝기가 자연스럽게 갈린다.
 */
export function beam(kit: Kit, a: P3, b: P3, width: number, height: number, color: THREE.ColorRepresentation, options?: PaintOptions): Kit {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const dir = to.clone().sub(from);
  const length = dir.length();
  dir.normalize();
  // 오른손 좌표계가 되게 고른다(뒤집히면 면이 안쪽을 봐서 어둡게 칠해진다).
  const side = new THREE.Vector3().crossVectors(UP, dir);
  if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
  else side.normalize();
  const up = new THREE.Vector3().crossVectors(dir, side).normalize();
  const g = new THREE.BoxGeometry(width, height, length);
  g.applyMatrix4(new THREE.Matrix4().makeBasis(side, up, dir).setPosition(from.add(to).multiplyScalar(0.5)));
  return kit.add(g, color, 0, 0, 0, 0, 0, 0, options);
}

/**
 * 두 점을 잇는 뚜껑 없는 가는 관(철탑의 가새, 사다리 가로대). 길고 가는 부재는 끝 뚜껑이 보이지 않으므로 삼각형을 아낀다.
 */
export function strut(kit: Kit, a: P3, b: P3, radius: number, sides: number, color: THREE.ColorRepresentation, options?: PaintOptions): Kit {
  const from = new THREE.Vector3(...a);
  const dir = new THREE.Vector3(...b).sub(from);
  const length = dir.length();
  const g = new THREE.CylinderGeometry(radius, radius, length, sides, 1, true);
  g.rotateY(Math.PI / sides);
  g.translate(0, length / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
  g.translate(from.x, from.y, from.z);
  return kit.add(g, color, 0, 0, 0, 0, 0, 0, options);
}

/** 구간 a→b 의 가운데와 바깥을 보는 방향(y축 회전). 유리를 끼울 때 쓴다. */
export function runFrame(a: XZ, b: XZ): { mx: number; mz: number; nx: number; nz: number; length: number; heading: number } {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const length = Math.hypot(dx, dz);
  const mx = (a[0] + b[0]) / 2;
  const mz = (a[1] + b[1]) / 2;
  let nx = -dz / length;
  let nz = dx / length;
  if (nx * mx + nz * mz < 0) {
    nx = -nx;
    nz = -nz;
  }
  return { mx, mz, nx, nz, length, heading: Math.atan2(nx, nz) };
}
