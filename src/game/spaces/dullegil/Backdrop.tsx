"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";
import * as THREE from "three";
import { bakeFaceColors, buildInstanced } from "@/game/core/instancing";
import { lerp, mulberry32, smoothstep } from "@/game/core/math";
import { createFlockGeometry, makeFlock, updateFlock } from "./finds/flock";
import { MIST_LEVEL } from "./world";

/**
 * 걸어서 닿지 않는 풍경: 아침 안개, 골짜기 건너 남산 봉우리와 타워, 남쪽의 도시, 먼 산.
 * 안개 효과를 끄고 옅은 색을 직접 칠해서 거리감을 만든다.
 */

const MIST = "#E9EDDF";
const SUN = new THREE.Vector3(0.78, 0.55, 0.3).normalize();
const PEAK = { x: 14, z: -265, top: 43 };

function shade(normal: THREE.Vector3, min: number, max: number): number {
  return lerp(min, max, Math.max(0, normal.dot(SUN)));
}

function jitterGeometry(geometry: THREE.BufferGeometry, amount: number, seed: number): void {
  // 같은 자리에 있는 꼭짓점은 같은 만큼 움직여야 면이 벌어지지 않는다.
  const pos = geometry.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed) * 43758.5453;
    const r = (h - Math.floor(h)) * 2 - 1;
    const k = 1 + r * amount;
    pos.setXYZ(i, x * k, y * k, z * k);
  }
  pos.needsUpdate = true;
}

function useBackdropMeshes() {
  return useMemo(() => {
    const rng = mulberry32(4242);
    const out: THREE.Object3D[] = [];
    const basic = (opts: THREE.MeshBasicMaterialParameters = {}) =>
      new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, ...opts });
    const LOW = new THREE.Color("#D3DED4");

    // --- 남산 봉우리 ---
    const hump = (sx: number, sy: number, sz: number, top: string, seed: number) => {
      const g = new THREE.IcosahedronGeometry(1, 2);
      jitterGeometry(g, 0.06, seed);
      g.scale(sx, sy, sz);
      const TOP = new THREE.Color(top);
      return bakeFaceColors(g, (c, n, o) => {
        o.copy(LOW).lerp(TOP, smoothstep(-0.05, 0.75, c.y / sy));
        o.multiplyScalar(shade(n, 0.93, 1.07) * (0.985 + rng() * 0.03));
      });
    };
    const peak = new THREE.Mesh(hump(178, 78, 122, "#8FB296", 1.3), basic());
    peak.position.set(PEAK.x, PEAK.top - 78, PEAK.z);
    out.push(peak);
    const shoulder = new THREE.Mesh(hump(130, 52, 96, "#A6C2AB", 5.1), basic());
    shoulder.position.set(PEAK.x - 150, PEAK.top - 78 - 6, PEAK.z - 24);
    out.push(shoulder);
    const shoulder2 = new THREE.Mesh(hump(110, 40, 90, "#B3CBB6", 9.4), basic());
    shoulder2.position.set(PEAK.x + 160, PEAK.top - 78 - 2, PEAK.z - 40);
    out.push(shoulder2);

    // --- 타워 ---
    const tower = new THREE.Group();
    tower.position.set(PEAK.x, PEAK.top - 1.5, PEAK.z);
    tower.scale.setScalar(0.88);
    const piece = (g: THREE.BufferGeometry, hex: string, y: number) => {
      const base = new THREE.Color(hex);
      const baked = bakeFaceColors(g, (_c, n, o) => {
        o.copy(base).multiplyScalar(shade(n, 0.88, 1.06));
      });
      const m = new THREE.Mesh(baked, basic());
      m.position.y = y;
      tower.add(m);
    };
    piece(new THREE.CylinderGeometry(4.6, 5.4, 3, 8), "#DAD9CC", 1.5);
    piece(new THREE.CylinderGeometry(1.25, 1.75, 15, 8), "#ECEADF", 10.5);
    piece(new THREE.CylinderGeometry(3.5, 1.5, 2.2, 10), "#DCDCD2", 19.1);
    piece(new THREE.CylinderGeometry(3.5, 3.5, 1.5, 10), "#A9BCC6", 20.95);
    piece(new THREE.CylinderGeometry(3.1, 3.5, 1.1, 10), "#ECEADF", 22.25);
    piece(new THREE.CylinderGeometry(0.55, 0.9, 6.5, 6), "#ECEADF", 26.05);
    piece(new THREE.CylinderGeometry(0.28, 0.4, 3.2, 5), "#D98E80", 30.9);
    piece(new THREE.CylinderGeometry(0.2, 0.28, 3.2, 5), "#F3F1E8", 34.1);
    piece(new THREE.CylinderGeometry(0.1, 0.2, 2.6, 5), "#D98E80", 37);
    out.push(tower);

    // --- 먼 산 ---
    const farGeo = new THREE.ConeGeometry(1, 1, 7, 2);
    jitterGeometry(farGeo, 0.09, 3.3);
    farGeo.translate(0, 0.5, 0);
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2 + rng() * 0.25;
      const dist = lerp(430, 600, rng());
      const tone = rng();
      const TOP = new THREE.Color(tone > 0.5 ? "#C2D2CF" : "#CBD9D4");
      const g = bakeFaceColors(farGeo.clone(), (c, n, o) => {
        o.set(MIST).lerp(TOP, smoothstep(0.02, 0.7, c.y));
        o.multiplyScalar(shade(n, 0.96, 1.04));
      });
      const m = new THREE.Mesh(g, basic());
      m.position.set(Math.sin(angle) * dist, MIST_LEVEL - 6, Math.cos(angle) * dist);
      m.scale.set(lerp(150, 260, rng()), lerp(60, 120, rng()), lerp(120, 200, rng()));
      m.rotation.y = rng() * Math.PI;
      out.push(m);
    }

    // --- 남쪽의 도시 ---
    const boxGeo = bakeFaceColors(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), (_c, n, o) => {
      const top = n.y > 0.5 ? 1.05 : 1;
      o.setScalar(top * shade(n, 0.9, 1.05));
    });
    const buildings: { x: number; z: number; w: number; d: number; h: number; tone: number; spin: number }[] = [];
    for (let i = 0; i < 110; i++) {
      const angle = (rng() - 0.5) * 2.5;
      const dist = lerp(165, 430, Math.pow(rng(), 0.8));
      const tall = rng() < 0.12;
      buildings.push({
        x: Math.sin(angle) * dist,
        z: Math.cos(angle) * dist,
        w: lerp(7, 17, rng()),
        d: lerp(7, 15, rng()),
        h: tall ? lerp(34, 58, rng()) : lerp(9, 30, rng()),
        tone: rng(),
        spin: rng() * 0.6,
      });
    }
    const CITY = ["#C6D0D3", "#D4D9D5", "#BAC7CD", "#DAD6CB"].map((c) => new THREE.Color(c));
    out.push(
      buildInstanced(boxGeo, basic(), buildings, (b, _i, d, c) => {
        d.position.set(b.x, MIST_LEVEL - 2.5, b.z);
        d.rotation.set(0, b.spin, 0);
        d.scale.set(b.w, b.h, b.d);
        c.copy(CITY[Math.floor(b.tone * CITY.length) % CITY.length]);
      }),
    );

    // --- 안개 ---
    const mistGeo = new THREE.CircleGeometry(900, 40);
    mistGeo.rotateX(-Math.PI / 2);
    const floor = new THREE.Mesh(mistGeo, new THREE.MeshBasicMaterial({ color: MIST, fog: false }));
    floor.position.y = MIST_LEVEL - 0.8;
    out.push(floor);
    [
      [MIST_LEVEL + 1.6, 0.5],
      [MIST_LEVEL + 3.8, 0.32],
      [MIST_LEVEL + 6.4, 0.18],
    ].forEach(([y, opacity], i) => {
      const layer = new THREE.Mesh(
        mistGeo,
        new THREE.MeshBasicMaterial({ color: MIST, fog: false, transparent: true, opacity, depthWrite: false }),
      );
      layer.position.y = y;
      layer.renderOrder = 2 + i;
      out.push(layer);
    });

    return out;
  }, []);
}

function Clouds() {
  const group = useRef<THREE.Group>(null);
  const overhead = useRef<THREE.Group>(null);
  const clouds = useMemo(() => {
    const rng = mulberry32(99);
    const geo = bakeFaceColors(new THREE.IcosahedronGeometry(1, 0), (_c, n, o) => {
      o.set("#FFFDF5").lerp(new THREE.Color("#DCE5E8"), smoothstep(0.1, -0.9, n.y));
    });
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    const puffs: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[] = [];
    for (let i = 0; i < 8; i++) {
      const angle = rng() * Math.PI * 2;
      const dist = lerp(280, 470, rng());
      const cx = Math.sin(angle) * dist;
      const cz = Math.cos(angle) * dist;
      const cy = lerp(95, 150, rng());
      const size = lerp(16, 30, rng());
      const count = 3 + Math.floor(rng() * 3);
      for (let q = 0; q < count; q++) {
        puffs.push({
          x: cx + (q - count / 2) * size * 0.85 + (rng() - 0.5) * 6,
          y: cy + (rng() - 0.5) * size * 0.25,
          z: cz + (rng() - 0.5) * size * 0.6,
          sx: size * lerp(0.75, 1.25, rng()),
          sy: size * lerp(0.32, 0.48, rng()),
          sz: size * lerp(0.6, 0.9, rng()),
        });
      }
    }
    // 머리 위를 지나는 구름: 숲의 침대에 누웠을 때 하늘에 움직임이 보이도록.
    const high: typeof puffs = [];
    for (let i = 0; i < 6; i++) {
      const cx = lerp(-190, 190, rng());
      const cz = lerp(-150, 150, rng());
      const size = lerp(13, 22, rng());
      const count = 3 + Math.floor(rng() * 2);
      for (let q = 0; q < count; q++) {
        high.push({
          x: cx + (q - count / 2) * size * 0.8,
          y: lerp(150, 185, rng()),
          z: cz + (rng() - 0.5) * size * 0.6,
          sx: size * lerp(0.75, 1.2, rng()),
          sy: size * lerp(0.28, 0.4, rng()),
          sz: size * lerp(0.6, 0.9, rng()),
        });
      }
    }
    const place = (p: (typeof puffs)[number], _i: number, d: THREE.Object3D) => {
      d.position.set(p.x, p.y, p.z);
      d.scale.set(p.sx, p.sy, p.sz);
    };
    return { far: buildInstanced(geo, mat, puffs, place), high: buildInstanced(geo, mat, high, place) };
  }, []);

  useEffect(
    () => () => {
      clouds.far.geometry.dispose();
      (clouds.far.material as THREE.Material).dispose();
      clouds.far.dispose();
      clouds.high.dispose();
    },
    [clouds],
  );

  useFrame((_, dt) => {
    if (group.current) group.current.rotation.y += dt * 0.0035;
    if (overhead.current) {
      // 바람을 따라 한쪽으로 흘러가다가, 멀어지면 반대편에서 다시 들어온다.
      overhead.current.position.x += dt * 2.4;
      if (overhead.current.position.x > 260) overhead.current.position.x = -260;
    }
  });

  return (
    <>
      <group ref={group}>
        <primitive object={clouds.far} />
      </group>
      <group ref={overhead}>
        <primitive object={clouds.high} />
      </group>
    </>
  );
}

const BIRD_COUNT = 6;

/**
 * 하늘을 도는 새들(18차 디자인 보완: 몸통·꼬리·두 마디 날개, 날갯짓과 활공, 기울여 돌기). 모양과 움직임은 finds/flock.ts.
 * 도는 자리·높이·빠르기는 예전과 같다. 모든 새가 도형 하나(그리기 호출 하나)를 함께 쓴다.
 */
function Birds() {
  const birds = useMemo(() => makeFlock(BIRD_COUNT), []);
  const geometry = useMemo(() => createFlockGeometry(BIRD_COUNT), []);
  const material = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }), []);
  // 꼭짓점은 매 프레임 바뀐다. 도형은 메시의 ref 로 고친다(React 가 기억해 둔 값을 직접 고치지 않는다).
  const mesh = useRef<THREE.Mesh>(null);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useFrame(({ clock }) => {
    if (mesh.current) updateFlock(mesh.current.geometry, birds, clock.elapsedTime);
  });

  // 새들이 하늘 곳곳을 돌아 경계 상자가 매 프레임 바뀌므로, 화면 밖 판정으로 지우지 않는다.
  return <mesh ref={mesh} geometry={geometry} material={material} frustumCulled={false} />;
}

export function Backdrop({ reducedMotion }: { reducedMotion: boolean }) {
  const meshes = useBackdropMeshes();

  useEffect(() => {
    return () => {
      for (const obj of meshes) {
        obj.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (mesh.geometry) mesh.geometry.dispose();
        });
      }
    };
  }, [meshes]);

  return (
    <group>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
      <Clouds />
      {!reducedMotion && <Birds />}
      <Sparkles
        count={260}
        scale={[130, 9, 100]}
        position={[0, 4.5, 0]}
        size={5}
        speed={reducedMotion ? 0 : 0.25}
        opacity={0.55}
        color="#FFF4CF"
      />
    </group>
  );
}
