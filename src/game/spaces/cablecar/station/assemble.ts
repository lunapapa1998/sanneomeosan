import * as THREE from "three";
import { enhanceFoliage } from "@/game/core/instancing";
import { faceted } from "@/game/core/shapes";
import { Batch, flat } from "../build";
import { Kit } from "../kit";
import { SEASON_LOOK, type Season } from "../seasons";
import { cableY, DOCK_LOWER_Z, DOCK_UPPER_Z, LINE_X, LOWER_Y, PYLON_Z, UPPER_Y, WHEEL_Z, type CablecarWorld } from "../world";
import { buildLowerBuildings, buildUpperBuildings } from "./buildings";
import { bench, lamp, signStand, viewer } from "./furniture";
import { buildBullWheel, buildGantry } from "./gantry";
import { buildDeck, buildRailings } from "./platform";
import { buildPylon } from "./pylon";
import { ropeGeometry } from "./rope";

/**
 * 18차 디자인 보완(승강장·철탑): 두 승강장과 철탑, 줄을 재질별로 모아 메시로 만든다.
 * 꼭짓점마다 색을 칠하는 Kit(kit.ts)을 써서, 예전에는 색마다 따로 그리던 것(재질 15개)을
 * "카메라 가까이에서 얼마나 일찍 비쳐 보이는가"로만 나눈다. 그리기 호출은 예전보다 적다.
 * - solid: 바닥, 테두리, 건물의 콘크리트, 기초(비치지 않는다)
 * - fine: 난간, 벤치, 망원경, 안내판 받침(1.4~3m 에서 비친다: 예전 난간·짙은 나무와 같다)
 * - frame: 문형 구조, 구동부, 가로등(2.2~4.5m: 예전 문형 기둥과 같다)
 * - house: 대합실과 작은 집의 벽·창틀·문·물받이(3~6m: 예전 벽과 같다)
 * - roof: 지붕(계절마다 재질의 색이 바뀐다. 3~6m)
 * - pylon: 철탑(1~2.2m. 기본 탑승 구도에서는 비치지 않고, 시점을 돌려 카메라가 철탑 머리를 지날 때만 비친다)
 * - glow / lampGlow: 빛나는 창과 등롱, cable: 줄, 큰 바퀴 두 개(돌아간다)
 */

export interface StationAssets {
  objects: THREE.Object3D[];
  wheelGeo: THREE.BufferGeometry;
  wheelMat: THREE.Material;
  paint: (season: Season) => void;
  dispose: () => void;
  /** 성능 기록용: 메시 수와 삼각형 수 */
  stats: { meshes: number; triangles: number; wheelTriangles: number };
}

function triangles(g: THREE.BufferGeometry): number {
  return (g.index ? g.index.count : g.getAttribute("position").count) / 3;
}

export function buildStationAssets(world: CablecarWorld): StationAssets {
  const solid = new Kit();
  const fine = new Kit();
  const frame = new Kit();
  const house = new Kit();
  const roof = new Kit();
  const pylon = new Kit();
  const glow = new Batch();
  const lampGlow = new Batch();

  // ---------- 승강장 두 곳 ----------
  buildDeck(solid, 1, LOWER_Y, 41);
  buildDeck(solid, -1, UPPER_Y, 73);
  buildRailings(fine, 1, LOWER_Y, 5.6);
  buildRailings(fine, -1, UPPER_Y, 0);
  buildGantry(frame, 1, LOWER_Y);
  buildGantry(frame, -1, UPPER_Y);
  buildLowerBuildings(solid, house, roof, glow);
  buildUpperBuildings(solid, house, roof, glow);

  // ---------- 시설 ----------
  for (const l of world.lamps) lamp(frame, lampGlow, l.x, l.z > 0 ? LOWER_Y : UPPER_Y, l.z);
  for (const v of world.viewers) viewer(fine, v, UPPER_Y);
  bench(fine, world.bench, UPPER_Y);
  signStand(fine, solid, world.signLower, LOWER_Y);
  signStand(fine, solid, world.seasonBoard, LOWER_Y);

  // ---------- 철탑 ----------
  for (const z of PYLON_Z) buildPylon(pylon, solid, z);

  // ---------- 줄 ----------
  const zs: number[] = [];
  for (let z = WHEEL_Z; z > -WHEEL_Z; z -= 3.2) zs.push(z);
  zs.push(DOCK_LOWER_Z, DOCK_UPPER_Z, ...PYLON_Z, -WHEEL_Z);
  zs.sort((a, b) => b - a);
  const cableGeo = ropeGeometry(zs, 0.045, 4);
  const cableMat = flat("#3B3F47");
  // 가는 줄은 멀리서 화면 한 칸보다 얇아져 끊겨 보이므로, 같은 자리에 선을 한 번 더 긋는다.
  const linePoints: number[] = [];
  for (const x of [-LINE_X, LINE_X]) {
    for (let i = 0; i < zs.length - 1; i++) linePoints.push(x, cableY(zs[i]), zs[i], x, cableY(zs[i + 1]), zs[i + 1]);
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(linePoints, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: "#3B3F47" });
  const lines = new THREE.LineSegments(lineGeo, lineMat);

  // ---------- 큰 바퀴 ----------
  const wheelGeo = buildBullWheel();
  const wheelMat = faceted("#ffffff");

  // ---------- 재질 ----------
  const solidMat = faceted("#ffffff");
  const fineMat = faceted("#ffffff");
  const frameMat = faceted("#ffffff");
  const houseMat = faceted("#ffffff");
  const roofMat = faceted(SEASON_LOOK.winter.roof);
  const pylonMat = faceted("#ffffff");
  const glowMat = flat("#FFE6BA", { emissive: "#FFC676", emissiveIntensity: 0.9 });
  const lampGlowMat = flat("#FFE6BA", { emissive: "#FFC676", emissiveIntensity: 0.9 });
  // 3인칭 카메라에는 벽 충돌이 없다. 승강장에서 카메라를 가릴 수 있는 것들은 가까워지면 비쳐 보이게 한다.
  enhanceFoliage(fineMat, { fadeNear: 1.4, fadeFar: 3 });
  enhanceFoliage(frameMat, { fadeNear: 2.2, fadeFar: 4.5 });
  enhanceFoliage(lampGlowMat, { fadeNear: 2.2, fadeFar: 4.5 });
  enhanceFoliage(houseMat, { fadeNear: 3, fadeFar: 6 });
  enhanceFoliage(roofMat, { fadeNear: 3, fadeFar: 6 });
  enhanceFoliage(pylonMat, { fadeNear: 1, fadeFar: 2.2 });

  const parts: [THREE.BufferGeometry, THREE.Material, boolean, boolean][] = [
    [solid.build(), solidMat, true, true],
    [fine.build(), fineMat, true, false],
    [frame.build(), frameMat, true, false],
    [house.build(), houseMat, true, true],
    [roof.build(), roofMat, true, false],
    [pylon.build(), pylonMat, true, false],
    [glow.build(), glowMat, false, false],
    [lampGlow.build(), lampGlowMat, false, false],
    [cableGeo, cableMat, false, false],
  ];
  const objects: THREE.Object3D[] = [lines];
  const disposables: { dispose(): void }[] = [lineGeo, lineMat, wheelGeo, wheelMat];
  let tris = 0;
  for (const [geometry, material, cast, receive] of parts) {
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    objects.push(mesh);
    disposables.push(geometry, material);
    tris += triangles(geometry);
  }

  const paint = (season: Season) => {
    roofMat.color.set(SEASON_LOOK[season].roof);
  };

  return {
    objects,
    wheelGeo,
    wheelMat,
    paint,
    dispose: () => disposables.forEach((d) => d.dispose()),
    stats: { meshes: parts.length, triangles: tris, wheelTriangles: triangles(wheelGeo) },
  };
}
