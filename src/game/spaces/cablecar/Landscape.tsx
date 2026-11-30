"use client";

import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { buildInstanced, enhanceFoliage, swayClock } from "@/game/core/instancing";
import { useSeasonPaint } from "./build";
import { SEASON_LOOK, type Season, type SeasonLook } from "./seasons";
import type { CablecarWorld, TreeSpec } from "./world";

/**
 * 남산 비탈과 숲. 케이블카에서 내려다보는 풍경의 대부분이다.
 * 나무는 같은 모양을 인스턴스로 수백 번 그리고, 계절이 바뀌면 인스턴스의 색과 크기만 고친다.
 */

interface Leaf {
  tree: TreeSpec;
  /** 0 아래 덩어리, 1 위 덩어리(겨울에 눈이 얹힌다). */
  tier: 0 | 1;
  /** 멀리 있어 덩어리 하나로 줄인 나무. */
  solo: boolean;
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  spin: number;
}

interface Trunk {
  tree: TreeSpec;
  height: number;
  radius: number;
}

const tmp = new THREE.Color();

function leafColor(look: SeasonLook, leaf: Leaf, out: THREE.Color): void {
  const t = leaf.tree;
  let palette = t.kind === 0 ? look.evergreen : t.kind === 2 ? look.cherry : look.leaf;
  if (look.cap.length > 0) {
    // 겨울: 위 덩어리에는 눈이 얹히고, 잎이 진 활엽수 일부와 먼 나무의 여럿도 하얗게 덮인다.
    const snowy =
      leaf.tier === 1 || (leaf.solo ? t.tint < (t.kind === 0 ? 0.45 : 0.7) : t.kind !== 0 && t.tint < 0.35);
    if (snowy) palette = look.cap;
  }
  if (palette === look.evergreen) {
    out.set(palette[0]).lerp(tmp.set(palette[1]), t.tint);
  } else {
    out.set(palette[Math.floor(t.tint * 7.31 + leaf.tier * 1.7) % palette.length]);
  }
  // 같은 색이라도 나무마다 조금씩 밝기가 다르다.
  out.multiplyScalar(0.93 + ((t.tint * 13.7) % 1) * 0.14);
}

function buildForest(world: CablecarWorld) {
  const trunks: Trunk[] = [];
  const blobs: Leaf[] = [];
  const cones: Leaf[] = [];
  for (const tree of world.trees) {
    const s = tree.scale;
    const { x, y, z, spin } = tree;
    if (tree.kind === 0) {
      if (tree.near) {
        trunks.push({ tree, height: 1.6 * s, radius: 0.2 * s });
        cones.push({ tree, tier: 0, solo: false, x, y: y + 1.0 * s, z, sx: 1.9 * s, sy: 3.7 * s, sz: 1.9 * s, spin });
        cones.push({ tree, tier: 1, solo: false, x, y: y + 3.3 * s, z, sx: 1.35 * s, sy: 3.6 * s, sz: 1.35 * s, spin: spin + 0.5 });
      } else {
        cones.push({ tree, tier: 0, solo: true, x, y: y - 0.5, z, sx: 3.1 * s, sy: 9.4 * s, sz: 3.1 * s, spin });
      }
    } else if (tree.near) {
      trunks.push({ tree, height: 3.1 * s, radius: 0.24 * s });
      blobs.push({ tree, tier: 0, solo: false, x, y: y + 4.3 * s, z, sx: 2.55 * s, sy: 2.1 * s, sz: 2.55 * s, spin });
      // 절반쯤은 덩어리를 하나 더 얹어 모양을 다르게 한다.
      if ((tree.tint * 5.3) % 1 > 0.48) {
        blobs.push({
          tree,
          tier: 1,
          solo: false,
          x: x + Math.cos(spin) * 1.45 * s,
          y: y + 5.0 * s,
          z: z + Math.sin(spin) * 1.45 * s,
          sx: 1.75 * s,
          sy: 1.4 * s,
          sz: 1.75 * s,
          spin: spin + 1,
        });
      }
    } else {
      blobs.push({ tree, tier: 0, solo: true, x, y: y + 1.5 * s, z, sx: 3.9 * s, sy: 3.0 * s, sz: 3.9 * s, spin });
    }
  }

  const trunkGeo = new THREE.CylinderGeometry(0.6, 1, 1, 5, 1, true);
  trunkGeo.translate(0, 0.5, 0);
  const blobGeo = new THREE.IcosahedronGeometry(1, 0);
  const coneGeo = new THREE.ConeGeometry(1, 1, 6, 1, true);
  coneGeo.translate(0, 0.5, 0);

  const trunkMat = new THREE.MeshLambertMaterial({ flatShading: true });
  const blobMat = new THREE.MeshLambertMaterial({ flatShading: true });
  const coneMat = new THREE.MeshLambertMaterial({ flatShading: true });
  // 승강장 뒤 비탈의 나무가 카메라를 가리면 비쳐 보이게 한다.
  enhanceFoliage(trunkMat, { fadeNear: 2.5, fadeFar: 5 });
  enhanceFoliage(blobMat, { sway: 0.02, fadeNear: 2.5, fadeFar: 5, shade: { bottom: 0.74, top: 1.1, from: -0.85, to: 0.9 } });
  enhanceFoliage(coneMat, { sway: 0.012, fadeNear: 2.5, fadeFar: 5, shade: { bottom: 0.8, top: 1.08, from: 0.05, to: 1 } });

  const placeLeaf = (leaf: Leaf, _i: number, d: THREE.Object3D) => {
    d.position.set(leaf.x, leaf.y, leaf.z);
    d.rotation.set(0, leaf.spin, 0);
    d.scale.set(leaf.sx, leaf.sy, leaf.sz);
  };
  const trunkMesh = buildInstanced(
    trunkGeo,
    trunkMat,
    trunks,
    (t, _i, d) => {
      d.position.set(t.tree.x, t.tree.y - 0.3, t.tree.z);
      d.rotation.set(0, t.tree.spin, 0);
      d.scale.set(t.radius, t.height + 0.3, t.radius);
    },
    { castShadow: true },
  );
  const blobMesh = buildInstanced(blobGeo, blobMat, blobs, placeLeaf, { castShadow: true });
  const coneMesh = buildInstanced(coneGeo, coneMat, cones, placeLeaf, { castShadow: true });

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  /** 잎의 색과 풍성함을 계절에 맞게 고친다. */
  const paintLeaves = (mesh: THREE.InstancedMesh, leaves: Leaf[], look: SeasonLook) => {
    for (let i = 0; i < leaves.length; i++) {
      const leaf = leaves[i];
      // 늘푸른나무는 계절이 바뀌어도 크기가 같다.
      const k = leaf.tree.kind === 0 ? 1 : look.canopy;
      dummy.position.set(leaf.x, leaf.y, leaf.z);
      dummy.rotation.set(0, leaf.spin, 0);
      dummy.scale.set(leaf.sx * k, leaf.sy * k, leaf.sz * k);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      leafColor(look, leaf, color);
      mesh.setColorAt(i, color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };

  // ---------- 땅 ----------
  const terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const terrainMesh = new THREE.Mesh(world.terrain, terrainMat);
  // 산이 드리우는 큰 그림자는 그림자 범위 밖에서 끊겨 보이므로, 땅은 그림자를 받기만 한다.
  terrainMesh.receiveShadow = true;
  const colorAttr = world.terrain.getAttribute("color") as THREE.BufferAttribute;
  const faces = world.terrainFaces;
  const A = new THREE.Color();
  const B = new THREE.Color();
  const STEEP = new THREE.Color();
  const CITY = new THREE.Color();
  const paintTerrain = (look: SeasonLook) => {
    A.set(look.groundA);
    B.set(look.groundB);
    STEEP.set(look.steep);
    CITY.set(look.cityGround);
    const count = faces.length / 4;
    for (let f = 0; f < count; f++) {
      const foot = faces[f * 4 + 2];
      color
        .copy(A)
        .lerp(B, faces[f * 4])
        .lerp(STEEP, faces[f * 4 + 1] * 0.75)
        .lerp(CITY, foot)
        // 산자락은 도시 바닥과 같은 색으로 이어져야 하므로 얼룩을 줄인다.
        .multiplyScalar(1 + (faces[f * 4 + 3] - 1) * (1 - foot));
      for (let q = 0; q < 3; q++) colorAttr.setXYZ(f * 3 + q, color.r, color.g, color.b);
    }
    colorAttr.needsUpdate = true;
  };

  const paint = (season: Season) => {
    const look = SEASON_LOOK[season];
    paintLeaves(blobMesh, blobs, look);
    paintLeaves(coneMesh, cones, look);
    trunkMat.color.set(look.trunk);
    paintTerrain(look);
  };

  const dispose = () => {
    for (const mesh of [trunkMesh, blobMesh, coneMesh]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
    terrainMat.dispose();
  };

  return { objects: [terrainMesh, trunkMesh, blobMesh, coneMesh] as THREE.Object3D[], paint, dispose };
}

export function Landscape({ world }: { world: CablecarWorld }) {
  const built = useMemo(() => buildForest(world), [world]);
  useSeasonPaint(built.paint);
  useEffect(() => built.dispose, [built]);

  useFrame((_, dt) => {
    swayClock.value += dt;
  });

  return (
    <group>
      {built.objects.map((object, i) => (
        <primitive key={i} object={object} />
      ))}
    </group>
  );
}
