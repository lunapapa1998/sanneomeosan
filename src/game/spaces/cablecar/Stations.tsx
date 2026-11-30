"use client";

import { useEffect, useMemo, type RefObject } from "react";
import * as THREE from "three";
import { enhanceFoliage } from "@/game/core/instancing";
import { Batch, flat, useSeasonPaint } from "./build";
import { SEASON_LOOK, type Season } from "./seasons";
import {
  cableY,
  DECK,
  DOCK_LOWER_Z,
  DOCK_UPPER_Z,
  groundAt,
  HANG,
  LINE_X,
  LOWER_Y,
  PYLON_Z,
  RIDE_X,
  UPPER_Y,
  WHEEL_Z,
  type CablecarWorld,
  type Placed,
} from "./world";

/**
 * 두 승강장과 그 사이의 줄·철탑.
 * - 아래 승강장: 건물 옥상의 탑승장. 뒤쪽에 매표소처럼 생긴 작은 집이 있다.
 * - 위 승강장: 비탈 위로 내민 전망 데크. 벤치와 안내판, 망원경이 있다.
 * 상자와 원기둥을 재질별로 합쳐서 그린다(재질 하나에 메시 하나).
 */

const WOOD = "#BC9469";
const WOOD_DARK = "#7C5E45";

/** 난간 한 줄. 축과 나란한 구간만 쓴다. */
function railRun(batch: Batch, x0: number, z0: number, x1: number, z1: number, y: number): void {
  const length = Math.hypot(x1 - x0, z1 - z0);
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  const posts = Math.max(1, Math.round(length / 2.05));
  for (let i = 0; i <= posts; i++) {
    const t = i / posts;
    batch.box(0.08, 1.05, 0.08, x0 + (x1 - x0) * t, y + 0.525, z0 + (z1 - z0) * t);
  }
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  for (const [h, thick] of [
    [1.05, 0.075],
    [0.56, 0.05],
  ]) {
    if (alongX) batch.box(length + 0.08, thick, 0.09, cx, y + h, cz);
    else batch.box(0.09, thick, length + 0.08, cx, y + h, cz);
  }
}

/** 승강장 하나에 공통으로 들어가는 것: 데크, 난간, 줄을 돌리는 문형 기둥. dir = 1 아래, -1 위. */
function station(
  dir: 1 | -1,
  y: number,
  b: { deckA: Batch; deckB: Batch; rail: Batch; gantry: Batch; trim: Batch },
  backRailGap: number,
): void {
  const edge = dir * DECK.edge;
  const back = dir * DECK.back;
  const mid = (edge + back) / 2;
  const length = DECK.back - DECK.edge;
  // 널을 번갈아 다른 색으로 깔아 걸을 때 움직임이 느껴지게 한다.
  const strips = 10;
  const width = (DECK.halfWidth * 2) / strips;
  for (let i = 0; i < strips; i++) {
    (i % 2 ? b.deckA : b.deckB).box(width, 0.3, length, -DECK.halfWidth + width * (i + 0.5), y - 0.15, mid);
  }
  // 데크 테두리
  b.trim.box(DECK.halfWidth * 2 + 0.3, 0.42, 0.22, 0, y - 0.21, edge - dir * 0.02);
  b.trim.box(0.22, 0.42, length + 0.2, -DECK.halfWidth - 0.04, y - 0.21, mid);
  b.trim.box(0.22, 0.42, length + 0.2, DECK.halfWidth + 0.04, y - 0.21, mid);

  const rx = DECK.halfWidth - 0.2;
  railRun(b.rail, -rx, edge + dir * 0.15, -rx, back - dir * 0.15, y);
  railRun(b.rail, rx, edge + dir * 0.15, rx, back - dir * 0.15, y);
  // 앞쪽: 타는 객차의 문 자리만 열어 둔다.
  railRun(b.rail, -rx, edge + dir * 0.15, RIDE_X - 1.3, edge + dir * 0.15, y);
  railRun(b.rail, RIDE_X + 1.3, edge + dir * 0.15, rx, edge + dir * 0.15, y);
  // 뒤쪽
  if (backRailGap > 0) {
    railRun(b.rail, -rx, back - dir * 0.15, -backRailGap, back - dir * 0.15, y);
    railRun(b.rail, backRailGap, back - dir * 0.15, rx, back - dir * 0.15, y);
  } else {
    railRun(b.rail, -rx, back - dir * 0.15, rx, back - dir * 0.15, y);
  }

  // 문형 기둥과 바퀴 축
  const wz = dir * WHEEL_Z;
  b.gantry.box(0.4, 8.5, 0.4, -7.5, y + 4.25, wz);
  b.gantry.box(0.4, 8.5, 0.4, 7.5, y + 4.25, wz);
  b.gantry.box(15.4, 0.42, 0.5, 0, y + 8.3, wz);
  b.gantry.box(0.18, 2.5, 0.18, -6.6, y + 7.3, wz, 0, 0, -0.78);
  b.gantry.box(0.18, 2.5, 0.18, 6.6, y + 7.3, wz, 0, 0, 0.78);
  b.gantry.cyl(0.2, 0.2, 2.4, 8, 0, y + HANG + 1.2, wz);
}

function buildStations(world: CablecarWorld) {
  const concrete = new Batch();
  const deckA = new Batch();
  const deckB = new Batch();
  const trim = new Batch();
  const rail = new Batch();
  const gantry = new Batch();
  const steel = new Batch();
  const wall = new Batch();
  const roof = new Batch();
  const wood = new Batch();
  const woodDark = new Batch();
  const glow = new Batch();
  const lampPole = new Batch();
  const lampGlow = new Batch();
  const cable = new Batch();

  station(1, LOWER_Y, { deckA, deckB, rail, gantry, trim }, 5.6);
  station(-1, UPPER_Y, { deckA, deckB, rail, gantry, trim }, 0);

  // ---------- 아래 승강장: 건물과 작은 집 ----------
  // 객차가 서는 자리와 겹치지 않게, 건물 앞면은 객차 끝 바로 뒤에서 시작한다.
  concrete.box(18, 13.7, 30, 0, LOWER_Y - 0.3 - 6.85, 128.76);
  for (const x of [-6, -2, 2, 6]) glow.box(1.5, 1.7, 0.08, x, LOWER_Y - 5.2, 113.73);
  for (const z of [118, 123, 128, 133, 138]) {
    glow.box(0.08, 1.7, 1.5, -9.03, LOWER_Y - 5.2, z);
    glow.box(0.08, 1.7, 1.5, 9.03, LOWER_Y - 5.2, z);
  }
  wall.box(11, 3.5, 6.6, 0, LOWER_Y + 1.75, 137.6);
  woodDark.box(1.3, 2.15, 0.08, 0, LOWER_Y + 1.08, 134.27);
  glow.box(1.7, 1.15, 0.08, -3.4, LOWER_Y + 1.75, 134.27);
  glow.box(1.7, 1.15, 0.08, 3.4, LOWER_Y + 1.75, 134.27);
  // 네모뿔 지붕
  roof.add(new THREE.CylinderGeometry(0, 1, 1, 4, 1).rotateY(Math.PI / 4).scale(8.6, 2, 5.4), 0, LOWER_Y + 4.5, 137.6);

  // ---------- 위 승강장: 비탈 위로 내민 데크를 받치는 기둥, 작은 집 ----------
  for (const z of [-115.2, -121.6, -128]) {
    for (const x of [-6.8, 0, 6.8]) concrete.box(0.7, 14, 0.7, x, UPPER_Y - 0.3 - 7, z);
    concrete.box(14.6, 0.5, 0.5, 0, UPPER_Y - 0.55, z);
  }
  wall.box(4.2, 4.6, 3.6, 11.5, UPPER_Y + 0.8, -131.3);
  glow.box(0.08, 1, 1.5, 9.37, UPPER_Y + 1.75, -131.3);
  roof.add(new THREE.CylinderGeometry(0, 1, 1, 4, 1).rotateY(Math.PI / 4).scale(3.7, 1.5, 3.3), 11.5, UPPER_Y + 3.85, -131.3);

  // ---------- 철탑 ----------
  for (const z of PYLON_Z) {
    const top = cableY(z);
    const ground = groundAt(0, z) - 0.8;
    const height = top + 1.25 - ground;
    steel.add(new THREE.CylinderGeometry(0.5, 1.2, height, 4, 1).rotateY(Math.PI / 4), 0, ground + height / 2, z);
    steel.box(8.6, 0.42, 0.62, 0, top + 1.05, z);
    for (const x of [-LINE_X, LINE_X]) {
      // 줄을 누르는 받침. 객차의 손잡이가 그 아래로 지나간다.
      steel.box(0.3, 0.62, 1.7, x, top + 0.55, z);
      steel.cyl(0.2, 0.2, 0.14, 8, x, top + 0.2, z - 0.55, 0, 0, Math.PI / 2);
      steel.cyl(0.2, 0.2, 0.14, 8, x, top + 0.2, z + 0.55, 0, 0, Math.PI / 2);
    }
    steel.box(0.2, 3.1, 0.2, -1.7, top - 0.3, z, 0, 0, 0.95);
    steel.box(0.2, 3.1, 0.2, 1.7, top - 0.3, z, 0, 0, -0.95);
    concrete.box(3.2, 1.4, 3.2, 0, ground + 0.9, z);
  }

  // ---------- 가로등, 망원경 ----------
  for (const lamp of world.lamps) {
    const y = lamp.z > 0 ? LOWER_Y : UPPER_Y;
    lampPole.cyl(0.05, 0.075, 3.3, 6, lamp.x, y + 1.65, lamp.z);
    lampPole.add(new THREE.ConeGeometry(0.32, 0.22, 4, 1).rotateY(Math.PI / 4), lamp.x, y + 3.78, lamp.z);
    lampGlow.box(0.32, 0.38, 0.32, lamp.x, y + 3.48, lamp.z);
  }
  for (const v of world.viewers) {
    steel.at(v.x, UPPER_Y, v.z, v.heading);
    steel.cyl(0.06, 0.09, 1.15, 6, 0, 0.575, 0);
    steel.box(0.36, 0.26, 0.44, 0, 1.26, 0.02, 0, 0.12);
    steel.cyl(0.07, 0.07, 0.1, 6, -0.09, 1.29, 0.27, 0, Math.PI / 2 + 0.12);
    steel.cyl(0.07, 0.07, 0.1, 6, 0.09, 1.29, 0.27, 0, Math.PI / 2 + 0.12);
  }
  steel.at();

  // ---------- 벤치와 안내판 ----------
  const bench = world.bench;
  wood.at(bench.x, UPPER_Y, bench.z, bench.heading);
  wood.box(1.7, 0.07, 0.5, 0, 0.425, 0.02).box(1.7, 0.4, 0.06, 0, 0.84, -0.25, 0, -0.14);
  woodDark.at(bench.x, UPPER_Y, bench.z, bench.heading);
  for (const x of [-0.72, 0.72]) {
    woodDark.box(0.08, 0.42, 0.44, x, 0.21, 0.02).box(0.07, 1.04, 0.07, x, 0.52, -0.25, 0, -0.14);
  }
  const signs: [Placed, number][] = [
    [world.signLower, LOWER_Y],
    [world.seasonBoard, LOWER_Y],
  ];
  for (const [sign, y] of signs) {
    woodDark.at(sign.x, y, sign.z, sign.heading);
    woodDark.box(0.12, 2.1, 0.12, -0.86, 1.05, 0).box(0.12, 2.1, 0.12, 0.86, 1.05, 0);
    woodDark.box(2.1, 0.06, 0.4, 0, 2.13, 0.15, 0, 0.5).box(2.1, 0.06, 0.4, 0, 2.13, -0.15, 0, -0.5);
    wood.at(sign.x, y, sign.z, sign.heading).box(1.62, 1.04, 0.07, 0, 1.36, 0);
  }

  // ---------- 줄 ----------
  const zs: number[] = [];
  for (let z = WHEEL_Z; z > -WHEEL_Z; z -= 3.2) zs.push(z);
  zs.push(DOCK_LOWER_Z, DOCK_UPPER_Z, ...PYLON_Z, -WHEEL_Z);
  zs.sort((a, b) => b - a);
  const linePoints: number[] = [];
  for (const x of [-LINE_X, LINE_X]) {
    const points = zs.map((z) => new THREE.Vector3(x, cableY(z), z));
    const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
    cable.add(new THREE.TubeGeometry(curve, points.length, 0.045, 4, false), 0, 0, 0);
    for (let i = 0; i < points.length - 1; i++) {
      linePoints.push(points[i].x, points[i].y, points[i].z, points[i + 1].x, points[i + 1].y, points[i + 1].z);
    }
  }
  // 가는 줄은 멀리서 화면 한 칸보다 얇아져 끊겨 보이므로, 같은 자리에 선을 한 번 더 긋는다.
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(linePoints, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: "#3B3F47" });
  const lines = new THREE.LineSegments(lineGeo, lineMat);

  // ---------- 큰 바퀴 ----------
  const wheel = new Batch();
  wheel.add(new THREE.TorusGeometry(LINE_X, 0.16, 4, 20).rotateX(Math.PI / 2), 0, 0, 0);
  for (let i = 0; i < 3; i++) wheel.box(LINE_X * 2 - 0.2, 0.12, 0.3, 0, 0, 0, (i * Math.PI) / 3);
  wheel.cyl(0.55, 0.55, 0.3, 8, 0, 0, 0);
  const wheelGeo = wheel.build();
  const wheelMat = flat("#D9A441");

  // ---------- 재질 ----------
  const gantryMat = flat("#8D969C");
  const railMat = flat("#EDE5D3");
  const wallMat = flat("#EFE6D2");
  const roofMat = flat("#4F6F78");
  const lampPoleMat = flat("#55616B");
  const lampGlowMat = flat("#FFE6BA", { emissive: "#FFC676", emissiveIntensity: 0.9 });
  const woodMat = flat(WOOD);
  const woodDarkMat = flat(WOOD_DARK);
  // 3인칭 카메라에는 벽 충돌이 없다. 승강장에서 카메라를 가릴 수 있는 것들은 가까워지면 비쳐 보이게 한다.
  enhanceFoliage(gantryMat, { fadeNear: 2.2, fadeFar: 4.5 });
  enhanceFoliage(railMat, { fadeNear: 1.4, fadeFar: 3 });
  enhanceFoliage(wallMat, { fadeNear: 3, fadeFar: 6 });
  enhanceFoliage(roofMat, { fadeNear: 3, fadeFar: 6 });
  enhanceFoliage(woodDarkMat, { fadeNear: 1.4, fadeFar: 3 });
  enhanceFoliage(lampPoleMat, { fadeNear: 2.5, fadeFar: 4.5 });
  enhanceFoliage(lampGlowMat, { fadeNear: 2.5, fadeFar: 4.5 });

  const parts: [Batch, THREE.Material, boolean, boolean][] = [
    [concrete, flat("#B8B0A3"), true, true],
    [deckA, flat("#C6AE8C"), false, true],
    [deckB, flat("#B9A07E"), false, true],
    [trim, flat("#8E7A62"), true, true],
    [rail, railMat, true, false],
    [gantry, gantryMat, true, false],
    [steel, flat("#7F8990"), true, false],
    [wall, wallMat, true, true],
    [roof, roofMat, true, false],
    [wood, woodMat, true, true],
    [woodDark, woodDarkMat, true, false],
    [glow, flat("#FFE6BA", { emissive: "#FFC676", emissiveIntensity: 0.9 }), false, false],
    [lampPole, lampPoleMat, true, false],
    [lampGlow, lampGlowMat, false, false],
    [cable, flat("#3B3F47"), false, false],
  ];
  const objects: THREE.Object3D[] = [lines];
  const disposables: { dispose(): void }[] = [lineGeo, lineMat, wheelGeo, wheelMat];
  for (const [batch, material, cast, receive] of parts) {
    const geometry = batch.build();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    objects.push(mesh);
    disposables.push(geometry, material);
  }

  const paint = (season: Season) => {
    roofMat.color.set(SEASON_LOOK[season].roof);
  };

  return { objects, wheelGeo, wheelMat, paint, dispose: () => disposables.forEach((d) => d.dispose()) };
}

type BoardKind = "station" | "lower" | "upper";

function drawBoard(texture: THREE.CanvasTexture, kind: BoardKind, display: string, body: string): void {
  const canvas = texture.image as HTMLCanvasElement;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  if (kind === "station") {
    ctx.fillStyle = "#2F4A3E";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#F7F0DC";
    ctx.textAlign = "center";
    ctx.font = `700 118px ${display}`;
    ctx.fillText("남산케이블카", w / 2, 142);
    texture.needsUpdate = true;
    return;
  }
  ctx.fillStyle = "#F2ECD6";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#C9BD98";
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.fillStyle = "#24382E";
  if (kind === "lower") {
    ctx.font = `700 80px ${display}`;
    ctx.fillText("타는 곳", 48, 122);
    ctx.fillStyle = "#4E6A58";
    ctx.font = `400 29px ${body}`;
    ctx.fillText("문 앞에 서면 탈 수 있어요", 52, 172);
    // 산을 오르는 줄과 객차를 선 몇 개로.
    ctx.strokeStyle = "#3F6B4F";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(70, 350);
    ctx.quadraticCurveTo(330, 318, 570, 214);
    ctx.stroke();
    ctx.fillStyle = "#C8452F";
    ctx.fillRect(238, 322, 66, 44);
    ctx.strokeStyle = "#24382E";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(271, 322);
    ctx.lineTo(271, 296);
    ctx.stroke();
    ctx.fillStyle = "#EBC56A";
    for (const [x, y] of [
      [70, 350],
      [570, 214],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, 13, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.font = `700 62px ${display}`;
    ctx.fillText("계절을 건너는 길", 48, 116);
    ctx.fillStyle = "#4E6A58";
    ctx.font = `400 29px ${body}`;
    ctx.fillText("같은 노을, 네 개의 남산", 52, 166);
    const seasons: [string, string][] = [
      ["봄", "#F1B5C6"],
      ["여름", "#4E8F52"],
      ["가을", "#D9772E"],
      ["겨울", "#C9D6E8"],
    ];
    seasons.forEach(([label, fill], i) => {
      const x = 110 + i * 140;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(x, 262, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#24382E";
      ctx.textAlign = "center";
      ctx.font = `400 30px ${body}`;
      ctx.fillText(label, x, 350);
    });
  }
  texture.needsUpdate = true;
}

/** 간판과 안내판의 글씨. 글꼴 파일을 따로 싣지 않고 화면에 이미 불러온 글꼴로 그린다. */
function useBoardTexture(kind: BoardKind): THREE.CanvasTexture | null {
  const texture = useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = kind === "station" ? 1024 : 640;
    canvas.height = kind === "station" ? 200 : 400;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }, [kind]);

  useEffect(() => {
    if (!texture) return;
    const styles = getComputedStyle(document.documentElement);
    const display = styles.getPropertyValue("--font-round").trim() || "sans-serif";
    const body = styles.getPropertyValue("--font-sans-kr").trim() || "sans-serif";
    let cancelled = false;
    drawBoard(texture, kind, display, body);
    // 글꼴이 늦게 도착하면 한 번 더 그린다.
    document.fonts
      .load(`700 80px ${display}`, "남산케이블카 타는 곳 계절을 건너는 길")
      .then(() => document.fonts.load(`400 29px ${body}`, "문 앞에 서면 탈 수 있어요 봄 여름 가을 겨울"))
      .then(() => {
        if (!cancelled) drawBoard(texture, kind, display, body);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [texture, kind]);

  useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}

function BoardFace({ kind, position, heading, size }: { kind: BoardKind; position: [number, number, number]; heading: number; size: [number, number] }) {
  const texture = useBoardTexture(kind);
  return (
    <mesh position={position} rotation={[0, heading, 0]}>
      <planeGeometry args={size} />
      <meshLambertMaterial map={texture} color={texture ? "#ffffff" : "#F2ECD6"} />
    </mesh>
  );
}

function signFace(sign: Placed, y: number): [number, number, number] {
  return [sign.x + Math.sin(sign.heading) * 0.04, y + 1.36, sign.z + Math.cos(sign.heading) * 0.04];
}

export function Stations({
  world,
  wheelLower,
  wheelUpper,
}: {
  world: CablecarWorld;
  wheelLower: RefObject<THREE.Mesh | null>;
  wheelUpper: RefObject<THREE.Mesh | null>;
}) {
  const built = useMemo(() => buildStations(world), [world]);
  useSeasonPaint(built.paint);
  useEffect(() => built.dispose, [built]);

  return (
    <group>
      {built.objects.map((object, i) => (
        <primitive key={i} object={object} />
      ))}
      <mesh ref={wheelLower} geometry={built.wheelGeo} material={built.wheelMat} position={[0, LOWER_Y + HANG, WHEEL_Z]} castShadow />
      <mesh ref={wheelUpper} geometry={built.wheelGeo} material={built.wheelMat} position={[0, UPPER_Y + HANG, -WHEEL_Z]} castShadow />
      <BoardFace kind="station" position={[0, LOWER_Y + 2.85, 134.25]} heading={Math.PI} size={[5.2, 1.02]} />
      <BoardFace kind="lower" position={signFace(world.signLower, LOWER_Y)} heading={world.signLower.heading} size={[1.52, 0.95]} />
      <BoardFace kind="upper" position={signFace(world.seasonBoard, LOWER_Y)} heading={world.seasonBoard.heading} size={[1.52, 0.95]} />
    </group>
  );
}
