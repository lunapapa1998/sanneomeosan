"use client";

import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildInstanced, enhanceFoliage, swayClock } from "@/game/core/instancing";
import type { DullegilWorld, TreeSpec } from "./world";

interface Part {
  tree: TreeSpec;
  /** 나무 기준 위치(크기 1일 때). */
  local: [number, number, number];
  scale: [number, number, number];
  color: THREE.Color;
  spin: number;
}

const PINE_DARK = new THREE.Color("#3F6C4E");
const PINE_LIGHT = new THREE.Color("#5A8D62");
const LEAF = ["#6E9F63", "#84B271", "#5F9159", "#98BF7D"].map((c) => new THREE.Color(c));
const CONIFER_DARK = new THREE.Color("#3C6349");
const CONIFER_LIGHT = new THREE.Color("#4F7C58");
const TRUNK_PINE = new THREE.Color("#96624B");
const TRUNK_LEAF = new THREE.Color("#7A6450");
// 계절을 느끼게 하는 나무: 붉은 단풍나무와 연분홍 벚나무. 숲의 침대 둘레에만 심는다.
// 남산둘레길은 늦봄의 오전이다. 예전의 단풍색을 새잎의 연두로 바꿔 벚꽃과 한 계절로 맞췄다(사계절은 케이블카가 맡는다).
const MAPLE_A = new THREE.Color("#9CC46F");
const MAPLE_B = new THREE.Color("#B9D584");
const CHERRY_A = new THREE.Color("#F1C9D2");
const CHERRY_B = new THREE.Color("#E8AEBF");
const TRUNK_DARK = new THREE.Color("#5E4A44");

function placePart(part: Part, dummy: THREE.Object3D, treeMatrix: THREE.Matrix4, local: THREE.Matrix4) {
  const t = part.tree;
  dummy.position.set(t.x, t.y - 0.15, t.z);
  dummy.rotation.set(0, t.heading, t.lean);
  dummy.scale.set(1, 1, 1);
  dummy.updateMatrix();
  treeMatrix.copy(dummy.matrix);
  dummy.position.set(part.local[0] * t.scale, part.local[1] * t.scale, part.local[2] * t.scale);
  dummy.rotation.set(0, part.spin, 0);
  dummy.scale.set(part.scale[0] * t.scale, part.scale[1] * t.scale, part.scale[2] * t.scale);
  dummy.updateMatrix();
  local.multiplyMatrices(treeMatrix, dummy.matrix);
  local.decompose(dummy.position, dummy.quaternion, dummy.scale);
}

export function Forest({ world }: { world: DullegilWorld }) {
  const meshes = useMemo(() => {
    const trunks: Part[] = [];
    const blobs: Part[] = [];
    const cones: Part[] = [];
    const tmp = new THREE.Color();

    for (const tree of world.trees) {
      const spin = tree.heading * 3.1;
      if (tree.type === 0) {
        // 소나무: 줄기가 길고 잎이 높이 달려서, 길 위를 걷는 카메라가 그 아래로 지나간다.
        trunks.push({ tree, local: [0, 0, 0], scale: [0.2, 4.7, 0.2], color: TRUNK_PINE, spin: 0 });
        const c = tmp.copy(PINE_DARK).lerp(PINE_LIGHT, tree.tint).clone();
        const c2 = tmp.copy(PINE_DARK).lerp(PINE_LIGHT, Math.min(1, tree.tint + 0.3)).clone();
        blobs.push({ tree, local: [0, 4.5, 0], scale: [2.05, 0.62, 2.05], color: c, spin });
        blobs.push({ tree, local: [0.55, 5.3, 0.2], scale: [1.5, 0.56, 1.5], color: c2, spin: spin + 1 });
        blobs.push({ tree, local: [-0.25, 6.0, -0.1], scale: [1.02, 0.5, 1.02], color: c, spin: spin + 2 });
      } else if (tree.type === 1) {
        trunks.push({ tree, local: [0, 0, 0], scale: [0.23, 2.5, 0.23], color: TRUNK_LEAF, spin: 0 });
        const c = LEAF[Math.floor(tree.tint * LEAF.length) % LEAF.length];
        const c2 = LEAF[(Math.floor(tree.tint * LEAF.length) + 1) % LEAF.length];
        blobs.push({ tree, local: [0, 3.45, 0], scale: [1.8, 1.55, 1.8], color: c, spin });
        blobs.push({ tree, local: [0.75, 2.9, 0.3], scale: [1.12, 1.0, 1.12], color: c2, spin: spin + 1 });
        if (tree.scale > 1.2) {
          blobs.push({ tree, local: [-0.7, 3.0, -0.45], scale: [1.0, 0.92, 1.0], color: c, spin: spin + 2 });
        }
      } else if (tree.type === 3 || tree.type === 4) {
        trunks.push({ tree, local: [0, 0, 0], scale: [0.2, 3.1, 0.2], color: TRUNK_DARK, spin: 0 });
        const a = tree.type === 3 ? MAPLE_A : CHERRY_A;
        const b = tree.type === 3 ? MAPLE_B : CHERRY_B;
        const c = tmp.copy(a).lerp(b, tree.tint).clone();
        const c2 = tmp.copy(a).lerp(b, 1 - tree.tint).clone();
        blobs.push({ tree, local: [0, 3.9, 0], scale: [1.95, 1.15, 1.95], color: c, spin });
        blobs.push({ tree, local: [0.85, 3.35, 0.35], scale: [1.22, 0.88, 1.22], color: c2, spin: spin + 1 });
        blobs.push({ tree, local: [-0.75, 3.45, -0.45], scale: [1.12, 0.84, 1.12], color: c, spin: spin + 2 });
      } else {
        trunks.push({ tree, local: [0, 0, 0], scale: [0.17, 1.4, 0.17], color: TRUNK_LEAF, spin: 0 });
        const c = tmp.copy(CONIFER_DARK).lerp(CONIFER_LIGHT, tree.tint).clone();
        cones.push({ tree, local: [0, 1.05, 0], scale: [1.55, 2.0, 1.55], color: c, spin });
        cones.push({ tree, local: [0, 2.25, 0], scale: [1.2, 1.8, 1.2], color: c, spin: spin + 0.5 });
        cones.push({ tree, local: [0, 3.35, 0], scale: [0.86, 1.6, 0.86], color: c, spin: spin + 1 });
      }
    }

    const treeMatrix = new THREE.Matrix4();
    const local = new THREE.Matrix4();
    const place = (part: Part, _i: number, dummy: THREE.Object3D, color: THREE.Color) => {
      placePart(part, dummy, treeMatrix, local);
      color.copy(part.color);
    };

    const trunkGeo = new THREE.CylinderGeometry(0.62, 1, 1, 6, 1);
    trunkGeo.translate(0, 0.5, 0);
    const blobGeo = new THREE.IcosahedronGeometry(1, 0);
    const coneGeo = new THREE.ConeGeometry(1, 1, 6, 1);
    coneGeo.translate(0, 0.5, 0);

    const trunkMat = new THREE.MeshLambertMaterial({ flatShading: true });
    // 잎은 빛이 조금 비쳐 들기 때문에 아랫면도 새까맣지 않다. 은은한 자체 밝기로 흉내 낸다.
    const blobMat = new THREE.MeshLambertMaterial({ flatShading: true, emissive: "#2E5233", emissiveIntensity: 0.3 });
    const coneMat = new THREE.MeshLambertMaterial({ flatShading: true });
    enhanceFoliage(trunkMat, { fadeNear: 5, fadeFar: 7 });
    enhanceFoliage(blobMat, { sway: 0.03, fadeNear: 5, fadeFar: 7, shade: { bottom: 0.74, top: 1.1, from: -0.85, to: 0.9 } });
    enhanceFoliage(coneMat, { sway: 0.018, fadeNear: 5, fadeFar: 7, shade: { bottom: 0.8, top: 1.08, from: 0.05, to: 1 } });

    // 덤불·바위·풀·꽃
    const bushGeo = new THREE.IcosahedronGeometry(1, 0);
    const bushMat = new THREE.MeshLambertMaterial({ flatShading: true });
    enhanceFoliage(bushMat, { sway: 0.012, fadeNear: 1.6, fadeFar: 3.6, shade: { bottom: 0.8, top: 1.08, from: -0.8, to: 0.8 } });
    const BUSH_A = new THREE.Color("#5F9159");
    const BUSH_B = new THREE.Color("#82AE6C");

    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshLambertMaterial({ flatShading: true });
    const ROCK_A = new THREE.Color("#ABAB9E");
    const ROCK_B = new THREE.Color("#8E9189");

    const blade = (h: number, tilt: number, turn: number) => {
      const g = new THREE.ConeGeometry(0.06, h, 4, 1);
      g.translate(0, h / 2, 0);
      g.rotateZ(tilt);
      g.rotateY(turn);
      return g;
    };
    const tuftGeo = mergeGeometries([blade(0.5, 0, 0), blade(0.38, 0.45, 0.4), blade(0.42, -0.4, 2.2), blade(0.3, 0.5, 4.1)]);
    const grassMat = new THREE.MeshLambertMaterial({ flatShading: true });
    enhanceFoliage(grassMat, { sway: 0.09, fade: false });
    const GRASS_A = new THREE.Color("#7FAE66");
    const GRASS_B = new THREE.Color("#A8C97F");

    const flowerGeo = new THREE.OctahedronGeometry(0.055, 0);
    const flowerMat = new THREE.MeshLambertMaterial({ flatShading: true });
    const FLOWER = ["#F7F3E3", "#F2D27E", "#EDBBC6", "#C9B8E0"].map((c) => new THREE.Color(c));

    const list = [
      buildInstanced(trunkGeo, trunkMat, trunks, place, { castShadow: true }),
      buildInstanced(blobGeo, blobMat, blobs, place, { castShadow: true }),
      buildInstanced(coneGeo, coneMat, cones, place, { castShadow: true }),
      buildInstanced(
        bushGeo,
        bushMat,
        world.bushes,
        (b, _i, d, c) => {
          d.position.set(b.x, b.y + 0.28 * b.scale, b.z);
          d.rotation.set(0, b.heading, 0);
          d.scale.set(b.scale, b.scale * 0.72, b.scale);
          c.copy(BUSH_A).lerp(BUSH_B, b.tint);
        },
        { castShadow: true },
      ),
      buildInstanced(
        rockGeo,
        rockMat,
        world.rocks,
        (r, _i, d, c) => {
          d.position.set(r.x, r.y + 0.12 * r.scale, r.z);
          d.rotation.set(r.tint, r.heading, 0);
          d.scale.set(r.scale, r.scale * 0.62, r.scale * 0.88);
          c.copy(ROCK_A).lerp(ROCK_B, r.tint);
        },
        { castShadow: true, receiveShadow: true },
      ),
      buildInstanced(tuftGeo, grassMat, world.grass, (g, _i, d, c) => {
        d.position.set(g.x, g.y - 0.02, g.z);
        d.rotation.set(0, g.heading, 0);
        d.scale.set(g.scale, g.scale, g.scale);
        c.copy(GRASS_A).lerp(GRASS_B, g.tint);
      }),
      buildInstanced(flowerGeo, flowerMat, world.flowers, (f, _i, d, c) => {
        d.position.set(f.x, f.y + 0.24 * f.scale, f.z);
        d.rotation.set(0, f.heading, 0);
        d.scale.set(f.scale, f.scale, f.scale);
        c.copy(FLOWER[Math.floor(f.tint * FLOWER.length) % FLOWER.length]);
      }),
    ];
    return list;
  }, [world]);

  useEffect(() => {
    return () => {
      for (const m of meshes) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
        m.dispose();
      }
    };
  }, [meshes]);

  useFrame((_, dt) => {
    swayClock.value += dt;
  });

  return (
    <group>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </group>
  );
}
