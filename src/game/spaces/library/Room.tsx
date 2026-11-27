"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mulberry32 } from "@/game/core/math";
import { BAY_WIDTH, GLAZING, PALETTE as P, ROOM, SUN_DIRECTION, WINDOW_Z, type LibraryWorld, type PaneSpec } from "./world";

/**
 * 방의 껍데기: 바닥, 벽, 천장.
 * 벽과 천장은 안쪽을 향한 한 겹짜리 면이다. 3인칭 카메라가 벽 밖으로 나가면 그 벽은 그려지지 않아서
 * 안이 그대로 들여다보인다(카메라에 벽 충돌이 없는 문제의 해법).
 * 그림자 지도에는 뒷면이 그려지므로, 해를 등진 천장과 창 벽은 한 겹이어도 제대로 그늘을 만든다.
 */

type V3 = [number, number, number];

class Faces {
  private pos: number[] = [];
  private col: number[] = [];
  private color = new THREE.Color();

  /** o에서 u, v로 펼친 사각형. 앞면이 n을 향하도록 꼭짓점 순서를 맞춘다. */
  rect(o: V3, u: V3, v: V3, n: V3, hex: string, shade = 1): void {
    const cx = u[1] * v[2] - u[2] * v[1];
    const cy = u[2] * v[0] - u[0] * v[2];
    const cz = u[0] * v[1] - u[1] * v[0];
    const facing = cx * n[0] + cy * n[1] + cz * n[2] > 0;
    const p0 = o;
    const p1: V3 = [o[0] + u[0], o[1] + u[1], o[2] + u[2]];
    const p2: V3 = [p1[0] + v[0], p1[1] + v[1], p1[2] + v[2]];
    const p3: V3 = [o[0] + v[0], o[1] + v[1], o[2] + v[2]];
    const order = facing ? [p0, p1, p2, p0, p2, p3] : [p0, p2, p1, p0, p3, p2];
    this.color.set(hex).multiplyScalar(shade);
    for (const p of order) {
      this.pos.push(p[0], p[1], p[2]);
      this.col.push(this.color.r, this.color.g, this.color.b);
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

/** 마루: 창을 향해 길게 깐 널. 널마다 색이 조금씩 다르다. */
function buildFloor(): THREE.BufferGeometry {
  const rng = mulberry32(515);
  const faces = new Faces();
  const A = new THREE.Color(P.wood);
  const B = new THREE.Color(P.woodPale);
  const c = new THREE.Color();
  const PLANK = 0.52;
  for (let x = -ROOM.halfW; x < ROOM.halfW - 0.001; x += PLANK) {
    let z = -ROOM.halfD;
    while (z < ROOM.halfD - 0.001) {
      const length = Math.min(2.4 + rng() * 3.2, ROOM.halfD - z);
      c.copy(A).lerp(B, 0.25 + rng() * 0.55);
      faces.rect([x, 0, z], [0, 0, length], [Math.min(PLANK, ROOM.halfW - x), 0, 0], [0, 1, 0], `#${c.getHexString()}`, 0.97 + rng() * 0.06);
      z += length;
    }
  }
  return faces.build();
}

function buildShell(): THREE.BufferGeometry {
  const faces = new Faces();
  const W = ROOM.halfW;
  const D = ROOM.halfD;
  const H = ROOM.height;
  const LOW = -0.3;
  const tall = H - LOW;

  // 남쪽 벽(입구). 문과 징두리 널은 벽면에서 아주 조금 띄워 겹쳐 그린다.
  faces.rect([-W, LOW, D], [2 * W, 0, 0], [0, tall, 0], [0, 0, -1], P.plaster);
  faces.rect([-W, 0, D - 0.015], [2 * W, 0, 0], [0, 1.05, 0], [0, 0, -1], P.woodPale);
  faces.rect([-W, 1.05, D - 0.015], [2 * W, 0, 0], [0, 0.09, 0], [0, 0, -1], P.wood);
  faces.rect([-1.42, 0, D - 0.025], [2.84, 0, 0], [0, 3.36, 0], [0, 0, -1], P.woodDark);
  for (const x of [-1.27, 0.02]) {
    faces.rect([x, 0.04, D - 0.035], [1.25, 0, 0], [0, 3.16, 0], [0, 0, -1], P.wood);
    faces.rect([x + 0.2, 1.55, D - 0.045], [0.85, 0, 0], [0, 1.35, 0], [0, 0, -1], "#DCE2D2");
    faces.rect([x + 0.2, 0.3, D - 0.045], [0.85, 0, 0], [0, 0.95, 0], [0, 0, -1], P.woodPale);
  }

  // 동서 벽. 책장 위로 가로 띠 하나를 둘러 높은 벽이 밋밋하지 않게 한다.
  for (const side of [-1, 1]) {
    const n: V3 = [-side, 0, 0];
    faces.rect([side * W, LOW, -D], [0, 0, 2 * D], [0, tall, 0], n, P.plaster, side < 0 ? 0.97 : 1);
    faces.rect([side * (W - 0.015), 4.62, -D], [0, 0, 2 * D], [0, 0.12, 0], n, P.wood);
    faces.rect([side * (W - 0.015), 0, -D], [0, 0, 2 * D], [0, 0.2, 0], n, P.woodDark);
  }

  // 북쪽 벽(창). 창 아래와 위의 띠, 창 사이 기둥만 남기고 뚫려 있다.
  const inward: V3 = [0, 0, 1];
  faces.rect([-W, LOW, WINDOW_Z], [2 * W, 0, 0], [0, GLAZING.sill - LOW, 0], inward, P.plaster, 0.96);
  faces.rect([-W, GLAZING.head, WINDOW_Z], [2 * W, 0, 0], [0, H - GLAZING.head, 0], inward, P.plaster, 0.96);
  for (let i = 0; i <= GLAZING.bays; i++) {
    const x = -W + i * (BAY_WIDTH + GLAZING.pier);
    faces.rect([x, GLAZING.sill, WINDOW_Z], [GLAZING.pier, 0, 0], [0, GLAZING.head - GLAZING.sill, 0], inward, P.plaster, 0.96);
  }

  // 천장. 보 사이 칸마다 밝기를 조금 달리한다.
  const edges = [-W];
  for (let i = 1; i < GLAZING.bays; i++) edges.push(-W + GLAZING.pier / 2 + i * (BAY_WIDTH + GLAZING.pier));
  edges.push(W);
  for (let i = 0; i + 1 < edges.length; i++) {
    faces.rect([edges[i], H, -D], [edges[i + 1] - edges[i], 0, 0], [0, 0, 2 * D], [0, -1, 0], "#F4EBD6", i % 2 ? 1 : 0.97);
  }
  return faces.build();
}

/**
 * 그림자를 끈 화질에서 쓰는 가짜 햇빛 조각.
 * 유리 한 장 한 장을 해의 방향대로 바닥에 비춘 평행사변형이라, 진짜 그림자와 같은 자리에 떨어진다.
 */
function buildLightPatches(panes: PaneSpec[]): THREE.BufferGeometry {
  const [sx, sy, sz] = SUN_DIRECTION;
  // 높이 1만큼 내려오는 동안 빛이 가로로 움직이는 거리.
  const dx = -sx / sy;
  const dz = -sz / sy;
  const limit = ROOM.halfW - 0.55;
  const pos: number[] = [];
  const corner = (x: number, y: number): [number, number] => [Math.min(x + y * dx, limit), WINDOW_Z + y * dz];
  for (const pane of panes) {
    const a = corner(pane.x0, pane.y0);
    const b = corner(pane.x1, pane.y0);
    const c = corner(pane.x1, pane.y1);
    const d = corner(pane.x0, pane.y1);
    if (a[0] >= limit) continue;
    for (const p of [a, d, c, a, c, b]) pos.push(p[0], 0.012, p[1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function Room({ world, shadows }: { world: LibraryWorld; shadows: boolean }) {
  const floor = useMemo(() => buildFloor(), []);
  const shell = useMemo(() => buildShell(), []);
  const patches = useMemo(() => buildLightPatches(world.panes), [world]);

  useEffect(
    () => () => {
      floor.dispose();
      shell.dispose();
      patches.dispose();
    },
    [floor, shell, patches],
  );

  // 그림자가 없으면 해가 방 전체를 고르게 비추므로, 면을 조금 눌러 두고 빛 조각만 밝힌다.
  const tone = shadows ? "#FFFFFF" : "#C9C4BA";
  return (
    <group>
      <mesh geometry={floor} receiveShadow>
        <meshLambertMaterial vertexColors flatShading color={tone} />
      </mesh>
      <mesh geometry={shell} castShadow receiveShadow>
        <meshLambertMaterial vertexColors flatShading color={tone} />
      </mesh>
      {!shadows && (
        <mesh geometry={patches} renderOrder={1}>
          <meshBasicMaterial color="#FFE3AE" transparent opacity={0.3} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
        </mesh>
      )}
    </group>
  );
}
