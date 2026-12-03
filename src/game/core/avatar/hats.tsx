import { useMemo } from "react";
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { HatId } from "@/lib/traveler";
import { avatarMaterial, bake, bakeWith, bumpy, join, lathe, mixColor, place, seeded } from "./build";
import { HEAD_R } from "./body";

/**
 * 18차: 머리 장식 세 가지를 다시 빚었다. 무엇이 열리는지(받는 조건)는 그대로이고 모양만 바뀐다.
 * 장식마다 조각을 한 덩어리로 이어 한 번에 그린다(예전에는 장식 하나가 6~12번 그려졌다).
 * 머리 위의 자리와 크기는 예전과 거의 같아, 머리에 묻히거나 떠 보이지 않는다.
 */

/** 바게트: 양끝이 둥글게 좁아지고 머리에 맞게 살짝 휜 빵. 비스듬한 칼집 네 줄에 속살이 벌어져 보인다. */
function buildBaguette(): THREE.BufferGeometry {
  const L = 0.24;
  const R = 0.074;
  const profile: [number, number][] = [];
  const steps = 22;
  for (let i = 0; i <= steps; i++) {
    const y = -L + (i / steps) * 2 * L;
    const t = Math.abs(y) / L;
    profile.push([Math.max(0.004, R * Math.pow(Math.max(0, 1 - Math.pow(t, 2.4)), 0.5)), y]);
  }
  // 이음매에서 명암이 갈라지지 않게 같은 자리의 꼭짓점을 모은 뒤 모양을 바꾼다.
  const loaf = mergeVertices(lathe(profile, 18).deleteAttribute("uv").deleteAttribute("normal"), 1e-5);
  loaf.rotateZ(-Math.PI / 2);
  // 아래는 판판하게(머리에 얹히는 면), 양끝은 아래로 처지게.
  const pos = loaf.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    if (y < 0) y *= 0.72;
    y -= 0.5 * x * x;
    pos.setXYZ(i, x, y, pos.getZ(i) * 0.9);
  }
  loaf.computeVertexNormals();
  const crust = bakeWith(loaf, (p, n, out) => {
    // 윗면은 노릇하게 짙고, 옆과 아랫면은 연하다. 양끝은 더 구워져 진하다.
    const top = THREE.MathUtils.clamp(n.y, 0, 1);
    const tip = THREE.MathUtils.smoothstep(Math.abs(p.x), 0.15, 0.24);
    mixColor(out, "#E8C07E", "#B8772F", top * 0.85 + tip * 0.35);
  });
  const parts = [crust];
  // 칼집: 벌어진 속살(밝은 크림색)과 그 옆의 짙은 껍질 가장자리.
  [-0.15, -0.05, 0.05, 0.15].forEach((x) => {
    // 껍질 꼭대기 높이(옆선 식과 같은 계산)에서 조금만 묻어 길쭉한 칼집이 보이게 한다.
    const top = R * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(x) / L, 2.4))) - 0.5 * x * x;
    const y = top - 0.005;
    const ear = place(new THREE.SphereGeometry(1, 10, 5), [x, y, 0.0], [0, 0.42, 0], [0.05, 0.011, 0.016]);
    parts.push(bake(ear, "#F3DDAE", (_q, nn) => 0.92 + nn.y * 0.1, 0.06));
    const lip = place(new THREE.SphereGeometry(1, 8, 4), [x + 0.005, y - 0.002, -0.012], [0, 0.42, 0], [0.048, 0.009, 0.007]);
    parts.push(bake(lip, "#9A5E22", () => 1, 0));
  });
  return join(parts);
}

/** 남산 서울타워: 초록 산(받침) 위에 흰 기둥, 창이 둘린 전망대 두 층, 붉고 흰 띠의 안테나, 꼭대기의 빨간 불. */
function buildTower(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rand = seeded(7);
  // 남산: 낮고 울퉁불퉁한 초록 언덕. 아래쪽은 머리에 묻혀 떠 보이지 않는다.
  const hill = bumpy(3, 20, 10, 0.09, [0.13, 0.058, 0.13]);
  parts.push(bakeWith(hill, (p, n, out) => mixColor(out, "#41704A", "#79A86E", THREE.MathUtils.clamp(n.y * 0.8 + p.y * 4, 0, 1))));
  // 언덕의 작은 나무들.
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rand() * 0.5;
    const r = 0.075 + rand() * 0.03;
    const h = 0.03 + rand() * 0.015;
    const y = 0.058 * Math.sqrt(Math.max(0, 1 - (r / 0.13) ** 2)) - 0.004;
    const tree = place(new THREE.ConeGeometry(0.016 + rand() * 0.006, h, 6), [Math.cos(a) * r, y + h / 2, Math.sin(a) * r]);
    parts.push(bake(tree, i % 2 ? "#2F5A3B" : "#3B6B45", (_q, n) => 0.85 + n.y * 0.25, 0));
  }
  const white = "#EFEBE1";
  const solid = (geometry: THREE.BufferGeometry, color: string, glow = 0.06, dark = 0.18) => bake(geometry, color, (_q, n) => 0.94 + n.y * 0.06 - Math.max(0, -n.y) * dark, glow);
  // 발치의 건물과 기둥.
  parts.push(solid(place(new THREE.CylinderGeometry(0.042, 0.048, 0.03, 16), [0, 0.068, 0]), white));
  parts.push(solid(place(new THREE.CylinderGeometry(0.021, 0.03, 0.17, 14), [0, 0.165, 0]), white));
  // 아래 전망대: 받침 → 창 띠(창살) → 테두리.
  parts.push(solid(place(new THREE.CylinderGeometry(0.07, 0.05, 0.02, 24), [0, 0.258, 0]), white, 0.06, 0.3));
  parts.push(solid(place(new THREE.CylinderGeometry(0.066, 0.068, 0.032, 24), [0, 0.284, 0]), "#56708A", 0.12));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    parts.push(solid(place(new THREE.BoxGeometry(0.006, 0.032, 0.006), [Math.cos(a) * 0.068, 0.284, Math.sin(a) * 0.068], [0, -a, 0]), white));
  }
  parts.push(solid(place(new THREE.CylinderGeometry(0.073, 0.072, 0.012, 24), [0, 0.305, 0]), white));
  // 위 전망대: 조금 좁고, 가는 창 띠 하나.
  parts.push(solid(place(new THREE.CylinderGeometry(0.056, 0.06, 0.028, 22), [0, 0.325, 0]), white));
  parts.push(solid(place(new THREE.CylinderGeometry(0.0575, 0.0575, 0.009, 22), [0, 0.327, 0]), "#56708A", 0.12));
  parts.push(solid(place(new THREE.ConeGeometry(0.058, 0.022, 22), [0, 0.35, 0]), white));
  // 안테나: 위로 갈수록 가늘고, 붉은 띠와 흰 띠가 번갈아. 전체 키는 예전 장식과 비슷하게 둔다.
  const bands = 4;
  for (let i = 0; i < bands; i++) {
    const y0 = 0.358 + i * 0.03;
    const r0 = 0.011 - i * 0.0015;
    parts.push(solid(place(new THREE.CylinderGeometry(r0 - 0.0015, r0, 0.03, 10), [0, y0 + 0.015, 0]), i % 2 ? white : "#D65A4A", 0.12));
  }
  parts.push(bake(place(new THREE.SphereGeometry(0.013, 12, 8), [0, 0.483, 0]), "#E0584A", () => 1, 0.5));
  return join(parts);
}

/** 남산 왕돈까스 한 접시: 큼직한 돈까스와 소스, 채 썬 양배추, 밥 한 덩어리, 옥수수콘, 청양고추 하나(지시서의 구성 그대로). */
function buildDonkatsu(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rand = seeded(21);
  // 접시: 아래는 머리 꼭대기에 얹히는 굽, 위는 얕게 오목하고 테두리가 올라온다. 테두리 안쪽에 초록 선 하나.
  const plate = lathe(
    [
      [0.001, 0.016],
      [0.1, 0.01],
      [0.112, 0.0],
      [0.13, 0.0],
      [0.145, 0.008],
      [0.25, 0.022],
      [0.31, 0.034],
      [0.332, 0.044],
      [0.336, 0.05],
      [0.328, 0.054],
      [0.316, 0.05],
      [0.29, 0.04],
      [0.24, 0.033],
      [0.12, 0.03],
      [0.001, 0.03],
    ],
    32,
  );
  parts.push(
    bakeWith(
      plate,
      (p, n, out) => {
        const r = Math.hypot(p.x, p.z);
        if (n.y > 0.3 && r > 0.296 && r < 0.306) out.set("#4E7A60");
        else out.set("#FBF8F1").multiplyScalar(n.y < -0.2 ? 0.86 : 1);
      },
      0.1,
    ),
  );
  // 돈까스: 얇고 넓은 타원, 빵가루의 오돌토돌한 겉. 가장자리는 진하게, 볼록한 곳은 밝게 튀겨졌다.
  const cutlet = place(bumpy(5, 26, 12, 0.07, [0.235, 0.044, 0.172]), [-0.045, 0.072, 0.05], [0, 0.18, 0]);
  parts.push(
    bakeWith(cutlet, (p, n, out) => {
      const crumb = Math.sin(p.x * 140) * Math.sin(p.z * 150) * 0.5 + 0.5;
      mixColor(out, "#A9682A", "#DDA45A", n.y * 0.7 + crumb * 0.35);
    }),
  );
  // 소스: 가운데를 덮은 짙은 갈색, 윗면은 조금 윤이 난다(밝게). 가장자리로 두 줄기 흘러내린다.
  const sauce = place(bumpy(9, 24, 10, 0.1, [0.15, 0.02, 0.105]), [-0.03, 0.11, 0.04], [0, 0.3, 0]);
  parts.push(bakeWith(sauce, (_p, n, out) => mixColor(out, "#4A2410", "#8A4A22", Math.pow(Math.max(0, n.y), 6))));
  // 소스 웅덩이 가장자리에서 돈까스 위로 번진 두 방울.
  for (const [x, z, a] of [
    [0.12, 0.1, 0.5],
    [-0.19, 0.0, -0.3],
  ] as const) {
    parts.push(bakeWith(place(new THREE.SphereGeometry(1, 12, 6), [x, 0.104, z], [0, a, 0], [0.038, 0.011, 0.022]), (_p, n, out) => mixColor(out, "#4A2410", "#7E4320", Math.pow(Math.max(0, n.y), 4))));
  }
  // 양배추: 연두 더미 위에 가늘게 채 썬 잎들.
  parts.push(bakeWith(place(bumpy(13, 16, 8, 0.12, [0.085, 0.045, 0.075]), [0.165, 0.05, -0.13]), (_p, n, out) => mixColor(out, "#B9D58F", "#E4EFCB", n.y)));
  for (let i = 0; i < 16; i++) {
    const a = rand() * Math.PI * 2;
    const r = rand() * 0.06;
    const shred = place(
      new THREE.BoxGeometry(0.075, 0.006, 0.011),
      [0.165 + Math.cos(a) * r, 0.077 + (0.06 - r) * 0.5 + rand() * 0.01, -0.13 + Math.sin(a) * r * 0.85],
      [rand() * 0.5 - 0.25, rand() * Math.PI, rand() * 0.6 - 0.3],
    );
    parts.push(bake(shred, i % 3 ? "#E3EFCB" : "#A9CC7C", () => 1, 0.04));
  }
  // 밥 한 덩어리: 동그랗게 퍼 담은 하얀 밥, 밥알이 오돌토돌.
  parts.push(bake(place(bumpy(17, 18, 10, 0.05, [0.078, 0.062, 0.078]), [-0.15, 0.056, -0.165]), "#FFFFFF", (_q, n) => 0.9 + n.y * 0.1, 0.14));
  // 옥수수콘: 노란 알갱이 일곱.
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const r = i === 0 ? 0 : 0.026;
    const kernel = place(new THREE.SphereGeometry(1, 6, 5), [0.03 + Math.cos(a) * r, 0.046 + (i === 0 ? 0.012 : 0), -0.225 + Math.sin(a) * r * 0.8], [rand(), rand(), rand()], [0.015, 0.013, 0.012]);
    parts.push(bake(kernel, i % 2 ? "#F2C94C" : "#F6D564", (_q, n) => 0.88 + n.y * 0.14, 0.06));
  }
  // 청양고추 하나: 끝으로 갈수록 가늘고 살짝 휜 초록 고추와 꼭지.
  const pepper = new THREE.CapsuleGeometry(0.017, 0.12, 4, 10);
  const pp = pepper.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pp.count; i++) {
    const y = pp.getY(i);
    const t = THREE.MathUtils.clamp((0.077 - y) / 0.154, 0, 1);
    const k = 1 - 0.65 * t * t;
    pp.setXYZ(i, pp.getX(i) * k + 0.9 * (y * y - 0.0059), y, pp.getZ(i) * k);
  }
  pepper.computeVertexNormals();
  parts.push(bake(place(pepper, [0.235, 0.05, 0.07], [Math.PI / 2, 0, 0.1]), "#3E7A36", (_q, n) => 0.85 + n.y * 0.2, 0.04));
  // 꼭지: 굵은 쪽(앞)에서 살짝 위로 휘어 나온다.
  parts.push(bake(place(new THREE.CylinderGeometry(0.006, 0.012, 0.03, 8), [0.236, 0.056, 0.158], [Math.PI / 2 - 0.3, 0, 0]), "#7E9C45", () => 1, 0.04));
  return join(parts);
}

const hatCache = new Map<HatId, THREE.BufferGeometry>();
function hatGeometry(id: HatId): THREE.BufferGeometry {
  let g = hatCache.get(id);
  if (!g) {
    g = id === "baguette" ? buildBaguette() : id === "donkatsu" ? buildDonkatsu() : buildTower();
    hatCache.set(id, g);
  }
  return g;
}

let material: THREE.MeshLambertMaterial | null = null;
function hatMaterial(): THREE.MeshLambertMaterial {
  if (!material) material = avatarMaterial();
  return material;
}

/** 머리 위의 자리(머리 기준). 바게트는 비스듬히 얹고, 타워는 정수리에 세우고, 접시는 굽이 정수리에 닿게 놓는다. */
const SEAT: Record<HatId, { position: [number, number, number]; rotation: [number, number, number]; scale: number }> = {
  // 2026-12-03 2차 리디자인: 풍성하게 부푼 머리카락(정수리에서 약 0.09)만큼 올리고 키워 머리카락 위에 얹힌다.
  baguette: { position: [0.02, HEAD_R * 0.96 + 0.085, 0.02], rotation: [0, 0.5, 0.2], scale: 1.42 },
  tower: { position: [0, HEAD_R * 0.97 + 0.085, 0], rotation: [0, 0, 0], scale: 1.37 },
  // 왕돈까스 접시는 앞쪽으로 조금 기울여(정수리를 따라 굴린 자리) 앞에서도 접시 위의 음식이 보이게 한다.
  donkatsu: { position: [0, 0.505, 0.075], rotation: [0.16, 0.35, 0], scale: 1.3 },
};

/** 머리 장식. 작고 둥근 미니어처로 만든다. 한 번에 하나만 쓴다. */
export function Hat({ id }: { id: HatId }) {
  const geometry = useMemo(() => hatGeometry(id), [id]);
  const mat = useMemo(() => hatMaterial(), []);
  const seat = SEAT[id];
  return (
    <group position={seat.position} rotation={seat.rotation} scale={seat.scale}>
      <mesh geometry={geometry} material={mat} castShadow dispose={null} />
    </group>
  );
}
