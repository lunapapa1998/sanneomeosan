import { forwardRef, useMemo } from "react";
import * as THREE from "three";
import type { EyeStage } from "@/lib/traveler";
import { join } from "./build";
import { onHead } from "./body";

/**
 * 18차: 얼굴. 눈은 머리의 둥근 겉면을 따라 휘어 붙는다(예전에는 납작한 공을 겉에 얹었다).
 * 눈 모양 세 단계는 그대로이고 크기도 예전과 같다. 서울에 대한 호기심을 뜻하며 시각 능력과는 무관하다.
 * - 0 실눈: 가운데가 조금 두껍고 양끝이 가늘어지는 졸린 눈.
 * - 1 조금 동그래진 눈, 2 동글동글한 눈: 위쪽에 작은 빛망울을 넣어 "궁금해서 반짝이는" 느낌을 더한다.
 * 큰 만화 눈, 코, 입은 넣지 않는다(05차 확정: 코·입·머리카락 생략).
 */

/** 2026-12-03 리디자인: 시안의 짙은 갈색(실눈 모양과 크기는 그대로, 기획자 결정). 입도 같은 색. */
const EYE = "#63432F";
/** 눈의 가운데: 정면에서 좌우로 0.34 라디안, 조금 아래(예전과 같은 자리). */
const EYE_TURN = 0.34;
const EYE_DROP = -0.05;
export const EYE_Y = Math.sin(EYE_DROP) * 0.46 * 0.97;

/** 눈 모양의 반폭·반높이(예전 단계별 크기). */
const EYE_SIZE: Record<EyeStage, [number, number]> = { 0: [0.062, 0.011], 1: [0.046, 0.03], 2: [0.043, 0.043] };

/**
 * 머리 겉면에 붙는 작은 평면 하나를 만든다. 겉면의 한 점(방향 turn, drop)에서 가로(u)·세로(v)로 펼친 2D 점들을
 * 다시 겉면 위로 옮겨, 둥근 머리를 따라 휘게 한다. 눈과 볼터치가 같이 쓴다.
 */
function onFace(turn: number, drop: number, points2d: THREE.Vector2[], triangles: number[], lift: number, color: THREE.Color | null, uvs?: THREE.Vector2[]): THREE.BufferGeometry {
  const center = new THREE.Vector3(Math.sin(turn) * Math.cos(drop), Math.sin(drop), Math.cos(turn) * Math.cos(drop)).multiplyScalar(0.46);
  const u = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn));
  const v = new THREE.Vector3(0, 1, 0);
  const positions: number[] = [];
  const p = new THREE.Vector3();
  const out = new THREE.Vector3();
  for (const q of points2d) {
    p.copy(center).addScaledVector(u, q.x).addScaledVector(v, q.y);
    onHead(p, lift, out);
    positions.push(out.x, out.y, out.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(triangles);
  g.computeVertexNormals();
  if (color) {
    const c = new Float32Array(points2d.length * 3);
    for (let i = 0; i < points2d.length; i++) c.set([color.r, color.g, color.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  }
  if (uvs) g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs.flatMap((t) => [t.x, t.y]), 2));
  return g;
}

/** 가운데에서 부채꼴로 잇는 다각형(둘레 점들 + 가운데 점). */
function fan(outline: THREE.Vector2[], center: THREE.Vector2): { points: THREE.Vector2[]; triangles: number[] } {
  const points = [center, ...outline];
  const triangles: number[] = [];
  for (let i = 0; i < outline.length; i++) triangles.push(0, 1 + i, 1 + ((i + 1) % outline.length));
  return { points, triangles };
}

/** 눈 한 쪽의 둘레. 실눈은 양끝이 가늘어지는 렌즈 꼴, 나머지는 타원. */
function eyeOutline(stage: EyeStage, cx: number, cy: number): THREE.Vector2[] {
  const [w, h] = EYE_SIZE[stage];
  const pts: THREE.Vector2[] = [];
  const count = 28;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const x = Math.cos(a);
    const y = Math.sin(a);
    // 실눈: 세로 두께가 양끝으로 갈수록 빨리 얇아진다(렌즈). 바깥 눈꼬리가 아주 조금 내려간다(졸린 듯).
    const yy = stage === 0 ? y * Math.pow(1 - x * x, 0.35) : y;
    pts.push(new THREE.Vector2(cx + x * w, cy + yy * h - (stage === 0 ? x * x * 0.003 : 0)));
  }
  return pts;
}

function circle(cx: number, cy: number, r: number, count = 12): THREE.Vector2[] {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    return new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  });
}

const eyeCache = new Map<EyeStage, THREE.BufferGeometry>();
/** 두 눈(과 빛망울)을 한 도형으로. 눈 깜빡임이 눈높이를 중심으로 눌리도록 눈높이(EYE_Y)를 0 으로 옮겨 둔다. */
function eyeGeometry(stage: EyeStage): THREE.BufferGeometry {
  const kept = eyeCache.get(stage);
  if (kept) return kept;
  const dark = new THREE.Color(EYE);
  const light = new THREE.Color("#FFFFFF");
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const turn = side * EYE_TURN;
    const eye = fan(eyeOutline(stage, 0, 0), new THREE.Vector2(0, 0));
    parts.push(onFace(turn, EYE_DROP, eye.points, eye.triangles, 0.004, dark));
    if (stage > 0) {
      // 빛망울: 눈의 위쪽, 얼굴 바깥쪽에 작게 하나(동글동글한 눈에는 아래에 더 작은 것 하나 더).
      const [w, h] = EYE_SIZE[stage];
      const big = fan(circle(side * w * 0.32, h * 0.38, stage === 2 ? 0.011 : 0.008), new THREE.Vector2(side * w * 0.32, h * 0.38));
      parts.push(onFace(turn, EYE_DROP, big.points, big.triangles, 0.0055, light));
      if (stage === 2) {
        const small = fan(circle(-side * w * 0.3, -h * 0.42, 0.0045, 8), new THREE.Vector2(-side * w * 0.3, -h * 0.42));
        parts.push(onFace(turn, EYE_DROP, small.points, small.triangles, 0.0055, light));
      }
    }
  }
  const g = join(parts.map((p) => p.toNonIndexed()));
  g.translate(0, -EYE_Y, 0);
  eyeCache.set(stage, g);
  return g;
}

/** 눈. 바깥(Avatar)에서 깜빡임을 위해 이 묶음의 세로 크기를 줄였다 편다. */
export const Eyes = forwardRef<THREE.Group, { stage: EyeStage }>(function Eyes({ stage }, ref) {
  const geometry = useMemo(() => eyeGeometry(stage), [stage]);
  return (
    <group ref={ref} position={[0, EYE_Y, 0]}>
      <mesh geometry={geometry} dispose={null}>
        <meshBasicMaterial vertexColors />
      </mesh>
    </group>
  );
});

let mouthCache: THREE.BufferGeometry | null = null;
/** 입(2026-12-03 리디자인): 눈 아래 가운데의 짧은 웃는 곡선. 머리 겉면을 따라 휜 가는 띠다. 코는 넣지 않는다(기획자 결정). */
function mouthGeometry(): THREE.BufferGeometry {
  if (mouthCache) return mouthCache;
  const points: THREE.Vector2[] = [];
  const triangles: number[] = [];
  const steps = 16;
  const r = 0.034;
  const half = 0.0045;
  for (let i = 0; i <= steps; i++) {
    const a = THREE.MathUtils.lerp(-Math.PI * 0.82, -Math.PI * 0.18, i / steps);
    for (const k of [-1, 1]) points.push(new THREE.Vector2(Math.cos(a) * (r + k * half), -0.072 + Math.sin(a) * (r + k * half) + r * 0.55));
    if (i < steps) {
      const b = i * 2;
      triangles.push(b, b + 1, b + 3, b, b + 3, b + 2);
    }
  }
  mouthCache = onFace(0, EYE_DROP, points, triangles, 0.003, new THREE.Color(EYE));
  return mouthCache;
}

export function Mouth() {
  const geometry = useMemo(() => mouthGeometry(), []);
  return (
    <mesh geometry={geometry} dispose={null}>
      <meshBasicMaterial vertexColors side={THREE.DoubleSide} />
    </mesh>
  );
}

let blushCache: { geometry: THREE.BufferGeometry; map: THREE.CanvasTexture } | null = null;
/** 볼터치: 눈 아래 바깥쪽의 아주 옅은 분홍. 가장자리가 흐려지는 작은 그림 한 장을 둥근 볼에 붙인다. */
function blush() {
  if (blushCache) return blushCache;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.55, "rgba(255,255,255,0.55)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const parts: THREE.BufferGeometry[] = [];
  const n = 6;
  for (const side of [-1, 1]) {
    const points: THREE.Vector2[] = [];
    const uvs: THREE.Vector2[] = [];
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const x = (i / n - 0.5) * 2;
        const y = (j / n - 0.5) * 2;
        points.push(new THREE.Vector2(x * 0.062, y * 0.04));
        uvs.push(new THREE.Vector2(i / n, j / n));
      }
    }
    const triangles: number[] = [];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const a = j * (n + 1) + i;
        triangles.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1);
      }
    }
    parts.push(onFace(side * 0.55, -0.2, points, triangles, 0.0025, null, uvs));
  }
  blushCache = { geometry: join(parts), map };
  return blushCache;
}

/** 볼터치(여행자마다 같은 색). 빛을 받아 그늘에서는 같이 어두워진다. */
export function Blush() {
  const { geometry, map } = useMemo(() => blush(), []);
  return (
    <mesh geometry={geometry} dispose={null} renderOrder={1}>
      <meshLambertMaterial color="#F7B486" emissive="#F7B486" emissiveIntensity={0.16} map={map} transparent opacity={0.6} depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}
