"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { DEFAULT_HEART, type EyeStage, type HatId } from "@/lib/traveler";
import { lerp } from "./math";
import type { FloorPose } from "./types";

/**
 * 작은 여행자(LITTLE TRAVELER). 산넘어산의 모든 방문객이 쓰는 하나의 모델이다.
 * 하얗고 둥근 머리와 몸, 짧고 통통한 팔다리, 반팔 티셔츠와 반바지. 코·입·머리카락은 없다.
 * 모델은 하나뿐이고 티셔츠 색과 글자, 하트 색, 눈 모양, 머리 장식만 바뀐다(다른 여행자를 그릴 때도 같은 모델을 쓴다).
 * 눈 모양은 서울에 대한 호기심을 뜻하며 시각 능력과는 무관하다.
 * 앞쪽은 +z 방향.
 */

export interface AvatarMotion {
  /** 걸음 주기(라디안, 계속 증가). */
  phase: number;
  /** 0 = 서 있음, 1 = 걷는 중. */
  moving: number;
  /** 0 = 서 있음, 1 = 앉음. */
  sit: number;
  /** 0 = 서 있음, 1 = 누움. */
  lie: number;
  /** 누울 때 등이 세워진 각도. 다리는 이만큼 접혀 수평으로 놓인다. */
  recline: number;
  /** 0 = 서 있음, 1 = 바닥에 앉음(명상 자세, 16차). */
  floor?: number;
  /** 바닥에 앉는 자세. floor 가 0보다 클 때만 쓴다. */
  floorPose?: FloorPose;
  /** 지금 손에 든 행동 소품. 없으면 빈손. */
  prop?: HandProp | null;
}

/** 손에 드는 행동 소품. 수집품이 아니라 누구나 처음부터 쓰는 것이다. */
export type HandProp = "book" | "camera" | "postcard" | "pencil";

/** 흰지팡이. 본체는 언제나 흰색이고 손잡이와 끝부분의 색만 고른다. */
export interface CaneColors {
  handle: string;
  tip: string;
}

/** 엉덩이 높이. 앉을 때 좌판에 맞추는 기준. */
export const AVATAR_HIP = 0.36;
/** 침대의자는 엉덩이가 발에서 0.7 떨어진 몸에 맞춰 만들었다. 누울 때 그만큼 몸을 올려 엉덩이를 같은 자리에 둔다. */
const LIE_SHIFT = 0.7 - AVATAR_HIP;
/** 누웠을 때 다리가 수평보다 아래로 처지는 각도. */
const LIE_LEG_DROOP = 0.17;
/** 바닥에 앉을 때 몸을 내리는 높이: 엉덩이가 땅에 닿을 만큼(다리 두께는 남긴다). */
const FLOOR_DROP = AVATAR_HIP - 0.13;
/**
 * 바닥 명상 자세의 관절 각도(라디안, 16차). 무릎과 팔꿈치가 없는 몸이라 다리와 팔 한 마디의 방향으로 자세를 그린다.
 * legX: 다리를 앞으로 드는 각(-π/2 이 수평), legZ: 다리를 안쪽으로 모으는 각(왼다리 기준, 오른다리는 반대),
 * armX: 팔을 앞(-)·뒤(+)로, armZ: 팔을 바깥으로 벌리는 각(왼팔 기준), lean: 몸을 앞(+)·뒤(-)로, head: 고개(+ 숙임, - 듦).
 */
const FLOOR_SHAPE: Record<FloorPose, { legX: number; legZ: number; legFwd: number; armX: number; armZ: number; lean: number; head: number }> = {
  // 편하게 앉기: 두 다리를 앞으로 나란히 쭉(벌리지 않는다), 팔은 몸 뒤의 바닥을 짚고, 상체를 살짝 뒤로.
  // 17차: 정면 3/4 구도에서 팔이 뒤를 짚는 것이 보이도록 팔을 더 뒤로, 상체를 조금 더 젖힘.
  relax: { legX: -1.5, legZ: 0, legFwd: 0.05, armX: 0.95, armZ: 0.38, lean: -0.3, head: -0.02 },
  // 가부좌: 무릎을 양옆으로 내고 발을 앞에 모은 실루엣. 손은 무릎 위에, 상체는 편하게 세운다.
  // 17차: 무릎을 양옆으로 더 벌려 무릎 감싸 안기와 구분되게.
  lotus: { legX: -1.48, legZ: 0.72, legFwd: 0.1, armX: -0.5, armZ: 0.28, lean: 0, head: 0.03 },
  // 무릎 감싸 안기: 다리를 앞으로 비스듬히 세우고 두 팔을 앞으로 모아 감싼다. 등을 웅크리지 않고 고개는 살짝 든다.
  hug: { legX: -1.95, legZ: -0.05, legFwd: 0.17, armX: -1.28, armZ: -0.3, lean: -0.04, head: -0.12 },
};

const BODY = "#F6F1E6";
const EYE = "#3B3D36";
/** 반바지. 네 가지 티셔츠 색 어디에나 어울리는 차분한 청색 하나만 쓴다(고르는 옷이 아니다). */
const SHORTS = "#56677A";
const INK_DARK = "#345443";
const INK_LIGHT = "#F4F0E7";
const HEAD_Y = 1.34;
const HEAD_R = 0.46;
const SIT_LEG = -1.42;

/** 무광의 부드러운 재질. 장난감 같은 광택이 나지 않게 한다. */
function Matte({ color, glow = 0 }: { color: string; glow?: number }) {
  // glow: 하얀 몸이 그늘과 밤에도 탁한 회색으로 가라앉지 않도록 제 색을 조금 보탠다.
  return <meshLambertMaterial color={color} emissive={glow ? color : "#000000"} emissiveIntensity={glow} />;
}

/** 펼친 책: 초록 표지에 아이보리 색 속지. 속지가 여행자의 얼굴 쪽을 본다. */
function Book() {
  return (
    <group position={[0, 0.69, 0.45]} rotation={[0.95, 0, 0]}>
      <mesh castShadow>
        <boxGeometry args={[0.5, 0.31, 0.024]} />
        <Matte color="#345443" />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[0.118 * side, 0, -0.022]} rotation={[0, 0.16 * side, 0]}>
          <boxGeometry args={[0.225, 0.28, 0.022]} />
          <Matte color="#F4F0E7" glow={0.12} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * 17차(지시 10-5): 몰입하는 동안의 필기. 앞에 펼친 공책(책과 같은 모양을 조금 더 눕힘)과 오른손의 연필.
 * 오른팔이 작게 움직이며 적는다. 새 모델 파일 없이 기본 도형으로만 만든다.
 */
function Notebook() {
  return (
    <group position={[0, 0.62, 0.47]} rotation={[1.32, 0, 0]}>
      <mesh castShadow>
        <boxGeometry args={[0.46, 0.3, 0.02]} />
        <Matte color="#5E7FA0" />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[0.11 * side, 0, -0.018]}>
          <boxGeometry args={[0.215, 0.27, 0.016]} />
          <Matte color="#FBF8F0" glow={0.14} />
        </mesh>
      ))}
      {/* 연필: 공책 오른쪽 위에 비스듬히 */}
      <group position={[0.12, -0.02, -0.06]} rotation={[0.5, 0, -0.7]}>
        <mesh>
          <cylinderGeometry args={[0.012, 0.012, 0.2, 6]} />
          <Matte color="#E8B44A" />
        </mesh>
        <mesh position={[0, -0.11, 0]}>
          <coneGeometry args={[0.012, 0.03, 6]} />
          <Matte color="#3A3330" />
        </mesh>
      </group>
    </group>
  );
}

/** 엽서: 두 손으로 든 아이보리 색 카드 한 장. 그림이 있는 면이 여행자의 얼굴 쪽을 본다. */
function Postcard() {
  return (
    <group position={[0, 0.72, 0.46]} rotation={[0.9, 0, 0]}>
      <mesh castShadow>
        <boxGeometry args={[0.36, 0.25, 0.012]} />
        <Matte color="#F4F0E7" glow={0.14} />
      </mesh>
      <mesh position={[0, 0.02, -0.008]}>
        <boxGeometry args={[0.3, 0.16, 0.004]} />
        <Matte color="#91C3E7" glow={0.1} />
      </mesh>
    </group>
  );
}

/** 작은 카메라: 둥근 몸체에 렌즈 하나. 렌즈가 바깥(풍경 쪽)을 본다. */
function Camera() {
  return (
    <group position={[0, 0.76, 0.47]}>
      <mesh castShadow>
        <boxGeometry args={[0.27, 0.17, 0.11]} />
        <Matte color="#F4F0E7" glow={0.12} />
      </mesh>
      <mesh position={[0, -0.03, 0.001]}>
        <boxGeometry args={[0.272, 0.06, 0.112]} />
        <Matte color="#345443" />
      </mesh>
      <mesh position={[0.02, 0, 0.075]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.062, 0.068, 0.06, 20]} />
        <Matte color="#26332C" />
      </mesh>
      <mesh position={[0.02, 0, 0.107]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 0.006, 20]} />
        <Matte color="#91C3E7" glow={0.2} />
      </mesh>
      <mesh position={[-0.08, 0.097, 0]}>
        <cylinderGeometry args={[0.024, 0.024, 0.024, 12]} />
        <Matte color="#B7A7D8" />
      </mesh>
    </group>
  );
}

/** 반팔 티셔츠의 몸통: 어깨는 둥글고 밑단은 살짝 퍼진다. */
function useShirtGeometry() {
  return useMemo(() => {
    const profile: [number, number][] = [
      [0.001, 0.94],
      [0.14, 0.93],
      [0.24, 0.89],
      [0.31, 0.81],
      [0.345, 0.7],
      [0.365, 0.56],
      [0.378, 0.44],
      [0.372, 0.405],
      [0.34, 0.395],
      [0.001, 0.395],
    ];
    const geometry = new THREE.LatheGeometry(
      // 아래에서 위로 이어야 면이 바깥을 향한다.
      [...profile].reverse().map(([x, y]) => new THREE.Vector2(x, y)),
      28,
    );
    geometry.scale(1.1, 1, 0.95);
    geometry.computeVertexNormals();
    return geometry;
  }, []);
}

function Eyes({ stage }: { stage: EyeStage }) {
  // 0 실눈, 1 조금 동그래진 눈, 2 동글동글한 눈
  const size: [number, number] = stage === 0 ? [0.062, 0.011] : stage === 1 ? [0.046, 0.03] : [0.043, 0.043];
  return (
    <>
      {[-1, 1].map((side) => {
        const theta = side * 0.34;
        const phi = -0.05;
        const r = HEAD_R * 1.003;
        return (
          <mesh
            key={side}
            position={[r * Math.sin(theta) * Math.cos(phi) * 1.03, r * Math.sin(phi), r * Math.cos(theta) * Math.cos(phi)]}
            rotation={[0, theta, 0]}
            scale={[size[0], size[1], 0.012]}
          >
            <sphereGeometry args={[1, 16, 12]} />
            <meshBasicMaterial color={EYE} />
          </mesh>
        );
      })}
    </>
  );
}

/** 머리 장식. 작고 둥근 미니어처로 만든다. 한 번에 하나만 쓴다. */
function Hat({ id }: { id: HatId }) {
  if (id === "baguette") {
    return (
      <group position={[0.02, HEAD_R * 0.99, 0.02]} rotation={[0, 0.5, 0.2]} scale={1.35}>
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
          <capsuleGeometry args={[0.072, 0.3, 6, 14]} />
          <Matte color="#D8A25C" />
        </mesh>
        {[-0.11, 0, 0.11].map((x) => (
          <mesh key={x} position={[x, 0.058, 0]} rotation={[0, 0.7, 0]} scale={[0.07, 0.014, 0.022]}>
            <sphereGeometry args={[1, 10, 8]} />
            <Matte color="#F3DDB0" />
          </mesh>
        ))}
      </group>
    );
  }
  if (id === "donkatsu") {
    // 남산 왕돈까스 한 접시: 접시 위에 큼직한 돈까스(소스), 양배추, 밥 한 덩어리, 옥수수콘, 청양고추 하나.
    return (
      <group position={[0, HEAD_R * 0.9, 0]} rotation={[0.05, 0.35, 0]} scale={1.2}>
        <mesh position={[0, 0.03, 0]} castShadow>
          <cylinderGeometry args={[0.33, 0.27, 0.03, 28]} />
          <Matte color="#F4F0E7" glow={0.1} />
        </mesh>
        {/* 돈까스: 접시의 절반을 넘게 차지한다. */}
        <mesh position={[-0.05, 0.085, 0.045]} rotation={[0, 0.2, 0]} scale={[0.25, 0.05, 0.19]} castShadow>
          <sphereGeometry args={[1, 20, 12]} />
          <Matte color="#C98B3F" />
        </mesh>
        <mesh position={[-0.05, 0.118, 0.045]} rotation={[0, 0.2, 0]} scale={[0.17, 0.022, 0.1]}>
          <sphereGeometry args={[1, 16, 10]} />
          <Matte color="#6B3A1E" />
        </mesh>
        {/* 양배추 */}
        <mesh position={[0.17, 0.085, -0.1]} scale={[0.1, 0.06, 0.1]} castShadow>
          <sphereGeometry args={[1, 14, 10]} />
          <Matte color="#CFE3B4" />
        </mesh>
        {/* 밥 한 덩어리 */}
        <mesh position={[-0.13, 0.085, -0.17]} scale={[0.075, 0.06, 0.075]} castShadow>
          <sphereGeometry args={[1, 14, 10]} />
          <Matte color="#FFFFFF" glow={0.12} />
        </mesh>
        {/* 옥수수콘 */}
        {[
          [0.03, -0.2],
          [0.065, -0.185],
          [0.045, -0.165],
          [0.01, -0.175],
        ].map(([x, z]) => (
          <mesh key={`${x}${z}`} position={[x, 0.062, z]}>
            <sphereGeometry args={[0.024, 8, 6]} />
            <Matte color="#F2C94C" />
          </mesh>
        ))}
        {/* 청양고추 하나 */}
        <mesh position={[0.2, 0.062, 0.1]} rotation={[Math.PI / 2, 0, 0.9]}>
          <capsuleGeometry args={[0.016, 0.13, 4, 8]} />
          <Matte color="#3F7A3A" />
        </mesh>
      </group>
    );
  }
  return (
    <group position={[0, HEAD_R * 0.97, 0]} scale={1.25}>
      <mesh position={[0, 0.02, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.12, 0.05, 16]} />
        <Matte color="#5C8A5E" />
      </mesh>
      <mesh position={[0, 0.13, 0]} castShadow>
        <cylinderGeometry args={[0.028, 0.06, 0.2, 12]} />
        <Matte color="#EFEBE1" />
      </mesh>
      <mesh position={[0, 0.25, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.055, 0.05, 16]} />
        <Matte color="#DCE5EA" />
      </mesh>
      <mesh position={[0, 0.285, 0]}>
        <cylinderGeometry args={[0.045, 0.07, 0.025, 16]} />
        <Matte color="#EFEBE1" />
      </mesh>
      <mesh position={[0, 0.38, 0]}>
        <cylinderGeometry args={[0.009, 0.014, 0.17, 8]} />
        <Matte color="#EFEBE1" />
      </mesh>
      <mesh position={[0, 0.475, 0]}>
        <sphereGeometry args={[0.02, 10, 8]} />
        <Matte color="#D9534B" />
      </mesh>
    </group>
  );
}

function Cane({ colors, swing }: { colors: CaneColors; swing: RefObject<THREE.Group | null> }) {
  return (
    <group position={[0, -0.3, 0.02]} rotation={[-0.72, 0, 0]} scale={0.66}>
      <group ref={swing}>
        <mesh position={[0, -0.55, 0]} castShadow>
          <cylinderGeometry args={[0.02, 0.018, 0.92, 8, 1]} />
          <Matte color="#FBFBF7" />
        </mesh>
        <mesh position={[0, 0.0, 0]}>
          <cylinderGeometry args={[0.03, 0.028, 0.22, 8, 1]} />
          <Matte color={colors.handle} />
        </mesh>
        <mesh position={[0, -1.05, 0]}>
          <cylinderGeometry args={[0.026, 0.034, 0.12, 8, 1]} />
          <Matte color={colors.tip} />
        </mesh>
      </group>
    </group>
  );
}

/** 색이 어두운지. 어두운 티셔츠에는 밝은 글자를 쓴다. */
function isDark(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 140;
}

/**
 * 티셔츠 앞면의 글자 "I ♥ 남산"(16차에 등으로 옮겼다가 17차에 다시 앞으로). 한 줄로 적는다(등에는 여행자의 이름: useNamePrint).
 * 글자는 화면 글꼴로 그리고, 하트는 여행자가 고른 색으로 직접 그린다(글꼴의 하트 기호는 기기마다 모양이 달라 쓰지 않는다).
 * 기기 안에서 작은 그림 한 장을 그릴 뿐이고, 서버나 그림 생성 기능을 쓰지 않는다.
 */
function useShirtPrint(word: string, heart: string, outfit: string): { map: THREE.CanvasTexture; aspect: number } | null {
  const print = useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    const probe = canvas.getContext("2d");
    if (!probe) return null;
    const family = getComputedStyle(document.body).fontFamily || "sans-serif";
    const size = 84;
    const gap = 20;
    const heartW = 78;
    const font = `700 ${size}px ${family}`;
    probe.font = font;
    const wI = probe.measureText("I").width;
    const wWord = probe.measureText(word).width;
    const total = wI + gap + heartW + gap + wWord;
    // 그림의 폭을 글자에 맞춘다. 글자가 길어지면 띠가 길어질 뿐, 줄을 바꾸지 않는다.
    canvas.width = Math.ceil(total + 24);
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.font = font;
    ctx.translate(12, 64);
    ctx.fillStyle = isDark(outfit) ? INK_LIGHT : INK_DARK;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText("I", 0, 4);
    ctx.fillText(word, wI + gap + heartW + gap, 4);
    // 하트
    const cx = wI + gap + heartW / 2;
    const s = heartW / 2;
    ctx.fillStyle = heart;
    ctx.beginPath();
    ctx.moveTo(cx, s * 0.82);
    ctx.bezierCurveTo(cx - s * 1.5, -s * 0.2, cx - s * 0.75, -s * 1.15, cx, -s * 0.42);
    ctx.bezierCurveTo(cx + s * 0.75, -s * 1.15, cx + s * 1.5, -s * 0.2, cx, s * 0.82);
    ctx.fill();
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return { map, aspect: canvas.width / canvas.height };
  }, [word, heart, outfit]);
  useEffect(() => () => print?.map.dispose(), [print]);
  return print;
}

/**
 * 티셔츠 등의 여행자 이름(15차에는 등, 16차에 앞, 17차에 다시 등). 나의 여행자에서 적은 이름을 그대로 한 줄로 적는다.
 * 이름이 길면 띠가 길어지고, 등의 폭을 넘을 만큼 길면 띠의 높이가 줄어 글자가 작아진다(잘리지 않는다).
 */
function useNamePrint(name: string, outfit: string): { map: THREE.CanvasTexture; aspect: number } | null {
  const print = useMemo(() => {
    const text = name.trim();
    if (typeof document === "undefined" || !text) return null;
    const canvas = document.createElement("canvas");
    const probe = canvas.getContext("2d");
    if (!probe) return null;
    const family = getComputedStyle(document.body).fontFamily || "sans-serif";
    const font = `700 84px ${family}`;
    probe.font = font;
    canvas.width = Math.ceil(probe.measureText(text).width + 24);
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.font = font;
    ctx.fillStyle = isDark(outfit) ? INK_LIGHT : INK_DARK;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText(text, 12, 68);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return { map, aspect: canvas.width / canvas.height };
  }, [name, outfit]);
  useEffect(() => () => print?.map.dispose(), [print]);
  return print;
}

/**
 * 글자가 놓이는 면: 티셔츠의 둥근 면을 따라 살짝 감싼 띠. turn 이 0이면 앞, Math.PI 면 뒤다.
 * size 는 글자 띠의 높이, maxArc 는 띠가 감쌀 수 있는 가장 넓은 각, y 는 띠의 높이 자리.
 */
function PrintBand({
  print,
  turn,
  size,
  maxArc,
  y,
}: {
  print: { map: THREE.CanvasTexture; aspect: number };
  turn: number;
  size: number;
  maxArc: number;
  y: number;
}) {
  const aspect = print.aspect;
  const band = useMemo(() => {
    // 띠의 길이를 글자에 맞춘다. 너무 길어 정한 폭을 넘으면 높이를 줄여 한 줄을 지킨다.
    const radius = 0.385;
    let height = size;
    let arc = (aspect * height) / radius;
    if (arc > maxArc) {
      height *= maxArc / arc;
      arc = maxArc;
    }
    const geometry = new THREE.CylinderGeometry(0.348, 0.364, height, 24, 1, true, -arc / 2, arc);
    // 티셔츠 몸통과 같은 비율로 눌러 겉면에 붙인다.
    geometry.scale(1.1, 1, 0.95);
    return geometry;
  }, [aspect, size, maxArc]);
  useEffect(() => () => band.dispose(), [band]);
  return (
    <mesh geometry={band} position={[0, y, 0]} rotation={[0, turn, 0]}>
      <meshLambertMaterial map={print.map} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

/**
 * 17차: 앞면에는 "I ♥ 지역", 등에는 여행자의 이름(16차와 반대). 두 글자는 거의 같은 크기다.
 * 이름은 8자까지라 등의 넓은 곳(약 ±70°)에 한 줄로 들어간다. 그보다 넓으면 높이를 줄여 잘리지 않게 한다(예전의 10자 이름).
 * 앞면의 지역 문구는 팔에 가리지 않을 폭(약 ±45°) 안에 둔다. 이름이 없으면 등은 비워 둔다.
 * 꾸미기 화면, 걷는 화면, 다른 여행자의 모습, 순간 담기의 사진이 모두 이 한 곳을 쓴다.
 */
const PRINT_SIZE = 0.17;
const PRINT_Y = 0.645;
function ShirtPrint({ word, heart, outfit, name }: { word: string; heart: string; outfit: string; name: string }) {
  const love = useShirtPrint(word, heart, outfit);
  const tag = useNamePrint(name, outfit);
  return (
    <>
      {love && <PrintBand print={love} turn={0} size={PRINT_SIZE} maxArc={1.55} y={PRINT_Y} />}
      {tag && <PrintBand print={tag} turn={Math.PI} size={PRINT_SIZE} maxArc={2.45} y={PRINT_Y} />}
    </>
  );
}

export interface AvatarProps {
  /** 티셔츠 색. */
  outfit: string;
  motion: RefObject<AvatarMotion>;
  eyes?: EyeStage;
  hat?: HatId | null;
  cane?: CaneColors | null;
  /** 티셔츠 하트의 색. */
  heart?: string;
  /** 티셔츠 앞에 적히는 지역 이름("I ♥ 남산"의 남산). 없으면 글자를 붙이지 않는다. */
  word?: string;
  /** 티셔츠 뒤에 적히는 여행자의 이름. */
  name?: string;
}

export function Avatar({ outfit, motion, eyes = 0, hat = null, cane, heart = DEFAULT_HEART, word, name = "" }: AvatarProps) {
  const shirt = useShirtGeometry();
  const caneSwing = useRef<THREE.Group>(null);
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const book = useRef<THREE.Group>(null);
  const camera = useRef<THREE.Group>(null);
  const notebook = useRef<THREE.Group>(null);
  const postcard = useRef<THREE.Group>(null);
  /** 소품을 드는 정도(0 = 빈손, 1 = 두 손으로 듦)와 마지막으로 든 소품. */
  const hold = useRef({ amount: 0, last: null as HandProp | null });
  const eyesRef = useRef<THREE.Group>(null);
  // 눈 깜빡임(16차): 몇 초에 한 번, 0.14초 동안 눈을 감았다 뜬다. 여행자마다 박자가 조금씩 다르다.
  const blink = useRef({ next: 2.5 });

  useFrame(({ clock }) => {
    const m = motion.current;
    if (!m) return;
    const t = clock.elapsedTime;
    const floor = m.floor ?? 0;
    const walk = Math.min(m.moving, 1.3) * (1 - m.lie) * (1 - m.sit) * (1 - floor);
    const sit = m.sit;
    const lie = m.lie;
    const sin = Math.sin(m.phase);
    const swing = sin * 0.7 * walk;
    const fp = FLOOR_SHAPE[m.floorPose ?? "relax"];

    // 바닥에 앉으면 엉덩이가 땅에 닿을 만큼 몸 전체를 내린다.
    if (root.current) root.current.position.y = LIE_SHIFT * lie - FLOOR_DROP * floor;
    // 누우면 다리를 앞으로 뻗어 발받침에 얹는다(수평에서 살짝 아래로). 팔은 힘을 빼고 몸 옆에 둔다.
    const lieLeg = -m.recline + LIE_LEG_DROOP;
    if (legL.current) {
      legL.current.rotation.x = lerp(lerp(lerp(swing, SIT_LEG, sit), lieLeg, lie), fp.legX, floor);
      legL.current.rotation.z = fp.legZ * floor;
      // 둥근 몸통에 다리가 묻히지 않게, 바닥에 앉을 때는 다리의 뿌리를 조금 앞으로 낸다.
      legL.current.position.z = fp.legFwd * floor;
    }
    if (legR.current) {
      legR.current.rotation.x = lerp(lerp(lerp(-swing, SIT_LEG, sit), lieLeg, lie), fp.legX, floor);
      legR.current.rotation.z = -fp.legZ * floor;
      legR.current.position.z = fp.legFwd * floor;
    }
    if (armL.current) {
      armL.current.rotation.x = lerp(lerp(lerp(-swing * 0.9, -0.5, sit), -0.3, lie), fp.armX, floor);
      armL.current.rotation.z = lerp(0.26 + lie * 0.1, fp.armZ, floor);
    }
    if (armR.current) {
      // 흰지팡이를 든 팔은 앞으로 내밀고, 걸을 때 지팡이 끝이 좌우로 길을 살핀다.
      armR.current.rotation.x = lerp(lerp(lerp(cane ? -0.35 : swing * 0.9, -0.5, sit), -0.3, lie), fp.armX, floor);
      armR.current.rotation.z = lerp(-0.26 - lie * 0.1, -fp.armZ, floor);
    }
    // 소품을 들면 두 팔을 앞으로 모아 올린다. 내려놓을 때는 작아지며 사라진다.
    const h = hold.current;
    const want = m.prop ?? null;
    if (want) h.last = want;
    h.amount = lerp(h.amount, want ? 1 : 0, 0.14);
    if (h.amount > 0.01) {
      for (const [arm, side] of [
        [armL.current, 1],
        [armR.current, -1],
      ] as const) {
        if (!arm) continue;
        arm.rotation.x = lerp(arm.rotation.x, -1.02, h.amount);
        arm.rotation.z = lerp(arm.rotation.z, -0.1 * side, h.amount);
      }
      // 필기: 오른팔(연필을 든 손)이 작게 오가며 적는다. 왼손은 공책을 누른다.
      if (h.last === "pencil" && armR.current) {
        armR.current.rotation.x += Math.sin(t * 7.5) * 0.05 * h.amount;
        armR.current.rotation.z += Math.sin(t * 3.1) * 0.06 * h.amount;
      }
      // 18차: 책 읽기. 몇 초에 한 번 오른손으로 책장을 넘긴다(0.8초 동안 팔을 안쪽으로 쓸어 넘김).
      if (h.last === "book" && armR.current) {
        const page = (t % 7.5) / 7.5;
        const turn = page > 0.89 ? Math.sin(((page - 0.89) / 0.11) * Math.PI) : 0;
        armR.current.rotation.z += turn * 0.42 * h.amount;
        armR.current.rotation.x += turn * 0.12 * h.amount;
      }
    }
    // 18차: 바닥에 앉아 명상할 때는 숨이 느리고 깊어진다. 숨을 들이쉴 때 어깨(팔)가 살짝 올라간다.
    const deep = Math.sin(t * 0.9) * floor;
    if (armL.current) armL.current.rotation.z += deep * 0.03;
    if (armR.current) armR.current.rotation.z -= deep * 0.03;
    for (const [item, id] of [
      [book.current, "book"],
      [camera.current, "camera"],
      [postcard.current, "postcard"],
      [notebook.current, "pencil"],
    ] as const) {
      if (!item) continue;
      item.visible = h.last === id && h.amount > 0.03;
      item.scale.setScalar(Math.max(h.amount, 0.001));
    }
    if (caneSwing.current) caneSwing.current.rotation.z = sin * 0.26 * walk;
    if (eyesRef.current) {
      const b = blink.current;
      if (t > b.next + 0.14) b.next = t + 2.6 + Math.random() * 3.4;
      eyesRef.current.scale.y = t > b.next ? 0.12 : 1;
    }
    if (body.current) {
      // 통통 튀는 걸음: 발을 디딜 때마다 몸이 살짝 떠오르고 눌린다.
      const bounce = Math.abs(sin);
      body.current.position.y = bounce * 0.075 * walk;
      // 가만히 있을 때는 숨 쉬듯 아주 조금 움직이고, 누우면 그 숨이 느리고 깊어진다.
      body.current.scale.y = 1 + (bounce - 0.5) * 0.045 * walk + Math.sin(t * lerp(1.7, 1.1, lie)) * lerp(0.008, 0.014, lie) * (1 - floor) + deep * 0.016;
      body.current.rotation.x = lerp(lerp(0.06 * walk, -0.04, sit), fp.lean, floor);
      body.current.rotation.z = Math.cos(m.phase) * 0.045 * walk;
    }
    if (head.current) {
      // 18차: 책을 읽을 때는 고개를 조금 숙이고, 줄을 따라 천천히 끄덕이듯 내려간다.
      const reading = h.last === "book" ? h.amount : 0;
      head.current.rotation.x = Math.sin(t * 0.6) * 0.02 - sit * 0.05 + fp.head * floor + reading * (0.1 + Math.sin(t * 0.9) * 0.025);
      head.current.rotation.y = Math.sin(t * 0.23) * 0.06 * (1 - walk * 0.8) * (1 - reading * 0.6);
    }
  });

  return (
    <group ref={root}>
      <group ref={body}>
        {/* 아랫몸: 티셔츠 아래로 살짝 보이는 둥근 반바지 */}
        <mesh position={[0, 0.47, 0]} scale={[1.1, 0.8, 0.95]} castShadow>
          <sphereGeometry args={[0.33, 24, 16]} />
          <Matte color={SHORTS} />
        </mesh>
        <mesh geometry={shirt} castShadow>
          <Matte color={outfit} />
        </mesh>
        {word && <ShirtPrint word={word} heart={heart} outfit={outfit} name={name} />}
        <group ref={book} visible={false}>
          <Book />
        </group>
        <group ref={camera} visible={false}>
          <Camera />
        </group>
        <group ref={postcard} visible={false}>
          <Postcard />
        </group>
        <group ref={notebook} visible={false}>
          <Notebook />
        </group>

        {/* 머리 */}
        <group ref={head} position={[0, HEAD_Y, 0]}>
          <mesh scale={[1.04, 0.97, 1]} castShadow>
            <sphereGeometry args={[HEAD_R, 40, 28]} />
            <Matte color={BODY} glow={0.16} />
          </mesh>
          <group ref={eyesRef}>
            <Eyes stage={eyes} />
          </group>
          {hat && <Hat id={hat} />}
        </group>

        {/* 팔: 반소매와 둥근 손 */}
        {[
          { side: 1, arm: armL },
          { side: -1, arm: armR },
        ].map(({ side, arm }) => (
          <group key={side} ref={arm} position={[0.37 * side, 0.8, 0]}>
            <mesh position={[0.012 * side, -0.07, 0]} castShadow>
              <capsuleGeometry args={[0.108, 0.07, 6, 14]} />
              <Matte color={outfit} />
            </mesh>
            <mesh position={[0.02 * side, -0.24, 0]} castShadow>
              <capsuleGeometry args={[0.083, 0.11, 6, 14]} />
              <Matte color={BODY} glow={0.16} />
            </mesh>
            {side === -1 && cane && <Cane colors={cane} swing={caneSwing} />}
          </group>
        ))}
      </group>

      {/* 다리: 짧고 통통하게 */}
      {[
        { side: 1, leg: legL },
        { side: -1, leg: legR },
      ].map(({ side, leg }) => (
        <group key={side} ref={leg} position={[0.16 * side, AVATAR_HIP, 0]}>
          {/* 반바지의 가랑이: 다리 위쪽만 덮는다. 다리와 함께 움직인다. */}
          <mesh position={[0, -0.045, 0]} castShadow>
            <capsuleGeometry args={[0.142, 0.06, 6, 14]} />
            <Matte color={SHORTS} />
          </mesh>
          <mesh position={[0, -0.16, 0]} castShadow>
            <capsuleGeometry args={[0.13, 0.13, 6, 14]} />
            <Matte color={BODY} glow={0.16} />
          </mesh>
          <mesh position={[0, -0.3, 0.035]} scale={[1, 0.5, 1.22]} castShadow>
            <sphereGeometry args={[0.14, 16, 12]} />
            <Matte color={BODY} glow={0.16} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
