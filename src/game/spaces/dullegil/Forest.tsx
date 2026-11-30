"use client";

import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { buildInstanced, enhanceFoliage, swayClock } from "@/game/core/instancing";
import { faceted } from "@/game/core/shapes";
import { useGame } from "@/game/core/store";
import { TREE_VARIANTS, treeGeometry, treeMaterial, type TreeDetail, type TreeKind } from "@/game/core/trees";
import { bushGeometry, flowerGeometry, grassGeometry, rockGeometry } from "./models/scatter";
import type { DullegilWorld, ScatterSpec, TreeSpec } from "./world";

/**
 * 남산둘레길의 숲: 나무, 덤불, 바위, 풀, 들꽃.
 * 18차 디자인 보완(실제 조형 개선): 나무는 공통 도구(core/trees)의 모양을 쓴다. 휘어진 줄기와 뿌리, 가지, 여러 덩어리의 수관.
 * 나무의 자리·크기·종류(world.ts)는 그대로이고 모양만 바꿨다. 그래서 충돌과 걷는 길, 쉼터 둘레의 빈터가 예전과 같다.
 *
 * 그리기: 같은 종류·같은 변형의 나무를 한 인스턴스 묶음으로 그린다(줄기 하나, 잎 하나).
 * 변형은 나무의 자리로 정한다(난수 순서를 건드리지 않아 숲의 배치가 바뀌지 않는다).
 * 낮은 화질(휴대전화, 자동으로 낮아진 경우)에서는 잎 뭉치를 성기게 빚은 모양을 쓴다.
 */

const KIND: Record<TreeSpec["type"], TreeKind> = { 0: "pine", 1: "leaf", 2: "fir", 3: "spread", 4: "spread" };
const FAR_VARIANTS: Record<TreeKind, number> = { pine: 2, leaf: 2, spread: 1, fir: 1 };

const PINE_DARK = new THREE.Color("#3F6C4E");
const PINE_LIGHT = new THREE.Color("#5A8D62");
const LEAF = ["#6E9F63", "#84B271", "#5F9159", "#98BF7D"].map((c) => new THREE.Color(c));
const CONIFER_DARK = new THREE.Color("#3A6248");
const CONIFER_LIGHT = new THREE.Color("#4E7B57");
const TRUNK_PINE = new THREE.Color("#96624B");
const TRUNK_LEAF = new THREE.Color("#7A6450");
const TRUNK_FIR = new THREE.Color("#6A5446");
// 계절을 느끼게 하는 나무: 붉은 단풍나무와 연분홍 벚나무. 숲의 침대 둘레에만 심는다.
// 남산둘레길은 늦봄의 오전이다. 예전의 단풍색을 새잎의 연두로 바꿔 벚꽃과 한 계절로 맞췄다(사계절은 케이블카가 맡는다).
const MAPLE_A = new THREE.Color("#9CC46F");
const MAPLE_B = new THREE.Color("#B9D584");
const CHERRY_A = new THREE.Color("#F1C9D2");
const CHERRY_B = new THREE.Color("#E8AEBF");
const TRUNK_DARK = new THREE.Color("#5E4A44");

const BUSH_A = new THREE.Color("#5F9159");
const BUSH_B = new THREE.Color("#82AE6C");
const ROCK_A = new THREE.Color("#ABAB9E");
const ROCK_B = new THREE.Color("#8E9189");
const GRASS_A = new THREE.Color("#7FAE66");
const GRASS_B = new THREE.Color("#A8C97F");
const FLOWER = ["#F7F3E3", "#F2D27E", "#EDBBC6", "#C9B8E0"].map((c) => new THREE.Color(c));

/** 위치로 정해지는 0..1 의 값. 나무의 변형과 키의 차이를 고른다(새로 고쳐도 같은 나무는 같은 모양). */
function hash(a: number, b: number): number {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/** 종류마다의 줄기 색(도형에 굽는다). 소나무는 위로 갈수록 붉어지는 색조가 이 색에 곱해진다. */
const BARK: Record<TreeKind, THREE.Color> = { pine: TRUNK_PINE, leaf: TRUNK_LEAF, fir: TRUNK_FIR, spread: TRUNK_DARK };

function leafColor(tree: TreeSpec, out: THREE.Color): THREE.Color {
  switch (tree.type) {
    case 0:
      return out.copy(PINE_DARK).lerp(PINE_LIGHT, tree.tint);
    case 1: {
      const k = tree.tint * LEAF.length;
      const i = Math.floor(k) % LEAF.length;
      return out.copy(LEAF[i]).lerp(LEAF[(i + 1) % LEAF.length], k - Math.floor(k));
    }
    case 2:
      return out.copy(CONIFER_DARK).lerp(CONIFER_LIGHT, tree.tint);
    case 3:
      return out.copy(MAPLE_A).lerp(MAPLE_B, tree.tint);
    default:
      return out.copy(CHERRY_A).lerp(CHERRY_B, tree.tint);
  }
}

/** 나무 한 그루의 자리: 뿌리를 땅에 조금 묻고, 방향·기울기·크기를 준다. 키는 나무마다 ±6% 다르다. */
function placeTree(tree: TreeSpec, dummy: THREE.Object3D): void {
  dummy.position.set(tree.x, tree.y - 0.15, tree.z);
  dummy.rotation.set(0, tree.heading, tree.lean);
  const tall = 0.94 + hash(tree.z, tree.x) * 0.12;
  dummy.scale.set(tree.scale, tree.scale * tall, tree.scale);
}

/** 숲의 침대 데크와 쉼터 평상 위에는 풀과 꽃을 두지 않는다(널 사이로 풀이 솟아 보였다). 그리기에서만 뺀다. */
function onFurniture(world: DullegilWorld): (p: ScatterSpec) => boolean {
  const { deck, width, depth } = world.bed;
  const sin = Math.sin(deck.heading);
  const cos = Math.cos(deck.heading);
  return (p) => {
    const dx = p.x - deck.x;
    const dz = p.z - deck.z;
    const lx = cos * dx - sin * dz;
    const lz = sin * dx + cos * dz;
    // 데크와, 길에서 데크로 오르는 경사판 자리.
    if (Math.abs(lx) < width / 2 + 0.25 && lz > -depth / 2 - 1.1 && lz < depth / 2 + 0.25) return true;
    return Math.hypot(p.x - world.deck.x, p.z - world.deck.z) < 1.75;
  };
}

export function Forest({ world }: { world: DullegilWorld }) {
  const quality = useGame((s) => s.quality);
  const detail: TreeDetail = quality === "high" ? "high" : "low";

  const built = useMemo(() => {
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const meshes: THREE.InstancedMesh[] = [];
    const keep = <T extends THREE.BufferGeometry | THREE.Material>(x: T): T => {
      if (x instanceof THREE.Material) materials.push(x);
      else geometries.push(x);
      return x;
    };

    // ---------- 나무 ----------
    // 줄기와 잎은 한 도형이라 같은 바람에 함께 흔들린다(흔들림은 나무 기준 좌표의 높이에 비례). 잎만 인스턴스 색을 받는다.
    const treeMat = keep(treeMaterial({ sway: 0.011, fadeNear: 5, fadeFar: 7, glow: "#2E5233", glowIntensity: 0.28 }));
    // 걸을 수 있는 곳에서 FAR_TREE m 넘게 떨어진 나무는 높은 화질에서도 성긴 모양을 쓴다(카메라에서 늘 10m 넘게 떨어져 있다).
    const FAR_TREE = 14;
    const reach = { x: 0, z: 0 };
    const groups = new Map<string, { kind: TreeKind; variant: number; level: TreeDetail; trees: TreeSpec[] }>();
    for (const tree of world.trees) {
      const kind = KIND[tree.type];
      world.runtime.constrain(tree.x, tree.z, reach);
      const far = Math.hypot(reach.x - tree.x, reach.z - tree.z) > FAR_TREE;
      const level: TreeDetail = detail === "high" && !far ? "high" : "low";
      // 높은 화질의 먼 나무는 변형을 둘(침엽수·퍼진 나무는 하나)로 줄여 그리기 호출을 아낀다. 멀리서는 방향·키·색의 차이로 충분하다.
      const kinds = detail === "high" && far ? FAR_VARIANTS[kind] : TREE_VARIANTS[kind];
      const variant = Math.floor(hash(tree.x, tree.z) * kinds) % kinds;
      const key = `${kind}:${variant}:${level}`;
      const group = groups.get(key) ?? { kind, variant, level, trees: [] };
      group.trees.push(tree);
      groups.set(key, group);
    }
    for (const { kind, variant, level, trees } of groups.values()) {
      const geometry = keep(treeGeometry(kind, variant, level, BARK[kind]));
      meshes.push(
        buildInstanced(
          geometry,
          treeMat,
          trees,
          (t, _i, d, c) => {
            placeTree(t, d);
            leafColor(t, c);
          },
          { castShadow: true },
        ),
      );
    }

    // ---------- 덤불 ----------
    const bushMat = keep(faceted("#ffffff", { emissive: "#2E5233", emissiveIntensity: 0.18 }));
    enhanceFoliage(bushMat, { sway: 0.012, fadeNear: 1.6, fadeFar: 3.6 });
    for (let v = 0; v < 2; v++) {
      const items = world.bushes.filter((b) => Math.floor(b.tint * 7.3) % 2 === v);
      meshes.push(
        buildInstanced(
          keep(bushGeometry(v)),
          bushMat,
          items,
          (b, _i, d, c) => {
            d.position.set(b.x, b.y - 0.05, b.z);
            d.rotation.set(0, b.heading, 0);
            d.scale.set(b.scale, b.scale * 0.86, b.scale);
            c.copy(BUSH_A).lerp(BUSH_B, b.tint);
          },
          { castShadow: true },
        ),
      );
    }

    // ---------- 바위 ----------
    const rockMat = keep(faceted("#ffffff"));
    meshes.push(
      buildInstanced(
        keep(rockGeometry()),
        rockMat,
        world.rocks,
        (r, _i, d, c) => {
          d.position.set(r.x, r.y + 0.1 * r.scale, r.z);
          d.rotation.set(r.tint * 0.35, r.heading, 0);
          d.scale.setScalar(r.scale);
          c.copy(ROCK_A).lerp(ROCK_B, r.tint);
        },
        { castShadow: true, receiveShadow: true },
      ),
    );

    // ---------- 풀과 들꽃 ----------
    const covered = onFurniture(world);
    const grass = world.grass.filter((g) => !covered(g));
    const flowers = world.flowers.filter((f) => !covered(f));
    const grassMat = keep(faceted("#ffffff", { side: THREE.DoubleSide }));
    enhanceFoliage(grassMat, { sway: 0.09, fade: false });
    meshes.push(
      buildInstanced(keep(grassGeometry()), grassMat, grass, (g, _i, d, c) => {
        d.position.set(g.x, g.y - 0.02, g.z);
        d.rotation.set(0, g.heading, 0);
        d.scale.set(g.scale, g.scale * 1.05, g.scale);
        c.copy(GRASS_A).lerp(GRASS_B, g.tint);
      }),
    );
    const flower = flowerGeometry();
    const petalMat = keep(faceted("#ffffff", { side: THREE.DoubleSide }));
    const stemMat = keep(faceted("#ffffff", { side: THREE.DoubleSide }));
    enhanceFoliage(petalMat, { sway: 0.05, fade: false });
    enhanceFoliage(stemMat, { sway: 0.05, fade: false });
    const placeFlower = (f: ScatterSpec, d: THREE.Object3D) => {
      d.position.set(f.x, f.y - 0.01, f.z);
      d.rotation.set(0, f.heading, 0);
      d.scale.setScalar(f.scale);
    };
    meshes.push(
      buildInstanced(keep(flower.petals), petalMat, flowers, (f, _i, d, c) => {
        placeFlower(f, d);
        c.copy(FLOWER[Math.floor(f.tint * FLOWER.length) % FLOWER.length]);
      }),
      buildInstanced(keep(flower.stem), stemMat, flowers, (f, _i, d) => placeFlower(f, d)),
    );

    return { meshes, geometries, materials };
  }, [world, detail]);

  useEffect(() => {
    return () => {
      for (const g of built.geometries) g.dispose();
      for (const m of built.materials) m.dispose();
      for (const m of built.meshes) m.dispose();
    };
  }, [built]);

  useFrame((_, dt) => {
    swayClock.value += dt;
  });

  return (
    <group>
      {built.meshes.map((m, i) => (
        <primitive key={`${detail}-${i}`} object={m} />
      ))}
    </group>
  );
}
