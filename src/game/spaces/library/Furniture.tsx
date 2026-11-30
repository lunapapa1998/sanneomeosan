"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { buildInstanced } from "@/game/core/instancing";
import { faceted } from "@/game/core/shapes";
import { buildBooks, buildFurniture, buildWallShelves } from "./models";
import { seeThrough } from "./seeThrough";
import { PALETTE as P, type BoxSpec, type LibraryWorld, type PlantSpec } from "./world";

interface Leaf {
  plant: PlantSpec;
  at: [number, number, number];
  size: [number, number, number];
  tint: number;
}

const LEAVES: { at: [number, number, number]; size: [number, number, number] }[] = [
  { at: [0, 0.66, 0], size: [0.3, 0.34, 0.3] },
  { at: [0.17, 0.5, 0.08], size: [0.21, 0.2, 0.21] },
  { at: [-0.15, 0.52, -0.1], size: [0.22, 0.22, 0.2] },
  { at: [0.03, 0.9, -0.04], size: [0.19, 0.25, 0.19] },
];

/**
 * 책장, 책상, 의자, 책, 등, 화분.
 * 18차: 책장·책·열람 책상·의자는 models.ts 가 빚은 모양을 재질별로 한 덩어리씩 그린다(모서리를 깎은 판, 겹친 부품, 꼭짓점 색).
 * 창틀, 창가의 긴 책상, 보, 사다리처럼 아직 상자인 것은 world 의 상자 목록을 인스턴스 메시로 그린다.
 * 벽 책장과 책처럼 키 큰 것은 캐릭터를 가릴 때 비쳐 보이는 재질(seeThrough)을 쓴다(17차까지와 같다).
 */
export function Furniture({ world }: { world: LibraryWorld }) {
  const meshes = useMemo(() => {
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const solidMat = new THREE.MeshLambertMaterial({ flatShading: true });
    const tallMat = new THREE.MeshLambertMaterial({ flatShading: true });
    seeThrough(tallMat);
    const placeBox = (b: BoxSpec, _i: number, d: THREE.Object3D, c: THREE.Color) => {
      d.position.set(b.x, b.y, b.z);
      d.rotation.order = "YXZ";
      d.rotation.set(b.pitch, b.yaw, b.roll);
      d.scale.set(b.sx, b.sy, b.sz);
      c.set(b.color);
    };

    // 낮은 가구(의자, 열람 책상, 낮은 책장): 예전처럼 비쳐 보이는 처리 없이.
    const furniture = new THREE.Mesh(buildFurniture(world.chairs, world.tables), faceted());
    furniture.castShadow = true;
    furniture.receiveShadow = true;
    // 벽 책장의 틀: 예전의 키 큰 상자처럼 비쳐 보인다.
    const shelfMat = faceted();
    seeThrough(shelfMat);
    const shelves = new THREE.Mesh(buildWallShelves(), shelfMat);
    shelves.castShadow = true;
    shelves.receiveShadow = true;
    // 책과 북엔드: 예전처럼 비쳐 보이고, 그림자는 받기만 한다(천여 권이 그림자 지도에 그려지지 않게).
    const bookMat = faceted();
    seeThrough(bookMat);
    const books = new THREE.Mesh(buildBooks(world.books, world.bookends), bookMat);
    books.receiveShadow = true;

    // 등: 갓은 소나무색, 아래로 따뜻한 빛이 비친다.
    const shadeGeo = new THREE.ConeGeometry(0.5, 0.36, 8, 1);
    shadeGeo.translate(0, 0.18, 0);
    const shadeMat = new THREE.MeshLambertMaterial({ flatShading: true, color: P.pine });
    seeThrough(shadeMat);
    const glowGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.03, 8, 1);
    const glowMat = new THREE.MeshLambertMaterial({ color: "#FFF4D6", emissive: "#FFE2A0", emissiveIntensity: 0.85 });
    seeThrough(glowMat);

    // 화분
    const potGeo = new THREE.CylinderGeometry(0.21, 0.15, 0.34, 7, 1);
    potGeo.translate(0, 0.17, 0);
    const potMat = new THREE.MeshLambertMaterial({ flatShading: true, color: "#B67A5C" });
    const leafGeo = new THREE.IcosahedronGeometry(1, 0);
    const leafMat = new THREE.MeshLambertMaterial({ flatShading: true });
    const leaves: Leaf[] = world.plants.flatMap((plant, i) => LEAVES.map((l, q) => ({ plant, ...l, tint: ((i * 3 + q) % 4) / 3 })));
    const LEAF_A = new THREE.Color("#3F6B4F");
    const LEAF_B = new THREE.Color("#6F9A62");

    const list: THREE.Mesh[] = [
      furniture,
      shelves,
      books,
      buildInstanced(boxGeo, solidMat, world.boxes, placeBox, { castShadow: true, receiveShadow: true }),
      buildInstanced(boxGeo, tallMat, world.tallBoxes, placeBox, { castShadow: true, receiveShadow: true }),
      buildInstanced(shadeGeo, shadeMat, world.pendants, (p, _i, d) => d.position.set(p.x, p.y, p.z), { castShadow: true, receiveShadow: true }),
      buildInstanced(glowGeo, glowMat, world.pendants, (p, _i, d) => d.position.set(p.x, p.y - 0.005, p.z)),
      buildInstanced(
        potGeo,
        potMat,
        world.plants,
        (p, _i, d) => {
          d.position.set(p.x, p.y, p.z);
          d.scale.setScalar(p.scale);
        },
        { castShadow: true, receiveShadow: true },
      ),
      buildInstanced(
        leafGeo,
        leafMat,
        leaves,
        (l, i, d, c) => {
          const s = l.plant.scale;
          d.position.set(l.plant.x + l.at[0] * s, l.plant.y + l.at[1] * s, l.plant.z + l.at[2] * s);
          d.rotation.set(0, i * 1.7, 0);
          d.scale.set(l.size[0] * s, l.size[1] * s, l.size[2] * s);
          c.copy(LEAF_A).lerp(LEAF_B, l.tint);
        },
        { castShadow: true, receiveShadow: true },
      ),
    ];
    return list;
  }, [world]);

  useEffect(() => {
    return () => {
      // 상자 도형과 재질은 여러 메시가 함께 쓰지만, 한 번 더 지워도 문제는 없다.
      for (const m of meshes) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
        if (m instanceof THREE.InstancedMesh) m.dispose();
      }
    };
  }, [meshes]);

  return (
    <group>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </group>
  );
}
